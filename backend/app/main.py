import asyncio
import hashlib
import json
import secrets
from datetime import datetime, timezone
from io import BytesIO
from pathlib import Path
from uuid import uuid4

from fastapi import FastAPI, HTTPException, Depends, File, Form, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse, FileResponse
from sqlalchemy import delete, exists, func, select, text, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import selectinload
from redis.asyncio import Redis

from .config import settings
from .database import engine, SessionLocal
from .models import (
    AnswerOption,
    AttemptAnswer,
    BackgroundTaskLog,
    Certificate,
    Course,
    CourseCategory,
    CourseReviewer,
    Enrollment,
    Lesson,
    LessonCompletion,
    LessonMaterial,
    LearningTest,
    Notification,
    Organization,
    OrganizationDepartment,
    OrganizationInvitation,
    OrganizationMember,
    Permission,
    PracticeAssignment,
    PracticeSubmission,
    Role,
    Section,
    TestAttempt,
    TestQuestion,
    User,
    role_permissions,
    user_roles,
)
from .schemas import (
    AnswerOptionOut,
    AttemptResultOut,
    AttemptSubmitIn,
    CertificateIssueIn,
    CertificateOut,
    CertificateVerificationOut,
    CourseCategoryIn,
    CourseCreate,
    CourseDetailOut,
    CourseOut,
    CourseReviewersUpdate,
    CourseReviewerUserOut,
    CourseUpdate,
    CurriculumUpdate,
    EnrollmentOut,
    LessonMaterialOut,
    LessonOut,
    LoginIn,
    NotificationOut,
    PasswordChangeIn,
    PracticeAssignmentDraft,
    PracticeAssignmentOut,
    PracticeAttachmentOut,
    PracticeReviewIn,
    PracticeReviewSubmissionOut,
    PracticeSubmissionOut,
    ProfileUpdateIn,
    QuestionOut,
    QuestionResultOut,
    RegisterIn,
    RoleAssignmentIn,
    RoleOut,
    SectionOut,
    TestDraft,
    TestOut,
    TestStartOut,
    TokenOut,
    UserOut,
    UserStatusIn,
)
from .seed import seed_courses, seed_demo_curricula, seed_demo_practice
from .security import current_user, optional_user, hash_password, verify_password, create_access_token, require_permission
from .rbac import seed_rbac
from .certificates import certificate_pdf
from redis.exceptions import RedisError
from .organizations import router as organizations_router

app = FastAPI(title=settings.app_name, version="0.1.0", description="Сервис сайта для учёбы Official Vatrushka")
redis_cache = Redis.from_url(settings.redis_url, decode_responses=True)
app.add_middleware(
    CORSMiddleware,
    allow_origins=[origin.strip() for origin in settings.cors_origins.split(",")],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.include_router(organizations_router)


@app.on_event("startup")
async def initialize_database():
    async with SessionLocal() as session:
        await seed_courses(session)
        existing_categories = set((await session.scalars(select(CourseCategory.name))).all())
        course_categories = set((await session.scalars(select(Course.category).distinct())).all())
        for category_name in course_categories - existing_categories:
            session.add(CourseCategory(name=category_name))
        await session.commit()
        await seed_demo_curricula(session)
        await seed_demo_practice(session)
        await seed_rbac(session, settings.admin_email)


@app.on_event("shutdown")
async def close_redis_cache():
    await redis_cache.aclose()


async def user_out(session, user: User) -> UserOut:
    refreshed = await session.scalar(select(User).options(selectinload(User.roles)).where(User.id == user.id))
    role_keys = sorted(role.key for role in refreshed.roles) if refreshed else []
    return UserOut(id=user.id, email=user.email, full_name=user.full_name, role=user.role, roles=role_keys, is_active=user.is_active)


async def issue_certificate_if_complete(session, enrollment: Enrollment) -> Certificate | None:
    if not enrollment.completed or enrollment.user_id is None:
        return None
    existing = await session.scalar(select(Certificate).where(Certificate.enrollment_id == enrollment.id))
    if existing:
        return existing
    now = datetime.now(timezone.utc)
    verification_code = str(uuid4())
    certificate = Certificate(
        user_id=enrollment.user_id,
        course_id=enrollment.course_id,
        enrollment_id=enrollment.id,
        certificate_number=f"LECT-{now.year}-{uuid4().hex[:10].upper()}",
        verification_code=verification_code,
        issued_at=now,
    )
    session.add(certificate)
    await session.flush()
    return certificate


@app.get("/api/v1/health", tags=["system"])
async def health():
    async with engine.connect() as connection:
        await connection.execute(text("SELECT 1"))
    return {"status": "ok", "service": settings.app_name, "database": "connected"}


@app.get("/api/v1/notifications", response_model=list[NotificationOut], tags=["notifications"])
async def list_notifications(user: User = Depends(current_user)):
    async with SessionLocal() as session:
        rows = (await session.scalars(select(Notification).where(Notification.user_id == user.id).order_by(Notification.created_at.desc()).limit(100))).all()
        return [NotificationOut(id=row.id, title=row.title, message=row.message, created_at=row.created_at.isoformat(), read=row.read_at is not None) for row in rows]


@app.put("/api/v1/notifications/{notification_id}/read", response_model=NotificationOut, tags=["notifications"])
async def mark_notification_read(notification_id: int, user: User = Depends(current_user)):
    async with SessionLocal() as session:
        row = await session.scalar(select(Notification).where(Notification.id == notification_id, Notification.user_id == user.id))
        if not row:
            raise HTTPException(status_code=404, detail="Уведомление не найдено")
        if row.read_at is None:
            row.read_at = datetime.now(timezone.utc)
            await session.commit()
        return NotificationOut(id=row.id, title=row.title, message=row.message, created_at=row.created_at.isoformat(), read=True)


@app.post("/api/v1/auth/register", response_model=TokenOut, status_code=201, tags=["auth"])
async def register(payload: RegisterIn):
    email = str(payload.email).strip().lower()
    async with SessionLocal() as session:
        existing = await session.scalar(select(User).where(User.email == email))
        if existing:
            raise HTTPException(status_code=409, detail="Аккаунт с такой почтой уже существует")
        invitation = None
        if payload.invitation_token:
            token_hash = hashlib.sha256(payload.invitation_token.encode()).hexdigest()
            invitation = await session.scalar(select(OrganizationInvitation).where(OrganizationInvitation.token_hash == token_hash, OrganizationInvitation.accepted_at.is_(None)))
            now = datetime.now(timezone.utc)
            expires_at = invitation.expires_at.replace(tzinfo=timezone.utc) if invitation and invitation.expires_at.tzinfo is None else invitation.expires_at if invitation else None
            if not invitation or invitation.invited_email != email or not expires_at or expires_at <= now:
                raise HTTPException(status_code=400, detail="Приглашение недействительно, истекло или адрес почты не совпадает")
        learner_role = await session.scalar(select(Role).where(Role.key == "learner"))
        author_role = await session.scalar(select(Role).where(Role.key == "author"))
        roles = [role for role in (learner_role, author_role) if role]
        legacy_role = "author"
        if settings.admin_email and email == settings.admin_email.strip().lower():
            admin_role = await session.scalar(select(Role).where(Role.key == "admin"))
            if admin_role:
                roles.append(admin_role)
                legacy_role = "admin"
        user = User(email=email, full_name=payload.full_name.strip(), password_hash=hash_password(payload.password), role=legacy_role, roles=roles)
        session.add(user)
        if invitation:
            await session.flush()
            invitation_department = await session.scalar(select(OrganizationDepartment).where(OrganizationDepartment.organization_id == invitation.organization_id, func.lower(OrganizationDepartment.name) == invitation.department.lower())) if invitation.department else None
            session.add(OrganizationMember(organization_id=invitation.organization_id, user_id=user.id, department=invitation.department, department_id=invitation_department.id if invitation_department else None))
            invitation.accepted_at = datetime.now(timezone.utc)
        await session.commit()
        await session.refresh(user)
        return TokenOut(access_token=create_access_token(user.id), user=await user_out(session, user))


@app.post("/api/v1/auth/login", response_model=TokenOut, tags=["auth"])
async def login(payload: LoginIn):
    email = str(payload.email).strip().lower()
    async with SessionLocal() as session:
        user = await session.scalar(select(User).where(User.email == email))
        if not user or not verify_password(payload.password, user.password_hash) or not user.is_active:
            raise HTTPException(status_code=401, detail="Неверная почта или пароль", headers={"WWW-Authenticate": "Bearer"})
        return TokenOut(access_token=create_access_token(user.id), user=await user_out(session, user))


@app.get("/api/v1/auth/me", response_model=UserOut, tags=["auth"])
async def who_am_i(user: User = Depends(current_user)):
    async with SessionLocal() as session:
        return await user_out(session, user)


@app.put("/api/v1/auth/profile", response_model=UserOut, tags=["auth"])
async def update_profile(payload: ProfileUpdateIn, user: User = Depends(current_user)):
    async with SessionLocal() as session:
        account = await session.get(User, user.id)
        account.full_name = payload.full_name.strip()
        await session.commit()
        await session.refresh(account)
        return await user_out(session, account)


@app.put("/api/v1/auth/password", response_model=TokenOut, tags=["auth"])
async def change_password(payload: PasswordChangeIn, user: User = Depends(current_user)):
    async with SessionLocal() as session:
        account = await session.get(User, user.id)
        if not verify_password(payload.current_password, account.password_hash):
            raise HTTPException(status_code=400, detail="Текущий пароль указан неверно")
        if verify_password(payload.new_password, account.password_hash):
            raise HTTPException(status_code=422, detail="Новый пароль должен отличаться от текущего")
        account.password_hash = hash_password(payload.new_password)
        account.token_version += 1
        await session.commit()
        await session.refresh(account)
        return TokenOut(access_token=create_access_token(account.id, account.token_version), user=await user_out(session, account))


@app.put("/api/v1/auth/sessions/revoke", response_model=TokenOut, tags=["auth"])
async def revoke_other_sessions(user: User = Depends(current_user)):
    async with SessionLocal() as session:
        account = await session.get(User, user.id)
        account.token_version += 1
        await session.commit()
        await session.refresh(account)
        return TokenOut(access_token=create_access_token(account.id, account.token_version), user=await user_out(session, account))


@app.get("/api/v1/admin/roles", response_model=list[RoleOut], tags=["admin"])
async def list_roles(_: User = Depends(require_permission("admin:roles"))):
    async with SessionLocal() as session:
        roles = (await session.scalars(select(Role).order_by(Role.id))).all()
        return [RoleOut(id=role.id, key=role.key, name=role.name, description=role.description) for role in roles]


@app.get("/api/v1/admin/users", response_model=list[UserOut], tags=["admin"])
async def list_users(_: User = Depends(require_permission("admin:users"))):
    async with SessionLocal() as session:
        users = (await session.scalars(select(User).options(selectinload(User.roles)).order_by(User.id))).all()
        return [UserOut(id=user.id, email=user.email, full_name=user.full_name, role=user.role, roles=sorted(role.key for role in user.roles), is_active=user.is_active) for user in users]


@app.put("/api/v1/admin/users/{user_id}/status", response_model=UserOut, tags=["admin"])
async def set_user_status(user_id: int, payload: UserStatusIn, actor: User = Depends(require_permission("admin:users"))):
    async with SessionLocal() as session:
        user = await session.scalar(select(User).options(selectinload(User.roles)).where(User.id == user_id))
        if user is None:
            raise HTTPException(status_code=404, detail="Пользователь не найден")
        if user_id == actor.id and not payload.is_active:
            raise HTTPException(status_code=409, detail="Нельзя заблокировать собственный аккаунт")
        if not payload.is_active and any(role.key == "admin" for role in user.roles):
            admin_count = await session.scalar(select(func.count(user_roles.c.user_id)).join(Role, Role.id == user_roles.c.role_id).where(Role.key == "admin")) or 0
            if admin_count <= 1:
                raise HTTPException(status_code=409, detail="Нельзя заблокировать последнего администратора")
        user.is_active = payload.is_active
        user.token_version += 1
        await session.commit()
        return UserOut(id=user.id, email=user.email, full_name=user.full_name, role=user.role, roles=sorted(role.key for role in user.roles), is_active=user.is_active)


@app.get("/api/v1/admin/stats", tags=["admin"])
async def admin_stats(_: User = Depends(require_permission("admin:users"))):
    async with SessionLocal() as session:
        users = await session.scalar(select(func.count(User.id))) or 0
        active_users = await session.scalar(select(func.count(User.id)).where(User.is_active.is_(True))) or 0
        organizations = await session.scalar(select(func.count(Organization.id))) or 0
        courses = await session.scalar(select(func.count(Course.id))) or 0
        enrollments = await session.scalar(select(func.count(Enrollment.id))) or 0
        pending_practice = await session.scalar(select(func.count(PracticeSubmission.id)).where(PracticeSubmission.status == "submitted")) or 0
        return {"users": users, "active_users": active_users, "blocked_users": users - active_users, "organizations": organizations, "courses": courses, "enrollments": enrollments, "pending_practice": pending_practice}


@app.get("/api/v1/admin/background-tasks/logs", tags=["admin"])
async def list_background_task_logs(_: User = Depends(require_permission("admin:users")), limit: int = 100):
    limit = max(1, min(limit, 500))
    async with SessionLocal() as session:
        rows = (await session.scalars(select(BackgroundTaskLog).order_by(BackgroundTaskLog.created_at.desc()).limit(limit))).all()
        return [{"id": row.id, "task_id": row.task_id, "task_name": row.task_name, "status": row.status, "message": row.message, "created_at": row.created_at.isoformat()} for row in rows]


@app.put("/api/v1/admin/users/{user_id}/roles", response_model=UserOut, tags=["admin"])
async def set_user_roles(user_id: int, payload: RoleAssignmentIn, actor: User = Depends(require_permission("admin:roles"))):
    async with SessionLocal() as session:
        user = await session.scalar(select(User).options(selectinload(User.roles)).where(User.id == user_id))
        if not user:
            raise HTTPException(status_code=404, detail="Пользователь не найден")
        roles = (await session.scalars(select(Role).where(Role.key.in_(set(payload.role_keys))))).all()
        if len(roles) != len(set(payload.role_keys)):
            raise HTTPException(status_code=422, detail="Передан неизвестный идентификатор роли")
        author_role = await session.scalar(select(Role).where(Role.key == "author"))
        if author_role and author_role not in roles:
            roles.append(author_role)
        if user_id == actor.id and not any(role.key == "admin" for role in roles):
            raise HTTPException(status_code=409, detail="Нельзя снять административную роль с текущего аккаунта")
        if any(role.key == "admin" for role in user.roles) and not any(role.key == "admin" for role in roles):
            admin_count = await session.scalar(select(func.count(user_roles.c.user_id)).join(Role, Role.id == user_roles.c.role_id).where(Role.key == "admin")) or 0
            if admin_count <= 1:
                raise HTTPException(status_code=409, detail="Нельзя снять роль с последнего администратора")
        user.roles = list(roles)
        user.role = "admin" if any(role.key == "admin" for role in roles) else "author"
        await session.commit()
        await session.refresh(user)
        return UserOut(id=user.id, email=user.email, full_name=user.full_name, role=user.role, roles=sorted(r.key for r in user.roles))


@app.get("/api/v1/certificates", response_model=list[CertificateOut], tags=["certificates"])
async def list_certificates(user: User = Depends(current_user)):
    async with SessionLocal() as session:
        rows = (await session.execute(select(Certificate, Course.title).join(Course, Course.id == Certificate.course_id).where(Certificate.user_id == user.id).order_by(Certificate.issued_at.desc()))).all()
        return [CertificateOut(id=certificate.id, course_id=certificate.course_id, course_title=title, certificate_number=certificate.certificate_number, verification_code=certificate.verification_code, issued_at=certificate.issued_at.isoformat(), revoked=certificate.revoked_at is not None) for certificate, title in rows]


@app.post("/api/v1/admin/certificates/issue", response_model=CertificateOut, tags=["admin"])
async def issue_certificate_manually(payload: CertificateIssueIn, _: User = Depends(require_permission("admin:certificates"))):
    async with SessionLocal() as session:
        enrollment = await session.scalar(select(Enrollment).where(Enrollment.user_id == payload.user_id, Enrollment.course_id == payload.course_id))
        if not enrollment:
            raise HTTPException(status_code=404, detail="Запись пользователя на курс не найдена")
        certificate = await session.scalar(select(Certificate).where(Certificate.enrollment_id == enrollment.id))
        if certificate is None:
            now = datetime.now(timezone.utc)
            certificate = Certificate(user_id=payload.user_id, course_id=payload.course_id, enrollment_id=enrollment.id, certificate_number=f"LECT-{now.year}-{uuid4().hex[:12].upper()}", verification_code=str(uuid4()), issued_at=now)
            session.add(certificate)
            await session.commit()
            await session.refresh(certificate)
        course = await session.get(Course, payload.course_id)
        return CertificateOut(id=certificate.id, course_id=certificate.course_id, course_title=course.title, certificate_number=certificate.certificate_number, verification_code=certificate.verification_code, issued_at=certificate.issued_at.isoformat(), revoked=certificate.revoked_at is not None)


@app.get("/api/v1/certificates/verify/{verification_code}", response_model=CertificateVerificationOut, tags=["certificates"])
async def verify_certificate(verification_code: str):
    async with SessionLocal() as session:
        row = (await session.execute(select(Certificate, User.full_name, Course.title).join(User, User.id == Certificate.user_id).join(Course, Course.id == Certificate.course_id).where(Certificate.verification_code == verification_code))).first()
        if not row:
            raise HTTPException(status_code=404, detail="Сертификат с таким кодом не найден")
        certificate, recipient_name, course_title = row
        revoked = certificate.revoked_at is not None
        return CertificateVerificationOut(valid=not revoked, revoked=revoked, certificate_number=certificate.certificate_number, verification_code=certificate.verification_code, recipient_name=recipient_name, course_title=course_title, issued_at=certificate.issued_at.isoformat())


@app.get("/api/v1/certificates/{certificate_id}/pdf", tags=["certificates"])
async def download_certificate(certificate_id: int, user: User = Depends(current_user)):
    async with SessionLocal() as session:
        certificate = await session.get(Certificate, certificate_id)
        if not certificate or certificate.user_id != user.id:
            raise HTTPException(status_code=404, detail="Сертификат не найден")
        course = await session.get(Course, certificate.course_id)
        if not course:
            raise HTTPException(status_code=404, detail="Курс не найден")
        pdf = certificate_pdf(recipient=user.full_name, course_title=course.title, certificate_number=certificate.certificate_number, verification_code=certificate.verification_code, issued_at=certificate.issued_at)
        return StreamingResponse(BytesIO(pdf), media_type="application/pdf", headers={"Content-Disposition": f'attachment; filename="certificate-{certificate.certificate_number}.pdf"'})


@app.post("/api/v1/admin/certificates/{certificate_id}/revoke", response_model=CertificateOut, tags=["admin"])
async def revoke_certificate(certificate_id: int, _: User = Depends(require_permission("admin:certificates"))):
    async with SessionLocal() as session:
        certificate = await session.get(Certificate, certificate_id)
        if not certificate:
            raise HTTPException(status_code=404, detail="Сертификат не найден")
        if certificate.revoked_at is None:
            certificate.revoked_at = datetime.now(timezone.utc)
            await session.commit()
        course = await session.get(Course, certificate.course_id)
        return CertificateOut(id=certificate.id, course_id=certificate.course_id, course_title=course.title, certificate_number=certificate.certificate_number, verification_code=certificate.verification_code, issued_at=certificate.issued_at.isoformat(), revoked=True)


@app.get("/api/v1/courses", response_model=list[CourseOut], tags=["courses"])
async def list_courses(q: str | None = None, category: str | None = None):
    cache_key = "course-catalog:" + hashlib.sha256(f"{(q or '').strip().casefold()}|{(category or '').strip()}".encode()).hexdigest()
    try:
        cached = await redis_cache.get(cache_key)
        if cached:
            return [CourseOut.model_validate(item) for item in json.loads(cached)]
    except RedisError:
        pass
    async with SessionLocal() as session:
        statement = select(Course).where(Course.published.is_(True), Course.status == "published", Course.visibility == "public").order_by(Course.id)
        if q:
            statement = statement.where(Course.title.ilike(f"%{q.strip()}%") | Course.description.ilike(f"%{q.strip()}%"))
        if category and category != "Все направления":
            statement = statement.where(Course.category == category)
        courses = (await session.scalars(statement)).all()
    try:
        await redis_cache.setex(cache_key, 45, json.dumps([CourseOut.model_validate(course).model_dump(mode="json") for course in courses]))
    except RedisError:
        pass
    return courses


@app.get("/api/v1/categories", tags=["courses"])
async def list_course_categories():
    async with SessionLocal() as session:
        names = set((await session.scalars(select(CourseCategory.name))).all())
        names.update((await session.scalars(select(Course.category).distinct())).all())
        return sorted(names, key=str.casefold)


@app.post("/api/v1/admin/categories", status_code=201, tags=["admin"])
async def create_course_category(payload: CourseCategoryIn, _: User = Depends(require_permission("admin:users"))):
    async with SessionLocal() as session:
        name = payload.name.strip()
        exists = await session.scalar(select(CourseCategory.id).where(func.lower(CourseCategory.name) == name.lower()).limit(1))
        if exists:
            raise HTTPException(status_code=409, detail="Такое направление уже существует")
        item = CourseCategory(name=name)
        session.add(item)
        await session.commit()
        await session.refresh(item)
        return {"id": item.id, "name": item.name}


@app.get("/api/v1/admin/categories", tags=["admin"])
async def admin_list_course_categories(_: User = Depends(require_permission("admin:users"))):
    async with SessionLocal() as session:
        rows = (await session.scalars(select(CourseCategory).order_by(CourseCategory.name))).all()
        return [{"id": item.id, "name": item.name} for item in rows]


@app.put("/api/v1/admin/categories/{category_id}", tags=["admin"])
async def rename_course_category(category_id: int, payload: CourseCategoryIn, _: User = Depends(require_permission("admin:users"))):
    async with SessionLocal() as session:
        item = await session.get(CourseCategory, category_id)
        if item is None:
            raise HTTPException(status_code=404, detail="Направление не найдено")
        name = payload.name.strip()
        duplicate = await session.scalar(select(CourseCategory.id).where(func.lower(CourseCategory.name) == name.lower(), CourseCategory.id != category_id).limit(1))
        if duplicate:
            raise HTTPException(status_code=409, detail="Такое направление уже существует")
        old_name = item.name
        item.name = name
        await session.execute(update(Course).where(Course.category == old_name).values(category=name))
        await session.commit()
        return {"id": item.id, "name": item.name}


@app.delete("/api/v1/admin/categories/{category_id}", status_code=204, tags=["admin"])
async def delete_course_category(category_id: int, _: User = Depends(require_permission("admin:users"))):
    async with SessionLocal() as session:
        item = await session.get(CourseCategory, category_id)
        if item is None:
            raise HTTPException(status_code=404, detail="Направление не найдено")
        count = await session.scalar(select(func.count(Course.id)).where(Course.category == item.name)) or 0
        if count:
            raise HTTPException(status_code=409, detail="Перед удалением перенесите курсы в другое направление")
        await session.delete(item)
        await session.commit()


@app.get("/api/v1/courses/by-code/{share_code}", response_model=CourseOut, tags=["courses"])
async def course_by_share_code(share_code: str):
    async with SessionLocal() as session:
        course = await session.scalar(select(Course).where(Course.share_code == share_code, Course.visibility == "link", Course.published.is_(True), Course.status == "published"))
        if not course:
            raise HTTPException(status_code=404, detail="Курс по этой ссылке не найден или ещё не опубликован")
        return course


@app.get("/api/v1/courses/mine", response_model=list[CourseOut], tags=["courses"])
async def my_courses(user: User = Depends(require_permission("course:create"))):
    async with SessionLocal() as session:
        statement = select(Course).where(Course.created_by == user.id).order_by(Course.id.desc())
        if user.role == "admin":
            statement = select(Course).order_by(Course.id.desc())
        return (await session.scalars(statement)).all()


@app.post("/api/v1/courses", response_model=CourseOut, status_code=201, tags=["courses"])
async def create_course(payload: CourseCreate, user: User = Depends(require_permission("course:create"))):
    async with SessionLocal() as session:
        values = payload.model_dump()
        if values["visibility"] == "link":
            values["share_code"] = secrets.token_urlsafe(12)
        course = Course(**values, author=user.full_name, published=False, status="draft", created_by=user.id)
        session.add(course)
        await session.commit()
        await session.refresh(course)
        return course


@app.put("/api/v1/courses/{course_id}", response_model=CourseOut, tags=["courses"])
async def update_course(course_id: int, payload: CourseUpdate, user: User = Depends(require_permission("course:create"))):
    async with SessionLocal() as session:
        course = await session.get(Course, course_id)
        if not course:
            raise HTTPException(status_code=404, detail="Курс не найден")
        if course.created_by != user.id and user.role != "admin":
            raise HTTPException(status_code=403, detail="Можно редактировать только свой курс")
        if course.status == "published" and user.role != "admin":
            raise HTTPException(status_code=409, detail="Опубликованный курс нельзя менять напрямую")
        patch = payload.model_dump(exclude_unset=True, exclude_none=True)
        if "visibility" in patch:
            if patch["visibility"] == "link" and (course.visibility != "link" or not course.share_code):
                patch["share_code"] = secrets.token_urlsafe(12)
            elif patch["visibility"] == "public":
                patch["share_code"] = None
        for key, value in patch.items():
            setattr(course, key, value)
        if course.status == "review":
            course.status = "draft"
        await session.commit()
        await session.refresh(course)
        return course


@app.put("/api/v1/courses/{course_id}/curriculum", response_model=CourseDetailOut, tags=["courses"])
async def update_curriculum(course_id: int, payload: CurriculumUpdate, user: User = Depends(require_permission("course:create"))):
    section_positions = [section.position for section in payload.sections]
    if len(section_positions) != len(set(section_positions)):
        raise HTTPException(status_code=422, detail="Позиции разделов должны быть уникальными")
    async with SessionLocal() as session:
        course = await session.get(Course, course_id)
        if not course:
            raise HTTPException(status_code=404, detail="Курс не найден")
        if course.created_by != user.id and user.role != "admin":
            raise HTTPException(status_code=403, detail="Можно редактировать только свой курс")
        if course.status == "published" and user.role != "admin":
            raise HTTPException(status_code=409, detail="Программу опубликованного курса нельзя менять напрямую")
        old_sections = (await session.scalars(select(Section).where(Section.course_id == course_id))).all()
        old_section_by_id = {section.id: section for section in old_sections}
        old_lessons = (await session.scalars(select(Lesson).where(Lesson.section_id.in_(old_section_by_id.keys())))).all() if old_section_by_id else []
        old_lesson_by_id = {lesson.id: lesson for lesson in old_lessons}
        for existing_section in old_sections:
            existing_section.position += 100000
        for existing_lesson in old_lessons:
            existing_lesson.position += 100000
        await session.flush()
        requested_section_ids = [section.id for section in payload.sections if section.id is not None]
        if len(requested_section_ids) != len(set(requested_section_ids)) or any(section_id not in old_section_by_id for section_id in requested_section_ids):
            raise HTTPException(status_code=422, detail="В программе указан чужой или повторяющийся раздел")
        retained_section_ids: set[int] = set()
        retained_lesson_ids: set[int] = set()
        lesson_positions: dict[int | None, set[int]] = {}
        lesson_total = 0
        for section_draft in payload.sections:
            positions = [lesson.position for lesson in section_draft.lessons]
            if len(positions) != len(set(positions)):
                raise HTTPException(status_code=422, detail="Позиции уроков в разделе должны быть уникальными")
            if section_draft.id is not None:
                section = old_section_by_id[section_draft.id]
                retained_section_ids.add(section.id)
                section.title = section_draft.title
                section.position = section_draft.position
            else:
                section = Section(course_id=course_id, title=section_draft.title, position=section_draft.position)
                session.add(section)
                await session.flush()
                retained_section_ids.add(section.id)
            section_lesson_ids = [lesson.id for lesson in section_draft.lessons if lesson.id is not None]
            if len(section_lesson_ids) != len(set(section_lesson_ids)) or any(lesson_id not in old_lesson_by_id or old_lesson_by_id[lesson_id].section_id != section.id for lesson_id in section_lesson_ids):
                raise HTTPException(status_code=422, detail="В программе указан чужой или повторяющийся урок")
            for lesson_draft in section_draft.lessons:
                lesson_total += 1
                values = lesson_draft.model_dump(exclude={"id"})
                values["video_url"] = values["video_url"] or None
                if lesson_draft.id is None:
                    lesson = Lesson(section_id=section.id, **values)
                    session.add(lesson)
                else:
                    lesson = old_lesson_by_id[lesson_draft.id]
                    for key, value in values.items():
                        setattr(lesson, key, value)
                    retained_lesson_ids.add(lesson.id)
                if lesson.id:
                    retained_lesson_ids.add(lesson.id)
        deleted_lesson_ids = set(old_lesson_by_id) - retained_lesson_ids
        deleted_section_ids = set(old_section_by_id) - retained_section_ids
        deleted_materials = []
        if deleted_lesson_ids:
            deleted_materials = (await session.scalars(select(LessonMaterial).where(LessonMaterial.lesson_id.in_(deleted_lesson_ids)))).all()
            await session.execute(delete(LessonMaterial).where(LessonMaterial.lesson_id.in_(deleted_lesson_ids)))
            await session.execute(delete(LessonCompletion).where(LessonCompletion.lesson_id.in_(deleted_lesson_ids)))
            await session.execute(delete(Lesson).where(Lesson.id.in_(deleted_lesson_ids)))
        if deleted_section_ids:
            await session.execute(delete(Section).where(Section.id.in_(deleted_section_ids)))
        course.lessons = lesson_total
        await session.flush()
        sections = (await session.scalars(select(Section).where(Section.course_id == course_id).order_by(Section.position))).all()
        lessons = (await session.scalars(select(Lesson).where(Lesson.section_id.in_([s.id for s in sections])).order_by(Lesson.section_id, Lesson.position))).all()
        await session.commit()
        if deleted_materials:
            upload_root = Path(settings.upload_directory).resolve()
            for material in deleted_materials:
                await asyncio.to_thread((upload_root / material.storage_key).unlink, missing_ok=True)
        return CourseDetailOut(**CourseOut.model_validate(course).model_dump(), sections=[SectionOut(id=s.id, title=s.title, position=s.position, lessons=[LessonOut(id=l.id, title=l.title, content=l.content, video_url=l.video_url, duration_minutes=l.duration_minutes, position=l.position, is_preview=l.is_preview) for l in lessons if l.section_id == s.id]) for s in sections], has_access=True)


@app.get("/api/v1/courses/{course_id}", response_model=CourseDetailOut, tags=["courses"])
async def course_detail(course_id: int, code: str | None = None, user: User | None = Depends(optional_user)):
    async with SessionLocal() as session:
        course = await session.get(Course, course_id)
        if not course:
            raise HTTPException(status_code=404, detail="Курс не найден")
        owner = user is not None and (course.created_by == user.id or user.role == "admin")
        if (not course.published or course.status != "published") and not owner:
            raise HTTPException(status_code=404, detail="Курс не найден")
        code_access = bool(code and course.visibility == "link" and secrets.compare_digest(code, course.share_code or ""))
        has_access = owner or code_access
        if user and not has_access:
            has_access = bool(await session.scalar(select(Enrollment.id).where(Enrollment.user_id == user.id, Enrollment.course_id == course_id).limit(1)))
        if course.visibility == "link" and not has_access:
            raise HTTPException(status_code=404, detail="Для просмотра курса нужна пригласительная ссылка")
        sections = (await session.scalars(select(Section).where(Section.course_id == course_id).order_by(Section.position))).all()
        lessons = (await session.scalars(select(Lesson).where(Lesson.section_id.in_([s.id for s in sections])).order_by(Lesson.section_id, Lesson.position))).all() if sections else []
        materials_by_lesson = {}
        if lessons:
            materials = (await session.scalars(select(LessonMaterial).where(LessonMaterial.lesson_id.in_([lesson.id for lesson in lessons])).order_by(LessonMaterial.id))).all()
            for material in materials:
                materials_by_lesson.setdefault(material.lesson_id, []).append(material)
        completed_ids: set[int] = set()
        tests_by_lesson = {}
        if lessons:
            tests = (await session.scalars(select(LearningTest).where(LearningTest.lesson_id.in_([lesson.id for lesson in lessons])))).all()
            tests_by_lesson = {test.lesson_id: test.id for test in tests}
        assignments_by_lesson = {}
        submissions_by_assignment = {}
        if lessons:
            assignments = (await session.scalars(select(PracticeAssignment).where(PracticeAssignment.lesson_id.in_([lesson.id for lesson in lessons])))).all()
            assignments_by_lesson = {assignment.lesson_id: assignment for assignment in assignments}
            if user and has_access and assignments:
                latest_submissions = (await session.scalars(select(PracticeSubmission).where(PracticeSubmission.user_id == user.id, PracticeSubmission.assignment_id.in_([assignment.id for assignment in assignments])).order_by(PracticeSubmission.submitted_at.desc(), PracticeSubmission.id.desc()))).all()
                for submission in latest_submissions:
                    submissions_by_assignment.setdefault(submission.assignment_id, submission)
        if user and lessons:
            completed_ids = set((await session.scalars(select(LessonCompletion.lesson_id).where(LessonCompletion.user_id == user.id, LessonCompletion.lesson_id.in_([l.id for l in lessons])))).all())
        response_sections = []
        for section in sections:
            section_lessons = []
            for lesson in lessons:
                if lesson.section_id != section.id:
                    continue
                visible = has_access or lesson.is_preview
                assignment = assignments_by_lesson.get(lesson.id) if visible else None
                submission = submissions_by_assignment.get(assignment.id) if assignment else None
                section_lessons.append(LessonOut(id=lesson.id, title=lesson.title, content=lesson.content if visible else None, video_url=lesson.video_url if visible else None, materials=[lesson_material_out(material) for material in materials_by_lesson.get(lesson.id, [])] if visible else [], duration_minutes=lesson.duration_minutes, position=lesson.position, is_preview=lesson.is_preview, completed=lesson.id in completed_ids, test_id=tests_by_lesson.get(lesson.id), practice_assignment=PracticeAssignmentOut.model_validate(assignment) if assignment else None, practice_submission=PracticeSubmissionOut(id=submission.id, assignment_id=submission.assignment_id, answer_text=submission.answer_text, attachments=[practice_attachment_out(submission.id, item) for item in submission.attachments or []], status=submission.status, score=submission.score, feedback=submission.feedback, submitted_at=submission.submitted_at.isoformat(), reviewed_at=submission.reviewed_at.isoformat() if submission.reviewed_at else None) if submission else None))
            response_sections.append(SectionOut(id=section.id, title=section.title, position=section.position, lessons=section_lessons))
        return CourseDetailOut(**CourseOut.model_validate(course).model_dump(), sections=response_sections, has_access=has_access)


async def serialize_test(session, test: LearningTest, reveal_answers: bool) -> TestOut:
    questions = (await session.scalars(select(TestQuestion).where(TestQuestion.test_id == test.id).order_by(TestQuestion.position, TestQuestion.id))).all()
    result_questions = []
    for question in questions:
        options = (await session.scalars(select(AnswerOption).where(AnswerOption.question_id == question.id).order_by(AnswerOption.position, AnswerOption.id))).all()
        visible_options = options if reveal_answers or question.question_type != "text" else []
        result_questions.append(QuestionOut(id=question.id, prompt=question.prompt, question_type=question.question_type, points=question.points, position=question.position, options=[AnswerOptionOut(id=option.id, text=option.text, position=option.position, is_correct=option.is_correct if reveal_answers else None) for option in visible_options]))
    return TestOut(id=test.id, lesson_id=test.lesson_id, title=test.title, pass_score=test.pass_score, max_attempts=test.max_attempts, time_limit_minutes=test.time_limit_minutes, questions=result_questions)


async def get_owned_lesson(session, lesson_id: int, user: User) -> Lesson:
    lesson = await session.get(Lesson, lesson_id)
    if not lesson:
        raise HTTPException(status_code=404, detail="Урок не найден")
    section = await session.get(Section, lesson.section_id)
    course = await session.get(Course, section.course_id)
    if course.created_by != user.id and user.role != "admin":
        raise HTTPException(status_code=403, detail="Можно изменять тесты только в собственном курсе")
    return lesson


async def can_review_course(session, course_id: int, reviewer: User) -> bool:
    if reviewer.role == "admin":
        return True
    course = await session.get(Course, course_id)
    if course is None:
        return False
    if course.created_by == reviewer.id:
        return True
    return bool(await session.scalar(select(CourseReviewer.id).where(CourseReviewer.course_id == course_id, CourseReviewer.user_id == reviewer.id).limit(1)))


async def can_manage_course_reviewers(session, course_id: int, actor: User) -> Course:
    course = await session.get(Course, course_id)
    if course is None:
        raise HTTPException(status_code=404, detail="Курс не найден")
    if actor.role != "admin" and course.created_by != actor.id:
        raise HTTPException(status_code=403, detail="Назначать проверяющих может автор курса или администратор")
    return course


@app.get("/api/v1/courses/{course_id}/reviewers", tags=["practice"])
async def get_course_reviewers(course_id: int, actor: User = Depends(require_permission("course:create"))):
    async with SessionLocal() as session:
        await can_manage_course_reviewers(session, course_id, actor)
        reviewer_permission = select(Permission.id).where(Permission.key == "submission:review").scalar_subquery()
        candidates = (await session.scalars(
            select(User).join(user_roles, user_roles.c.user_id == User.id)
            .join(role_permissions, role_permissions.c.role_id == user_roles.c.role_id)
            .where(role_permissions.c.permission_id == reviewer_permission, User.is_active.is_(True))
            .distinct().order_by(User.full_name)
        )).all()
        assigned_ids = (await session.scalars(select(CourseReviewer.user_id).where(CourseReviewer.course_id == course_id))).all()
        return {"available": [CourseReviewerUserOut(id=user.id, email=user.email, full_name=user.full_name) for user in candidates], "assigned_ids": assigned_ids}


@app.put("/api/v1/courses/{course_id}/reviewers", tags=["practice"])
async def set_course_reviewers(course_id: int, payload: CourseReviewersUpdate, actor: User = Depends(require_permission("course:create"))):
    async with SessionLocal() as session:
        await can_manage_course_reviewers(session, course_id, actor)
        reviewer_ids = set(payload.user_ids)
        if reviewer_ids:
            reviewer_permission = select(Permission.id).where(Permission.key == "submission:review").scalar_subquery()
            eligible_ids = set((await session.scalars(
                select(User.id).join(user_roles, user_roles.c.user_id == User.id)
                .join(role_permissions, role_permissions.c.role_id == user_roles.c.role_id)
                .where(User.id.in_(reviewer_ids), User.is_active.is_(True), role_permissions.c.permission_id == reviewer_permission)
                .distinct()
            )).all())
            if eligible_ids != reviewer_ids:
                raise HTTPException(status_code=422, detail="Все выбранные пользователи должны иметь активную роль проверяющего")
        await session.execute(delete(CourseReviewer).where(CourseReviewer.course_id == course_id))
        session.add_all(CourseReviewer(course_id=course_id, user_id=reviewer_id, assigned_by=actor.id) for reviewer_id in sorted(reviewer_ids))
        await session.commit()
        return {"course_id": course_id, "assigned_ids": sorted(reviewer_ids)}


MAX_PRACTICE_FILES = 5
PRACTICE_FILE_TYPES = {
    ".pdf": ("application/pdf", lambda data: data.startswith(b"%PDF-")),
    ".png": ("image/png", lambda data: data.startswith(b"\x89PNG\r\n\x1a\n")),
    ".jpg": ("image/jpeg", lambda data: data.startswith(b"\xff\xd8\xff")),
    ".jpeg": ("image/jpeg", lambda data: data.startswith(b"\xff\xd8\xff")),
    ".txt": ("text/plain", lambda data: _is_utf8_text(data)),
    ".md": ("text/markdown", lambda data: _is_utf8_text(data)),
}


def _is_utf8_text(data: bytes) -> bool:
    if b"\x00" in data:
        return False
    try:
        data.decode("utf-8-sig")
        return True
    except UnicodeDecodeError:
        return False


async def store_practice_attachments(files: list[UploadFile]) -> list[dict]:
    if len(files) > MAX_PRACTICE_FILES:
        raise HTTPException(status_code=413, detail=f"Можно прикрепить не более {MAX_PRACTICE_FILES} файлов")
    upload_root = Path(settings.upload_directory).resolve()
    await asyncio.to_thread(upload_root.mkdir, parents=True, exist_ok=True)
    stored: list[dict] = []
    try:
        for upload in files:
            raw_name = (upload.filename or "").replace("\\", "/").split("/")[-1]
            extension = Path(raw_name).suffix.lower()
            file_type = PRACTICE_FILE_TYPES.get(extension)
            if file_type is None:
                raise HTTPException(status_code=415, detail="Можно загрузить файлы PDF, PNG, JPEG, TXT и MD")
            data = await upload.read(settings.max_practice_attachment_bytes + 1)
            if not data:
                raise HTTPException(status_code=422, detail="Пустой файл нельзя прикрепить")
            if len(data) > settings.max_practice_attachment_bytes:
                raise HTTPException(status_code=413, detail="Размер каждого файла не должен превышать 10 МБ")
            content_type, validator = file_type
            if not validator(data):
                raise HTTPException(status_code=415, detail=f"Содержимое файла {raw_name or 'без имени'} не соответствует его типу")
            safe_name = "".join(character for character in raw_name if character.isprintable() and character not in "\r\n")[:180] or f"attachment{extension}"
            attachment_id = uuid4().hex
            storage_key = f"{uuid4().hex}{extension}"
            target = (upload_root / storage_key).resolve()
            if target.parent != upload_root:
                raise HTTPException(status_code=400, detail="Некорректное имя файла")
            await asyncio.to_thread(target.write_bytes, data)
            stored.append({"id": attachment_id, "filename": safe_name, "storage_key": storage_key, "content_type": content_type, "size": len(data)})
        return stored
    except Exception:
        for item in stored:
            try:
                await asyncio.to_thread((upload_root / item["storage_key"]).unlink, missing_ok=True)
            except OSError:
                pass
        raise


def practice_attachment_out(submission_id: int, attachment: dict) -> PracticeAttachmentOut:
    return PracticeAttachmentOut(id=attachment["id"], filename=attachment["filename"], size=attachment["size"], download_url=f"/api/v1/practice/submissions/{submission_id}/attachments/{attachment['id']}")


def practice_submission_out(submission: PracticeSubmission) -> PracticeSubmissionOut:
    return PracticeSubmissionOut(id=submission.id, assignment_id=submission.assignment_id, answer_text=submission.answer_text, attachments=[practice_attachment_out(submission.id, item) for item in submission.attachments or []], status=submission.status, score=submission.score, feedback=submission.feedback, submitted_at=submission.submitted_at.isoformat(), reviewed_at=submission.reviewed_at.isoformat() if submission.reviewed_at else None)


def lesson_material_out(material: LessonMaterial) -> LessonMaterialOut:
    return LessonMaterialOut(id=material.id, lesson_id=material.lesson_id, filename=material.filename, size=material.size, download_url=f"/api/v1/materials/{material.id}/download")


@app.post("/api/v1/lessons/{lesson_id}/materials", response_model=LessonMaterialOut, status_code=201, tags=["materials"])
async def upload_lesson_material(lesson_id: int, file: UploadFile = File(...), user: User = Depends(require_permission("course:create"))):
    async with SessionLocal() as session:
        await get_owned_lesson(session, lesson_id, user)
        current_count = await session.scalar(select(func.count(LessonMaterial.id)).where(LessonMaterial.lesson_id == lesson_id))
        if current_count >= 5:
            raise HTTPException(status_code=413, detail="К одному уроку можно прикрепить не более 5 файлов")
        uploaded = await store_practice_attachments([file])
        saved = uploaded[0]
        material = LessonMaterial(lesson_id=lesson_id, filename=saved["filename"], storage_key=saved["storage_key"], content_type=saved["content_type"], size=saved["size"], uploaded_by=user.id)
        try:
            session.add(material)
            await session.commit()
            await session.refresh(material)
        except Exception:
            await session.rollback()
            upload_root = Path(settings.upload_directory).resolve()
            await asyncio.to_thread((upload_root / saved["storage_key"]).unlink, missing_ok=True)
            raise
        return lesson_material_out(material)


@app.delete("/api/v1/materials/{material_id}", status_code=204, tags=["materials"])
async def delete_lesson_material(material_id: int, user: User = Depends(require_permission("course:create"))):
    async with SessionLocal() as session:
        material = await session.get(LessonMaterial, material_id)
        if material is None:
            raise HTTPException(status_code=404, detail="Материал не найден")
        await get_owned_lesson(session, material.lesson_id, user)
        storage_key = material.storage_key
        await session.delete(material)
        await session.commit()
        await asyncio.to_thread((Path(settings.upload_directory).resolve() / storage_key).unlink, missing_ok=True)


@app.get("/api/v1/materials/{material_id}/download", response_class=FileResponse, tags=["materials"])
async def download_lesson_material(material_id: int, user: User | None = Depends(optional_user)):
    async with SessionLocal() as session:
        material = await session.get(LessonMaterial, material_id)
        if material is None:
            raise HTTPException(status_code=404, detail="Материал не найден")
        lesson = await session.get(Lesson, material.lesson_id)
        section = await session.get(Section, lesson.section_id)
        course = await session.get(Course, section.course_id)
        owner = user is not None and (course.created_by == user.id or user.role == "admin")
        public_preview = (
            course.published
            and course.status == "published"
            and course.visibility == "public"
            and lesson.is_preview
        )
        allowed = owner or public_preview
        if user is not None and not allowed:
            allowed = bool(await session.scalar(select(Enrollment.id).where(Enrollment.user_id == user.id, Enrollment.course_id == course.id).limit(1)))
        if not allowed:
            raise HTTPException(status_code=403, detail="Запишитесь на курс, чтобы скачать этот материал")
        upload_root = Path(settings.upload_directory).resolve()
        file_path = (upload_root / material.storage_key).resolve()
        if file_path.parent != upload_root or not file_path.is_file():
            raise HTTPException(status_code=404, detail="Файл материала не найден")
        return FileResponse(file_path, media_type=material.content_type, filename=material.filename)


@app.put("/api/v1/lessons/{lesson_id}/assignment", response_model=PracticeAssignmentOut, tags=["practice"])
async def save_practice_assignment(lesson_id: int, payload: PracticeAssignmentDraft, user: User = Depends(require_permission("course:create"))):
    async with SessionLocal() as session:
        await get_owned_lesson(session, lesson_id, user)
        assignment = await session.scalar(select(PracticeAssignment).where(PracticeAssignment.lesson_id == lesson_id))
        if assignment is None:
            assignment = PracticeAssignment(lesson_id=lesson_id, **payload.model_dump())
            session.add(assignment)
        else:
            for key, value in payload.model_dump().items():
                setattr(assignment, key, value)
        await session.commit()
        await session.refresh(assignment)
        return assignment


@app.delete("/api/v1/lessons/{lesson_id}/assignment", status_code=204, tags=["practice"])
async def delete_practice_assignment(lesson_id: int, user: User = Depends(require_permission("course:create"))):
    async with SessionLocal() as session:
        await get_owned_lesson(session, lesson_id, user)
        assignment = await session.scalar(select(PracticeAssignment).where(PracticeAssignment.lesson_id == lesson_id))
        if assignment:
            await session.delete(assignment)
            await session.commit()


@app.post("/api/v1/lessons/{lesson_id}/assignment/submissions", response_model=PracticeSubmissionOut, status_code=201, tags=["practice"])
async def submit_practice_work(lesson_id: int, answer_text: str = Form(default="", max_length=30000), files: list[UploadFile] = File(default=[]), user: User = Depends(current_user)):
    answer_text = answer_text.strip()
    if not answer_text and not files:
        raise HTTPException(status_code=422, detail="Добавьте текст ответа или прикрепите файл")
    async with SessionLocal() as session:
        assignment = await session.scalar(select(PracticeAssignment).where(PracticeAssignment.lesson_id == lesson_id))
        if assignment is None:
            raise HTTPException(status_code=404, detail="Практическое задание не найдено")
        lesson = await session.get(Lesson, lesson_id)
        section = await session.get(Section, lesson.section_id)
        course = await session.get(Course, section.course_id)
        enrolled = await session.scalar(select(Enrollment.id).where(Enrollment.user_id == user.id, Enrollment.course_id == course.id).limit(1))
        if not enrolled:
            raise HTTPException(status_code=403, detail="Запишитесь на курс, чтобы отправить работу")
        previous = await session.scalar(select(PracticeSubmission).where(PracticeSubmission.assignment_id == assignment.id, PracticeSubmission.user_id == user.id).order_by(PracticeSubmission.submitted_at.desc(), PracticeSubmission.id.desc()).limit(1))
        if previous and previous.status in ("submitted", "accepted"):
            message = "Работа уже ожидает проверки" if previous.status == "submitted" else "Задание уже принято"
            raise HTTPException(status_code=409, detail=message)
        attachments = await store_practice_attachments(files)
        submission_values = {"assignment_id": assignment.id, "user_id": user.id, "answer_text": answer_text, "attachments": attachments}
        if assignment.grading_mode == "exact_text":
            normalize = lambda value: " ".join(value.casefold().split())
            correct = bool(answer_text.strip()) and normalize(answer_text) in {normalize(answer) for answer in assignment.accepted_answers or []}
            submission_values.update(status="accepted" if correct else "needs_revision", score=assignment.max_score if correct else 0, feedback="Ответ совпал с допустимым вариантом." if correct else "Ответ не совпал с допустимыми вариантами. Проверьте формулировку и отправьте ещё раз.", reviewed_at=datetime.now(timezone.utc))
        submission = PracticeSubmission(**submission_values)
        try:
            session.add(submission)
            await session.commit()
            await session.refresh(submission)
        except Exception:
            await session.rollback()
            upload_root = Path(settings.upload_directory).resolve()
            for item in attachments:
                await asyncio.to_thread((upload_root / item["storage_key"]).unlink, missing_ok=True)
            raise
        return practice_submission_out(submission)


@app.get("/api/v1/practice/submissions/{submission_id}/attachments/{attachment_id}", response_class=FileResponse, tags=["practice"])
async def download_practice_attachment(submission_id: int, attachment_id: str, user: User = Depends(current_user)):
    async with SessionLocal() as session:
        submission = await session.get(PracticeSubmission, submission_id)
        if submission is None:
            raise HTTPException(status_code=404, detail="Вложение не найдено")
        is_owner = submission.user_id == user.id
        if not is_owner:
            assignment = await session.get(PracticeAssignment, submission.assignment_id)
            lesson = await session.get(Lesson, assignment.lesson_id)
            section = await session.get(Section, lesson.section_id)
            if not await can_review_course(session, section.course_id, user):
                raise HTTPException(status_code=403, detail="Работа не назначена вам на проверку")
        attachment = next((item for item in submission.attachments or [] if item.get("id") == attachment_id), None)
        if attachment is None:
            raise HTTPException(status_code=404, detail="Вложение не найдено")
        upload_root = Path(settings.upload_directory).resolve()
        storage_key = attachment.get("storage_key", "")
        file_path = (upload_root / storage_key).resolve()
        if not storage_key or file_path.parent != upload_root or not file_path.is_file():
            raise HTTPException(status_code=404, detail="Файл не найден")
        return FileResponse(file_path, media_type=attachment.get("content_type", "application/octet-stream"), filename=attachment.get("filename", "attachment"))


@app.get("/api/v1/practice/submissions/review", response_model=list[PracticeReviewSubmissionOut], tags=["practice"])
async def list_practice_submissions(user: User = Depends(current_user)):
    async with SessionLocal() as session:
        statement = select(PracticeSubmission, PracticeAssignment, Lesson, Section, Course, User).join(PracticeAssignment, PracticeAssignment.id == PracticeSubmission.assignment_id).join(Lesson, Lesson.id == PracticeAssignment.lesson_id).join(Section, Section.id == Lesson.section_id).join(Course, Course.id == Section.course_id).join(User, User.id == PracticeSubmission.user_id).where(PracticeSubmission.status == "submitted")
        if user.role != "admin":
            assigned_to_user = exists(select(CourseReviewer.id).where(CourseReviewer.course_id == Course.id, CourseReviewer.user_id == user.id))
            statement = statement.where((Course.created_by == user.id) | assigned_to_user)
        rows = (await session.execute(statement.order_by(PracticeSubmission.submitted_at, PracticeSubmission.id))).all()
        return [PracticeReviewSubmissionOut(id=submission.id, assignment_id=submission.assignment_id, answer_text=submission.answer_text, attachments=[practice_attachment_out(submission.id, item) for item in submission.attachments or []], status=submission.status, score=submission.score, feedback=submission.feedback, submitted_at=submission.submitted_at.isoformat(), reviewed_at=submission.reviewed_at.isoformat() if submission.reviewed_at else None, assignment_title=assignment.title, max_score=assignment.max_score, lesson_id=lesson.id, lesson_title=lesson.title, course_id=course.id, course_title=course.title, user_id=learner.id, full_name=learner.full_name, email=learner.email) for submission, assignment, lesson, section, course, learner in rows]


@app.put("/api/v1/practice/submissions/{submission_id}/review", response_model=PracticeReviewSubmissionOut, tags=["practice"])
async def review_practice_submission(submission_id: int, payload: PracticeReviewIn, reviewer: User = Depends(current_user)):
    async with SessionLocal() as session:
        row = (await session.execute(select(PracticeSubmission, PracticeAssignment, Lesson, Section, Course, User).join(PracticeAssignment, PracticeAssignment.id == PracticeSubmission.assignment_id).join(Lesson, Lesson.id == PracticeAssignment.lesson_id).join(Section, Section.id == Lesson.section_id).join(Course, Course.id == Section.course_id).join(User, User.id == PracticeSubmission.user_id).where(PracticeSubmission.id == submission_id))).first()
        if row is None:
            raise HTTPException(status_code=404, detail="Работа не найдена")
        submission, assignment, lesson, section, course, learner = row
        if not await can_review_course(session, course.id, reviewer):
            raise HTTPException(status_code=403, detail="Работа не назначена вам на проверку")
        if submission.status != "submitted":
            raise HTTPException(status_code=409, detail="Эта работа уже проверена")
        if payload.score is not None and payload.score > assignment.max_score:
            raise HTTPException(status_code=422, detail=f"Оценка не может превышать {assignment.max_score:g}")
        if payload.status == "accepted" and payload.score is None:
            raise HTTPException(status_code=422, detail="Для принятой работы укажите оценку")
        submission.status = payload.status
        submission.score = payload.score
        submission.feedback = payload.feedback.strip() or None
        submission.reviewer_id = reviewer.id
        submission.reviewed_at = datetime.now(timezone.utc)
        session.add(Notification(user_id=learner.id, kind="practice_reviewed", title="Практическая работа проверена", message=f"«{assignment.title}» — {('принято' if payload.status == 'accepted' else 'нужно доработать')}." + (f" Оценка: {payload.score:g}/{assignment.max_score:g}." if payload.score is not None else "")))
        await session.commit()
        await session.refresh(submission)
        return PracticeReviewSubmissionOut(id=submission.id, assignment_id=submission.assignment_id, answer_text=submission.answer_text, attachments=[practice_attachment_out(submission.id, item) for item in submission.attachments or []], status=submission.status, score=submission.score, feedback=submission.feedback, submitted_at=submission.submitted_at.isoformat(), reviewed_at=submission.reviewed_at.isoformat() if submission.reviewed_at else None, assignment_title=assignment.title, max_score=assignment.max_score, lesson_id=lesson.id, lesson_title=lesson.title, course_id=course.id, course_title=course.title, user_id=learner.id, full_name=learner.full_name, email=learner.email)


@app.put("/api/v1/lessons/{lesson_id}/test", response_model=TestOut, tags=["tests"])
async def save_lesson_test(lesson_id: int, payload: TestDraft, user: User = Depends(require_permission("course:create"))):
    question_positions = [question.position for question in payload.questions]
    if len(question_positions) != len(set(question_positions)):
        raise HTTPException(status_code=422, detail="Позиции вопросов должны быть уникальными")
    async with SessionLocal() as session:
        await get_owned_lesson(session, lesson_id, user)
        test = await session.scalar(select(LearningTest).where(LearningTest.lesson_id == lesson_id))
        if test:
            attempts = await session.scalar(select(func.count(TestAttempt.id)).where(TestAttempt.test_id == test.id)) or 0
            if attempts:
                raise HTTPException(status_code=409, detail="Этот тест уже проходили. Чтобы сохранить историю результатов, создайте новый урок для новой версии теста.")
            questions = (await session.scalars(select(TestQuestion.id).where(TestQuestion.test_id == test.id))).all()
            if questions:
                await session.execute(delete(AnswerOption).where(AnswerOption.question_id.in_(questions)))
                await session.execute(delete(TestQuestion).where(TestQuestion.id.in_(questions)))
        else:
            test = LearningTest(lesson_id=lesson_id, title=payload.title, pass_score=payload.pass_score, max_attempts=payload.max_attempts, time_limit_minutes=payload.time_limit_minutes)
            session.add(test)
            await session.flush()
        test.title = payload.title
        test.pass_score = payload.pass_score
        test.max_attempts = payload.max_attempts
        test.time_limit_minutes = payload.time_limit_minutes
        for question_draft in payload.questions:
            question = TestQuestion(test_id=test.id, prompt=question_draft.prompt, question_type=question_draft.question_type, points=question_draft.points, position=question_draft.position)
            session.add(question)
            await session.flush()
            session.add_all([AnswerOption(question_id=question.id, text=option.text, is_correct=option.is_correct, position=option.position) for option in question_draft.options])
        await session.commit()
        await session.refresh(test)
        return await serialize_test(session, test, True)


@app.get("/api/v1/lessons/{lesson_id}/test/author", response_model=TestOut, tags=["tests"])
async def author_lesson_test(lesson_id: int, user: User = Depends(require_permission("course:create"))):
    async with SessionLocal() as session:
        await get_owned_lesson(session, lesson_id, user)
        test = await session.scalar(select(LearningTest).where(LearningTest.lesson_id == lesson_id))
        if not test:
            raise HTTPException(status_code=404, detail="Урок пока без теста")
        return await serialize_test(session, test, True)


@app.delete("/api/v1/lessons/{lesson_id}/test", status_code=204, tags=["tests"])
async def delete_lesson_test(lesson_id: int, user: User = Depends(require_permission("course:create"))):
    async with SessionLocal() as session:
        await get_owned_lesson(session, lesson_id, user)
        test = await session.scalar(select(LearningTest).where(LearningTest.lesson_id == lesson_id))
        if not test:
            return
        attempts = await session.scalar(select(func.count(TestAttempt.id)).where(TestAttempt.test_id == test.id)) or 0
        if attempts:
            raise HTTPException(status_code=409, detail="Нельзя удалить тест с сохранёнными попытками")
        questions = (await session.scalars(select(TestQuestion.id).where(TestQuestion.test_id == test.id))).all()
        if questions:
            await session.execute(delete(AnswerOption).where(AnswerOption.question_id.in_(questions)))
            await session.execute(delete(TestQuestion).where(TestQuestion.id.in_(questions)))
        await session.delete(test)
        await session.commit()


@app.get("/api/v1/lessons/{lesson_id}/test", response_model=TestOut, tags=["tests"])
async def learner_lesson_test(lesson_id: int, user: User | None = Depends(optional_user)):
    async with SessionLocal() as session:
        lesson = await session.get(Lesson, lesson_id)
        if not lesson:
            raise HTTPException(status_code=404, detail="Урок не найден")
        section = await session.get(Section, lesson.section_id)
        course = await session.get(Course, section.course_id)
        owner = user is not None and (course.created_by == user.id or user.role == "admin")
        enrolled = user is not None and bool(await session.scalar(select(Enrollment.id).where(Enrollment.user_id == user.id, Enrollment.course_id == course.id).limit(1)))
        if not (owner or enrolled or (course.published and lesson.is_preview)):
            raise HTTPException(status_code=403, detail="Запишитесь на курс, чтобы открыть тест")
        test = await session.scalar(select(LearningTest).where(LearningTest.lesson_id == lesson_id))
        if not test:
            raise HTTPException(status_code=404, detail="Для урока не создан тест")
        return await serialize_test(session, test, False)


@app.post("/api/v1/lessons/{lesson_id}/test/attempts", response_model=TestStartOut, tags=["tests"])
async def start_test_attempt(lesson_id: int, user: User = Depends(require_permission("course:enroll"))):
    async with SessionLocal() as session:
        lesson = await session.get(Lesson, lesson_id)
        test = await session.scalar(select(LearningTest).where(LearningTest.lesson_id == lesson_id))
        if not lesson or not test:
            raise HTTPException(status_code=404, detail="Тест не найден")
        section = await session.get(Section, lesson.section_id)
        enrollment = await session.scalar(select(Enrollment.id).where(Enrollment.user_id == user.id, Enrollment.course_id == section.course_id))
        if not enrollment:
            raise HTTPException(status_code=403, detail="Запишитесь на курс перед началом теста")
        attempt_number = (await session.scalar(select(func.count(TestAttempt.id)).where(TestAttempt.user_id == user.id, TestAttempt.test_id == test.id))) or 0
        if attempt_number >= test.max_attempts:
            raise HTTPException(status_code=409, detail="Вы использовали все попытки для этого теста")
        attempt = TestAttempt(test_id=test.id, user_id=user.id)
        session.add(attempt)
        await session.commit()
        await session.refresh(attempt)
        return TestStartOut(attempt_id=attempt.id, attempt_number=attempt_number + 1, attempts_remaining=test.max_attempts - attempt_number - 1, test=await serialize_test(session, test, False))


@app.post("/api/v1/tests/attempts/{attempt_id}/submit", response_model=AttemptResultOut, tags=["tests"])
async def submit_test_attempt(attempt_id: int, payload: AttemptSubmitIn, user: User = Depends(require_permission("course:enroll"))):
    async with SessionLocal() as session:
        attempt = await session.get(TestAttempt, attempt_id)
        if not attempt or attempt.user_id != user.id:
            raise HTTPException(status_code=404, detail="Попытка не найдена")
        if attempt.completed_at:
            raise HTTPException(status_code=409, detail="Эта попытка уже завершена")
        test = await session.get(LearningTest, attempt.test_id)
        if test.time_limit_minutes:
            started_at = attempt.started_at.replace(tzinfo=timezone.utc) if attempt.started_at.tzinfo is None else attempt.started_at
            if (datetime.now(timezone.utc) - started_at).total_seconds() > test.time_limit_minutes * 60:
                attempt.completed_at = datetime.now(timezone.utc)
                attempt.score = 0
                await session.commit()
                raise HTTPException(status_code=408, detail="Время теста истекло")
        questions = (await session.scalars(select(TestQuestion).where(TestQuestion.test_id == test.id).order_by(TestQuestion.position))).all()
        submitted = {answer.question_id: answer for answer in payload.answers}
        if len(submitted) != len(payload.answers) or any(question_id not in {question.id for question in questions} for question_id in submitted):
            raise HTTPException(status_code=422, detail="Ответ содержит повторяющийся или неизвестный вопрос")
        total_points = sum(question.points for question in questions)
        earned_points = 0.0
        results = []
        for question in questions:
            answer = submitted.get(question.id)
            selected = set(answer.selected_option_ids) if answer else set()
            text_answer = answer.text_answer if answer else None
            options = (await session.scalars(select(AnswerOption).where(AnswerOption.question_id == question.id))).all()
            option_by_id = {option.id: option for option in options}
            if any(option_id not in option_by_id for option_id in selected):
                raise HTTPException(status_code=422, detail="Выбранный вариант не относится к вопросу")
            correct = {option.id for option in options if option.is_correct}
            if question.question_type == "text":
                normalize = lambda value: " ".join((value or "").casefold().split())
                expected = {normalize(option.text) for option in options if option.is_correct}
                is_correct = bool(text_answer and normalize(text_answer) in expected)
            else:
                is_correct = selected == correct
            points_awarded = question.points if is_correct else 0.0
            earned_points += points_awarded
            session.add(AttemptAnswer(attempt_id=attempt.id, question_id=question.id, selected_options=sorted(selected), text_answer=text_answer, points_awarded=points_awarded))
            results.append(QuestionResultOut(question_id=question.id, points_awarded=points_awarded, is_correct=is_correct, correct_option_ids=sorted(correct)))
        score = round(earned_points * 100 / total_points, 2) if total_points else 0
        attempt.completed_at = datetime.now(timezone.utc)
        attempt.score = score
        attempt.passed = score >= test.pass_score
        if attempt.passed:
            lesson = await session.get(Lesson, test.lesson_id)
            section = await session.get(Section, lesson.section_id)
            existing_completion = await session.scalar(select(LessonCompletion.id).where(LessonCompletion.user_id == user.id, LessonCompletion.lesson_id == lesson.id))
            if not existing_completion:
                session.add(LessonCompletion(user_id=user.id, lesson_id=lesson.id))
            enrollment = await session.scalar(select(Enrollment).where(Enrollment.user_id == user.id, Enrollment.course_id == section.course_id))
            total_lessons = await session.scalar(select(func.count(Lesson.id)).join(Section).where(Section.course_id == section.course_id)) or 0
            completed_lessons = await session.scalar(select(func.count(LessonCompletion.id)).join(Lesson, Lesson.id == LessonCompletion.lesson_id).join(Section, Section.id == Lesson.section_id).where(LessonCompletion.user_id == user.id, Section.course_id == section.course_id)) or 0
            if enrollment:
                enrollment.progress = min(100, int(completed_lessons * 100 / total_lessons)) if total_lessons else 0
                enrollment.completed = total_lessons > 0 and enrollment.progress == 100
                if enrollment.completed:
                    await issue_certificate_if_complete(session, enrollment)
        await session.commit()
        return AttemptResultOut(attempt_id=attempt.id, score=score, passed=attempt.passed, pass_score=test.pass_score, completed_at=attempt.completed_at.isoformat(), results=results)


@app.post("/api/v1/courses/{course_id}/submit", response_model=CourseOut, tags=["courses"])
async def submit_course(course_id: int, user: User = Depends(require_permission("course:create"))):
    async with SessionLocal() as session:
        course = await session.get(Course, course_id)
        if not course:
            raise HTTPException(status_code=404, detail="Курс не найден")
        if course.created_by != user.id and user.role != "admin":
            raise HTTPException(status_code=403, detail="Можно отправить на проверку только свой курс")
        if not course.description.strip():
            raise HTTPException(status_code=422, detail="Добавьте описание курса перед отправкой")
        lesson_count = await session.scalar(select(func.count(Lesson.id)).join(Section).where(Section.course_id == course_id))
        if not lesson_count:
            raise HTTPException(status_code=422, detail="Добавьте хотя бы один раздел и урок перед отправкой")
        ready_count = await session.scalar(select(func.count(Lesson.id)).join(Section).where(Section.course_id == course_id, (func.length(func.trim(Lesson.content)) > 0) | Lesson.video_url.is_not(None)))
        if ready_count != lesson_count:
            raise HTTPException(status_code=422, detail="Добавьте текст или видео в каждый урок перед отправкой")
        course.status = "review"
        course.published = False
        await session.commit()
        await session.refresh(course)
        return course


@app.get("/api/v1/admin/courses/review", response_model=list[CourseOut], tags=["admin"])
async def courses_for_review(_: User = Depends(require_permission("course:moderate"))):
    async with SessionLocal() as session:
        return (await session.scalars(select(Course).where(Course.status == "review").order_by(Course.id))).all()


@app.post("/api/v1/admin/courses/{course_id}/publish", response_model=CourseOut, tags=["admin"])
async def publish_course(course_id: int, _: User = Depends(require_permission("course:moderate"))):
    async with SessionLocal() as session:
        course = await session.get(Course, course_id)
        if not course:
            raise HTTPException(status_code=404, detail="Курс не найден")
        course.status = "published"
        course.published = True
        await session.commit()
        await session.refresh(course)
        return course


@app.get("/api/v1/enrollments", response_model=list[EnrollmentOut], tags=["learning"])
async def list_enrollments(user: User = Depends(current_user)):
    async with SessionLocal() as session:
        rows = (await session.scalars(select(Enrollment).where(Enrollment.user_id == user.id))).all()
        return [EnrollmentOut(course_id=row.course_id, progress=row.progress, completed=row.completed) for row in rows]


@app.post("/api/v1/enrollments/{course_id}", response_model=EnrollmentOut, tags=["learning"])
async def enroll(course_id: int, code: str | None = None, user: User = Depends(require_permission("course:enroll"))):
    async with SessionLocal() as session:
        course = await session.get(Course, course_id)
        if not course or not course.published or course.status != "published":
            raise HTTPException(status_code=404, detail="Курс не найден")
        if course.visibility == "link" and not (code and secrets.compare_digest(code, course.share_code or "")) and not await session.scalar(select(Enrollment.id).where(Enrollment.user_id == user.id, Enrollment.course_id == course_id)):
            raise HTTPException(status_code=404, detail="Для записи нужна пригласительная ссылка")
        existing = await session.scalar(select(Enrollment).where(Enrollment.user_id == user.id, Enrollment.course_id == course_id))
        if existing:
            return EnrollmentOut(course_id=existing.course_id, progress=existing.progress, completed=existing.completed)
        item = Enrollment(user_id=user.id, course_id=course_id)
        session.add(item)
        try:
            await session.commit()
        except IntegrityError:
            await session.rollback()
            item = await session.scalar(select(Enrollment).where(Enrollment.user_id == user.id, Enrollment.course_id == course_id))
        return EnrollmentOut(course_id=item.course_id, progress=item.progress, completed=item.completed)


@app.post("/api/v1/lessons/{lesson_id}/complete", response_model=EnrollmentOut, tags=["learning"])
async def complete_lesson(lesson_id: int, user: User = Depends(require_permission("course:enroll"))):
    async with SessionLocal() as session:
        lesson = await session.get(Lesson, lesson_id)
        if not lesson:
            raise HTTPException(status_code=404, detail="Урок не найден")
        section = await session.get(Section, lesson.section_id)
        enrollment = await session.scalar(select(Enrollment).where(Enrollment.user_id == user.id, Enrollment.course_id == section.course_id))
        if not enrollment:
            raise HTTPException(status_code=404, detail="Сначала запишитесь на курс")
        learning_test = await session.scalar(select(LearningTest).where(LearningTest.lesson_id == lesson_id))
        if learning_test:
            passed_attempt = await session.scalar(select(TestAttempt.id).where(TestAttempt.user_id == user.id, TestAttempt.test_id == learning_test.id, TestAttempt.passed.is_(True)).limit(1))
            if not passed_attempt:
                raise HTTPException(status_code=409, detail="Сначала успешно пройдите тест после этого урока")
        completion = await session.scalar(select(LessonCompletion).where(LessonCompletion.user_id == user.id, LessonCompletion.lesson_id == lesson_id))
        if not completion:
            session.add(LessonCompletion(user_id=user.id, lesson_id=lesson_id))
        total = await session.scalar(select(func.count(Lesson.id)).join(Section).where(Section.course_id == section.course_id)) or 0
        completed = await session.scalar(select(func.count(LessonCompletion.id)).join(Lesson, Lesson.id == LessonCompletion.lesson_id).join(Section, Section.id == Lesson.section_id).where(LessonCompletion.user_id == user.id, Section.course_id == section.course_id)) or 0
        enrollment.progress = min(100, int(completed * 100 / total)) if total else 0
        enrollment.completed = total > 0 and enrollment.progress == 100
        if enrollment.completed:
            await issue_certificate_if_complete(session, enrollment)
        await session.commit()
        return EnrollmentOut(course_id=enrollment.course_id, progress=enrollment.progress, completed=enrollment.completed)
