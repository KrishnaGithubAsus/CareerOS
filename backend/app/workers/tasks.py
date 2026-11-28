"""Central Celery task registration module."""

from app.infrastructure.celery_app import celery_app, ping
from app.modules.resumes.tasks import parse_resume_task

__all__ = ["celery_app", "parse_resume_task", "ping"]
