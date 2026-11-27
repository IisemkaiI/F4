from datetime import datetime, timedelta, timezone
import csv
import hashlib
import secrets
from io import StringIO

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import StreamingResponse
from sqlalchemy import case, func, select

from .config import settings
from .database import SessionLocal
from .models import (
    Course,
    CourseAssignment,
    Enrollment,
    Organization,
    OrganizationDepartment,
    OrganizationInvitation,
    OrganizationMember,
    User,
)
from .schemas import (
    CourseAssignmentIn,
    OrganizationCreate,
    OrganizationDepartmentIn,
    OrganizationDepartmentMoveIn,
    OrganizationDepartmentOut,
    OrganizationDepartmentSummary,
    OrganizationInviteIn,
    OrganizationInviteOut,
    OrganizationMemberIn,
    OrganizationMemberOut,
    OrganizationOut,
    OrganizationRenameIn,
    OrganizationReportRow,
    OrganizationReportSummary,
)
from .security import require_permission

router = APIRouter()


async def organization_for_manager(session, organization_id: int, actor: User) -> Organization:
    organization = await session.get(Organization, organization_id)
    if organization is None:
        raise HTTPException(status_code=404, detail="Организация не найдена")
    if actor.role != "admin" and organization.created_by != actor.id:
        raise HTTPException(status_code=403, detail="Нет доступа к этой организации")
    return organization


@router.post("/api/v1/organizations", response_model=OrganizationOut, status_code=201, tags=["organizations"])
async def create_organization(payload: OrganizationCreate, user: User = Depends(require_permission("organization:manage"))):
    async with SessionLocal() as session:
        organization = Organization(name=payload.name.strip(), created_by=user.id)
        session.add(organization)
        await session.flush()
        department = OrganizationDepartment(organization_id=organization.id, name="Руководство")
        session.add(department)
        await session.flush()
        session.add(OrganizationMember(organization_id=organization.id, user_id=user.id, department="Руководство", department_id=department.id))
        await session.commit()
        return OrganizationOut(id=organization.id, name=organization.name, member_count=1)


@router.get("/api/v1/organizations", response_model=list[OrganizationOut], tags=["organizations"])
async def list_organizations(user: User = Depends(require_permission("organization:manage"))):
    async with SessionLocal() as session:
        statement = select(Organization, func.count(OrganizationMember.id)).outerjoin(OrganizationMember).group_by(Organization.id).order_by(Organization.name)
        if user.role != "admin":
            statement = statement.where(Organization.created_by == user.id)
        rows = (await session.execute(statement)).all()
        return [OrganizationOut(id=org.id, name=org.name, member_count=count) for org, count in rows]


@router.put("/api/v1/admin/organizations/{organization_id}", response_model=OrganizationOut, tags=["admin"])
async def rename_organization(organization_id: int, payload: OrganizationRenameIn, _: User = Depends(require_permission("admin:users"))):
    async with SessionLocal() as session:
        organization = await session.get(Organization, organization_id)
        if organization is None:
            raise HTTPException(status_code=404, detail="Организация не найдена")
        organization.name = payload.name.strip()
        count = await session.scalar(select(func.count(OrganizationMember.id)).where(OrganizationMember.organization_id == organization_id)) or 0
        await session.commit()
        return OrganizationOut(id=organization.id, name=organization.name, member_count=count)


@router.post("/api/v1/organizations/{organization_id}/members", response_model=OrganizationMemberOut, status_code=201, tags=["organizations"])
async def add_organization_member(organization_id: int, payload: OrganizationMemberIn, actor: User = Depends(require_permission("organization:manage"))):
    async with SessionLocal() as session:
        organization = await organization_for_manager(session, organization_id, actor)
        member = await session.scalar(select(User).where(User.email == str(payload.email).lower()))
        if member is None:
            raise HTTPException(status_code=404, detail="Сначала сотрудник должен создать аккаунт на платформе")
        department_id = payload.department_id
        if department_id is not None:
            dept = await session.scalar(select(OrganizationDepartment).where(OrganizationDepartment.id == department_id, OrganizationDepartment.organization_id == organization_id))
            if dept is None:
                raise HTTPException(status_code=404, detail="Подразделение не найдено в этой организации")
            department_name = dept.name
        else:
            department_name = payload.department.strip()
            department_id = None
            if department_name:
                dept = await session.scalar(select(OrganizationDepartment).where(OrganizationDepartment.organization_id == organization_id, OrganizationDepartment.name == department_name))
                if dept is None:
                    dept = OrganizationDepartment(organization_id=organization_id, name=department_name)
                    session.add(dept)
                    await session.flush()
                department_id = dept.id
        link = await session.scalar(select(OrganizationMember).where(OrganizationMember.organization_id == organization.id, OrganizationMember.user_id == member.id))
        if link is None:
            link = OrganizationMember(organization_id=organization.id, user_id=member.id, department=department_name, department_id=department_id)
            session.add(link)
        else:
            link.department = department_name
            link.department_id = department_id
        await session.commit()
        return OrganizationMemberOut(user_id=member.id, email=member.email, full_name=member.full_name, department=link.department, department_id=link.department_id)


@router.get("/api/v1/organizations/{organization_id}/members", response_model=list[OrganizationMemberOut], tags=["organizations"])
async def list_organization_members(organization_id: int, actor: User = Depends(require_permission("organization:manage"))):
    async with SessionLocal() as session:
        await organization_for_manager(session, organization_id, actor)
        rows = (await session.execute(select(OrganizationMember, User).join(User, User.id == OrganizationMember.user_id).where(OrganizationMember.organization_id == organization_id).order_by(User.full_name))).all()
        return [OrganizationMemberOut(user_id=user.id, email=user.email, full_name=user.full_name, department=link.department, department_id=link.department_id) for link, user in rows]


@router.get("/api/v1/organizations/{organization_id}/departments", response_model=list[OrganizationDepartmentOut], tags=["organizations"])
async def list_organization_departments(organization_id: int, actor: User = Depends(require_permission("organization:manage"))):
    async with SessionLocal() as session:
        await organization_for_manager(session, organization_id, actor)
        rows = (await session.execute(select(OrganizationDepartment, func.count(OrganizationMember.id)).outerjoin(OrganizationMember, OrganizationMember.department_id == OrganizationDepartment.id).where(OrganizationDepartment.organization_id == organization_id).group_by(OrganizationDepartment.id).order_by(OrganizationDepartment.name))).all()
        return [OrganizationDepartmentOut(id=department.id, organization_id=department.organization_id, name=department.name, member_count=count) for department, count in rows]


@router.post("/api/v1/organizations/{organization_id}/departments", response_model=OrganizationDepartmentOut, status_code=201, tags=["organizations"])
async def create_organization_department(organization_id: int, payload: OrganizationDepartmentIn, actor: User = Depends(require_permission("organization:manage"))):
    async with SessionLocal() as session:
        await organization_for_manager(session, organization_id, actor)
        name = payload.name.strip()
        department = await session.scalar(select(OrganizationDepartment).where(OrganizationDepartment.organization_id == organization_id, func.lower(OrganizationDepartment.name) == name.lower()))
        if department:
            raise HTTPException(status_code=409, detail="Такое подразделение уже есть")
        department = OrganizationDepartment(organization_id=organization_id, name=name)
        session.add(department)
        await session.commit()
        await session.refresh(department)
        return OrganizationDepartmentOut(id=department.id, organization_id=organization_id, name=department.name, member_count=0)


@router.put("/api/v1/organizations/{organization_id}/members/{user_id}/department", response_model=OrganizationMemberOut, tags=["organizations"])
async def move_organization_member(organization_id: int, user_id: int, payload: OrganizationDepartmentMoveIn, actor: User = Depends(require_permission("organization:manage"))):
    async with SessionLocal() as session:
        await organization_for_manager(session, organization_id, actor)
        link = await session.scalar(select(OrganizationMember).where(OrganizationMember.organization_id == organization_id, OrganizationMember.user_id == user_id))
        if link is None:
            raise HTTPException(status_code=404, detail="Сотрудник не найден в организации")
        department = await session.get(OrganizationDepartment, payload.department_id) if payload.department_id else None
        if payload.department_id and (department is None or department.organization_id != organization_id):
            raise HTTPException(status_code=404, detail="Подразделение не найдено в этой организации")
        link.department_id = department.id if department else None
        link.department = department.name if department else ""
        await session.commit()
        member = await session.get(User, user_id)
        return OrganizationMemberOut(user_id=member.id, email=member.email, full_name=member.full_name, department=link.department, department_id=link.department_id)


@router.post("/api/v1/organizations/{organization_id}/invitations", response_model=OrganizationInviteOut, status_code=201, tags=["organizations"])
async def invite_organization_member(organization_id: int, payload: OrganizationInviteIn, actor: User = Depends(require_permission("organization:manage"))):
    email = str(payload.email).strip().lower()
    async with SessionLocal() as session:
        organization = await organization_for_manager(session, organization_id, actor)
        existing_user = await session.scalar(select(User).where(User.email == email))
        if existing_user:
            raise HTTPException(status_code=409, detail="Аккаунт уже зарегистрирован. Добавьте сотрудника по email без приглашения.")
        department_name = payload.department.strip()
        if department_name:
            department_record = await session.scalar(select(OrganizationDepartment).where(OrganizationDepartment.organization_id == organization.id, func.lower(OrganizationDepartment.name) == department_name.lower()))
            if department_record is None:
                session.add(OrganizationDepartment(organization_id=organization.id, name=department_name))
        raw_token = secrets.token_urlsafe(32)
        expires_at = datetime.now(timezone.utc) + timedelta(days=7)
        invitation = OrganizationInvitation(
            organization_id=organization.id,
            invited_email=email,
            department=department_name,
            token_hash=hashlib.sha256(raw_token.encode()).hexdigest(),
            created_by=actor.id,
            expires_at=expires_at,
        )
        session.add(invitation)
        await session.commit()
        invite_url = f"{settings.public_app_url.rstrip('/')}?invite={raw_token}"
        return OrganizationInviteOut(invited_email=email, department=invitation.department, invite_url=invite_url, expires_at=expires_at.isoformat())


@router.post("/api/v1/organizations/{organization_id}/assignments", response_model=list[OrganizationReportRow], status_code=201, tags=["organizations"])
async def assign_organization_course(organization_id: int, payload: CourseAssignmentIn, actor: User = Depends(require_permission("organization:manage"))):
    async with SessionLocal() as session:
        await organization_for_manager(session, organization_id, actor)
        course = await session.get(Course, payload.course_id)
        if course is None or not course.published or course.status != "published":
            raise HTTPException(status_code=404, detail="Опубликованный курс не найден")
        member_ids = set(payload.user_ids)
        links = (await session.scalars(select(OrganizationMember).where(OrganizationMember.organization_id == organization_id, OrganizationMember.user_id.in_(member_ids)))).all()
        if len(links) != len(member_ids):
            raise HTTPException(status_code=422, detail="Все сотрудники должны состоять в этой организации")
        due_at = payload.due_at
        if due_at and due_at.tzinfo is None:
            due_at = due_at.replace(tzinfo=timezone.utc)
        for member_id in member_ids:
            enrollment = await session.scalar(select(Enrollment).where(Enrollment.user_id == member_id, Enrollment.course_id == course.id))
            if enrollment is None:
                session.add(Enrollment(user_id=member_id, course_id=course.id))
            assignment = await session.scalar(select(CourseAssignment).where(CourseAssignment.organization_id == organization_id, CourseAssignment.user_id == member_id, CourseAssignment.course_id == course.id))
            if assignment is None:
                session.add(CourseAssignment(organization_id=organization_id, user_id=member_id, course_id=course.id, assigned_by=actor.id, due_at=due_at))
            else:
                assignment.due_at = due_at
        await session.commit()
    return await organization_report(organization_id, actor)


def _report_query(organization_id: int, department: str | None = None, course_id: int | None = None, status: str | None = None, q: str | None = None):
    allowed_statuses = {None, "all", "completed", "in_progress", "overdue", "no_due"}
    if status not in allowed_statuses:
        raise HTTPException(status_code=422, detail="Статус должен быть all, completed, in_progress, overdue или no_due")
    statement = select(CourseAssignment, User, Course, OrganizationMember.department, Enrollment.progress, Enrollment.completed).join(User, User.id == CourseAssignment.user_id).join(Course, Course.id == CourseAssignment.course_id).join(OrganizationMember, (OrganizationMember.organization_id == CourseAssignment.organization_id) & (OrganizationMember.user_id == CourseAssignment.user_id)).outerjoin(Enrollment, (Enrollment.user_id == CourseAssignment.user_id) & (Enrollment.course_id == CourseAssignment.course_id)).where(CourseAssignment.organization_id == organization_id)
    if department == "__none__":
        statement = statement.where(OrganizationMember.department == "")
    elif department:
        statement = statement.where(OrganizationMember.department == department)
    if course_id:
        statement = statement.where(CourseAssignment.course_id == course_id)
    now = datetime.now(timezone.utc)
    if status == "completed":
        statement = statement.where(Enrollment.completed.is_(True))
    elif status == "in_progress":
        statement = statement.where(Enrollment.completed.is_not(True))
    elif status == "no_due":
        statement = statement.where(CourseAssignment.due_at.is_(None))
    elif status == "overdue":
        statement = statement.where(Enrollment.completed.is_not(True), CourseAssignment.due_at.is_not(None), CourseAssignment.due_at < now)
    if q and q.strip():
        term = f"%{q.strip()}%"
        statement = statement.where(User.full_name.ilike(term) | User.email.ilike(term) | Course.title.ilike(term))
    return statement


async def _report_rows(session, organization_id: int, department: str | None = None, course_id: int | None = None, status: str | None = None, q: str | None = None, offset: int | None = None, limit: int | None = None) -> list[OrganizationReportRow]:
    statement = _report_query(organization_id, department, course_id, status, q)
    statement = statement.order_by(CourseAssignment.assigned_at.desc(), CourseAssignment.id.desc())
    if offset is not None:
        statement = statement.offset(offset)
    if limit is not None:
        statement = statement.limit(limit)
    rows = (await session.execute(statement)).all()
    output = []
    now = datetime.now(timezone.utc)
    for assignment, user, course, member_department, progress, completed in rows:
        due_at = assignment.due_at.replace(tzinfo=timezone.utc) if assignment.due_at and assignment.due_at.tzinfo is None else assignment.due_at
        is_completed = bool(completed)
        output.append(OrganizationReportRow(assignment_id=assignment.id, user_id=user.id, full_name=user.full_name, email=user.email, department=member_department, course_id=course.id, course_title=course.title, progress=progress or 0, completed=is_completed, assigned_at=assignment.assigned_at.isoformat(), due_at=assignment.due_at.isoformat() if assignment.due_at else None, overdue=bool(due_at and not is_completed and due_at < now)))
    return output


@router.get("/api/v1/organizations/{organization_id}/report", response_model=list[OrganizationReportRow], tags=["organizations"])
async def organization_report(organization_id: int, actor: User = Depends(require_permission("organization:manage")), department: str | None = None, course_id: int | None = None, status: str | None = None, q: str | None = None, offset: int = 0, limit: int = 50):
    if offset < 0 or limit < 1 or limit > 500:
        raise HTTPException(status_code=422, detail="offset должен быть неотрицательным, limit — от 1 до 500")
    async with SessionLocal() as session:
        await organization_for_manager(session, organization_id, actor)
        return await _report_rows(session, organization_id, department, course_id, status, q, offset, limit)


@router.get("/api/v1/organizations/{organization_id}/report/summary", response_model=OrganizationReportSummary, tags=["organizations"])
async def organization_report_summary(organization_id: int, actor: User = Depends(require_permission("organization:manage")), department: str | None = None, course_id: int | None = None, status: str | None = None, q: str | None = None):
    async with SessionLocal() as session:
        await organization_for_manager(session, organization_id, actor)
        base = _report_query(organization_id, department, course_id, status, q).subquery()
        complete = func.coalesce(base.c.completed, False)
        overdue = complete.is_not(True) & base.c.due_at.is_not(None) & (base.c.due_at < datetime.now(timezone.utc))
        aggregate = (await session.execute(select(
            func.count(func.distinct(base.c.user_id)),
            func.count(base.c.id),
            func.coalesce(func.sum(case((complete, 1), else_=0)), 0),
            func.coalesce(func.sum(case((overdue, 1), else_=0)), 0),
        ))).one()
        department_name = func.coalesce(func.nullif(func.trim(base.c.department), ""), "Без подразделения")
        department_rows = (await session.execute(select(
            department_name,
            func.count(func.distinct(base.c.user_id)),
            func.count(base.c.id),
            func.coalesce(func.sum(case((complete, 1), else_=0)), 0),
            func.coalesce(func.sum(case((overdue, 1), else_=0)), 0),
            func.coalesce(func.avg(case((complete, 100), else_=func.coalesce(base.c.progress, 0))), 0),
        ).group_by(department_name).order_by(department_name))).all()
    employees, assignments, completed_count, overdue_count = aggregate
    departments = [OrganizationDepartmentSummary(department=name, employees=people, assignments=count, completed=done, overdue=late, average_progress=round(average)) for name, people, count, done, late, average in department_rows]
    return OrganizationReportSummary(employees=employees, assignments=assignments, completed=completed_count, in_progress=assignments - completed_count, overdue=overdue_count, completion_rate=round(completed_count * 100 / assignments) if assignments else 0, departments=departments)


@router.get("/api/v1/organizations/{organization_id}/report.csv", tags=["organizations"])
async def export_organization_report(organization_id: int, actor: User = Depends(require_permission("organization:manage")), department: str | None = None, course_id: int | None = None, status: str | None = None, q: str | None = None):
    async with SessionLocal() as session:
        await organization_for_manager(session, organization_id, actor)

    async def csv_rows():
        output = StringIO(newline="")
        writer = csv.writer(output)
        writer.writerow(["Сотрудник", "Email", "Подразделение", "Курс", "Прогресс, %", "Статус", "Назначен", "Срок завершения"])
        yield ("\ufeff" + output.getvalue()).encode("utf-8")

        statement = _report_query(organization_id, department, course_id, status, q)
        statement = statement.order_by(CourseAssignment.assigned_at.desc(), CourseAssignment.id.desc()).execution_options(yield_per=250)
        async with SessionLocal() as session:
            result = await session.stream(statement)
            async for assignment, user, course, member_department, progress, completed in result:
                is_completed = bool(completed)
                due_at = assignment.due_at
                if due_at and due_at.tzinfo is None:
                    due_at = due_at.replace(tzinfo=timezone.utc)
                overdue = bool(due_at and not is_completed and due_at < datetime.now(timezone.utc))
                state = "Завершён" if is_completed else "Просрочен" if overdue else "В процессе"
                writer.writerow([user.full_name, user.email, member_department, course.title, 100 if is_completed else progress or 0, state, assignment.assigned_at.isoformat(), assignment.due_at.isoformat() if assignment.due_at else ""])
                yield output.getvalue().encode("utf-8")
                output.seek(0)
                output.truncate(0)

    return StreamingResponse(csv_rows(), media_type="text/csv; charset=utf-8", headers={"Content-Disposition": f'attachment; filename="organization-{organization_id}-learning-report.csv"'})


