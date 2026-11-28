"""Celery background tasks for asynchronous resume parsing."""

from uuid import UUID

from sqlalchemy import select

from app.core.config import get_settings
from app.core.logging import get_logger
from app.db.session import SyncSessionLocal
from app.infrastructure.celery_app import celery_app
from app.infrastructure.storage import get_storage_service
from app.modules.resumes.models import Resume
from app.modules.resumes.parser import extract_text_from_bytes, parse_resume_text

logger = get_logger(__name__)


def process_resume_sync(resume_id: str) -> str:
    """Download resume bytes from storage, extract text, and parse into structured JSON."""
    settings = get_settings()
    storage = get_storage_service()

    with SyncSessionLocal() as session:
        resume = session.execute(
            select(Resume).where(Resume.id == UUID(resume_id))
        ).scalar_one_or_none()
        if resume is None:
            logger.warning("resume_not_found_for_task", resume_id=resume_id)
            return "not_found"

        resume.parse_status = "processing"
        resume.parse_error = None
        session.commit()

        try:
            raw_bytes = storage.download_bytes(resume.storage_key)
            raw_text = extract_text_from_bytes(resume.filename, resume.content_type, raw_bytes)
            parsed = parse_resume_text(raw_text, settings)
            resume.raw_text = raw_text
            resume.parsed_json = parsed.model_dump()
            resume.parse_status = "completed"
            session.commit()
            return "completed"
        except Exception as exc:
            resume.parse_status = "failed"
            resume.parse_error = str(exc)
            session.commit()
            logger.exception("resume_parse_failed", resume_id=resume_id, error=str(exc))
            raise


@celery_app.task(  # type: ignore[untyped-decorator]
    name="app.workers.tasks.parse_resume_task",
    autoretry_for=(Exception,),
    retry_backoff=True,
    max_retries=2,
)
def parse_resume_task(resume_id: str) -> str:
    """Celery task wrapper for asynchronous resume parsing."""
    return process_resume_sync(resume_id)
