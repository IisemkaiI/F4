"""Запускает задачи по расписанию в одном экземпляре."""
import logging
import os
from apscheduler.schedulers.blocking import BlockingScheduler
from apscheduler.triggers.interval import IntervalTrigger
from .celery_app import celery_app

logging.basicConfig(level=os.getenv("LOG_LEVEL", "INFO"))
logger = logging.getLogger("lectory.scheduler")


def dispatch_deadline_scan() -> None:
    result = celery_app.send_task("app.tasks.scan_course_assignment_deadlines")
    logger.info("Deadline scan queued: task_id=%s", result.id)


def main() -> None:
    scheduler = BlockingScheduler(timezone="Europe/Moscow")
    scheduler.add_job(dispatch_deadline_scan, IntervalTrigger(hours=1), id="course-deadline-scan", replace_existing=True, max_instances=1, coalesce=True, next_run_time=None)
    dispatch_deadline_scan()
    logger.info("APScheduler started; deadline scan runs hourly")
    scheduler.start()


if __name__ == "__main__":
    main()
