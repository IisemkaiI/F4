"""Background jobs for periodic learning reminders."""
import asyncio
from datetime import datetime, timedelta, timezone

from celery import shared_task
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine
from sqlalchemy.pool import NullPool

from .config import settings
from .models import BackgroundTaskLog, Course, CourseAssignment, Enrollment, Notification


async def _scan_assignment_deadlines() -> int:
    engine = create_async_engine(settings.database_url, poolclass=NullPool, pool_pre_ping=True)
    sessions = async_sessionmaker(engine, expire_on_commit=False)
    now = datetime.now(timezone.utc)
    soon = now + timedelta(hours=24)
    created_count = 0
    try:
        async with sessions() as session:
            rows = (await session.execute(
                select(CourseAssignment, Course.title, Enrollment.completed)
                .join(Course, Course.id == CourseAssignment.course_id)
                .outerjoin(Enrollment, (Enrollment.user_id == CourseAssignment.user_id) & (Enrollment.course_id == CourseAssignment.course_id))
                .where(CourseAssignment.due_at.is_not(None), CourseAssignment.due_at <= soon, Enrollment.completed.is_not(True))
            )).all()
            for assignment, course_title, completed in rows:
                due_at = assignment.due_at
                if due_at.tzinfo is None:
                    due_at = due_at.replace(tzinfo=timezone.utc)
                kind = "overdue" if due_at <= now else "due_soon"
                exists = await session.scalar(select(Notification.id).where(Notification.assignment_id == assignment.id, Notification.kind == kind).limit(1))
                if exists:
                    continue
                if kind == "overdue":
                    title = "Срок обучения пропущен"
                    message = f"Не завершён курс «{course_title}». Срок был {due_at.astimezone(timezone.utc).strftime('%d.%m.%Y %H:%M UTC')}."
                else:
                    title = "Скоро истекает срок обучения"
                    message = f"Завершите курс «{course_title}» до {due_at.astimezone(timezone.utc).strftime('%d.%m.%Y %H:%M UTC')}."
                try:
                    async with session.begin_nested():
                        session.add(Notification(user_id=assignment.user_id, assignment_id=assignment.id, kind=kind, title=title, message=message))
                        await session.flush()
                    created_count += 1
                except IntegrityError:
                    # Уникальный индекс не даёт создать повторное уведомление.
                    continue
            await session.commit()
        return created_count
    finally:
        await engine.dispose()


@shared_task(name="app.tasks.scan_course_assignment_deadlines", bind=True, max_retries=3, default_retry_delay=60)
def scan_course_assignment_deadlines(self) -> int:
    """Create one in-app reminder as a deadline enters its final 24 hours, and one when overdue."""
    try:
        created = asyncio.run(_scan_assignment_deadlines())
        asyncio.run(_record_task_log(self.request.id, "success", f"Создано уведомлений: {created}"))
        return created
    except Exception as exc:
        try:
            asyncio.run(_record_task_log(self.request.id, "error", f"{type(exc).__name__}: {str(exc)[:1500]}"))
        except Exception:
            pass
        raise self.retry(exc=exc)


async def _record_task_log(task_id: str | None, status: str, message: str) -> None:
    engine = create_async_engine(settings.database_url, poolclass=NullPool, pool_pre_ping=True)
    sessions = async_sessionmaker(engine, expire_on_commit=False)
    try:
        async with sessions() as session:
            session.add(BackgroundTaskLog(task_id=task_id, task_name="scan_course_assignment_deadlines", status=status, message=message))
            await session.commit()
    finally:
        await engine.dispose()
