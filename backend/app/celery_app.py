from celery import Celery
from celery.schedules import crontab
from .config import settings


celery_app = Celery(
    "lectory",
    broker=settings.redis_url,
    backend=settings.redis_url,
    include=["app.tasks"],
)
celery_app.conf.update(
    task_serializer="json",
    result_serializer="json",
    accept_content=["json"],
    timezone="Europe/Moscow",
    enable_utc=True,
    task_track_started=True,
    beat_schedule={
        "scan-course-deadlines-hourly": {
            "task": "app.tasks.scan_course_assignment_deadlines",
            "schedule": crontab(minute=0),
        },
    },
)
