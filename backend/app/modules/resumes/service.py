"""Resume management and parsing service."""

import asyncio
import hashlib
from uuid import UUID, uuid4

from fastapi import UploadFile
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings
from app.core.exceptions import DomainValidationError, ExternalServiceError, NotFoundError
from app.core.logging import get_logger
from app.infrastructure.storage import StorageService
from app.modules.candidates.models import CandidateProfile
from app.modules.candidates.service import CandidateService
from app.modules.resumes.models import Resume
from app.modules.resumes.parser import extract_text_from_bytes, parse_resume_text
from app.modules.resumes.repository import ResumeRepository
from app.modules.resumes.tasks import parse_resume_task

logger = get_logger(__name__)

MAX_RESUME_SIZE_BYTES = 10 * 1024 * 1024
ALLOWED_EXTENSIONS = (".pdf", ".docx")
ALLOWED_CONTENT_TYPES = {
    "application/pdf",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
}


class ResumeService:
    """Handles resume uploads, parsing orchestration, and profile hydration."""

    def __init__(
        self,
        session: AsyncSession,
        storage: StorageService,
        settings: Settings,
    ) -> None:
        self._session = session
        self._storage = storage
        self._settings = settings
        self._repo = ResumeRepository(session)
        self._candidates = CandidateService(session)

    async def upload_resume(
        self,
        user_id: UUID,
        file: UploadFile,
        *,
        parse_sync: bool = False,
    ) -> Resume:
        filename = (file.filename or "resume.pdf").strip()
        content_type = file.content_type or "application/octet-stream"
        if (
            not filename.lower().endswith(ALLOWED_EXTENSIONS)
            and content_type not in ALLOWED_CONTENT_TYPES
        ):
            raise DomainValidationError("Only PDF and DOCX resume files are supported.")

        data = await file.read()
        if not data:
            raise DomainValidationError("Uploaded file is empty.")
        if len(data) > MAX_RESUME_SIZE_BYTES:
            raise DomainValidationError("Resume exceeds maximum allowed size of 10 MB.")

        sha256 = hashlib.sha256(data).hexdigest()
        storage_key = f"resumes/{user_id}/{uuid4().hex}_{filename}"

        try:
            await asyncio.to_thread(self._storage.upload_bytes, storage_key, data, content_type)
        except Exception as exc:
            raise ExternalServiceError(
                "Failed to store resume in object storage.",
                details=str(exc),
            ) from exc

        profile = await self._candidates.get_or_create_profile(user_id)
        resume = await self._repo.create(
            user_id=user_id,
            candidate_id=profile.id,
            filename=filename,
            content_type=content_type,
            storage_key=storage_key,
            file_size_bytes=len(data),
            sha256_hash=sha256,
        )
        await self._session.commit()
        await self._session.refresh(resume)

        if parse_sync:
            return await self._parse_in_process(resume, data)

        try:
            parse_resume_task.delay(str(resume.id))
        except Exception as exc:
            logger.warning("celery_dispatch_failed", resume_id=str(resume.id), error=str(exc))

        return resume

    async def parse_resume_now(self, user_id: UUID, resume_id: UUID) -> Resume:
        resume = await self.get_resume(user_id, resume_id)
        try:
            data = await asyncio.to_thread(self._storage.download_bytes, resume.storage_key)
        except Exception as exc:
            raise ExternalServiceError(
                "Failed to download resume from object storage.",
                details=str(exc),
            ) from exc
        return await self._parse_in_process(resume, data)

    async def _parse_in_process(self, resume: Resume, data: bytes) -> Resume:
        try:
            raw_text = extract_text_from_bytes(resume.filename, resume.content_type, data)
            parsed = await asyncio.to_thread(parse_resume_text, raw_text, self._settings)
            await self._repo.update_parse_result(
                resume,
                parse_status="completed",
                raw_text=raw_text,
                parsed_json=parsed.model_dump(),
                parse_error=None,
            )
        except Exception as exc:
            await self._repo.update_parse_result(
                resume,
                parse_status="failed",
                parse_error=str(exc),
            )
        await self._session.commit()
        await self._session.refresh(resume)
        return resume

    async def list_resumes(self, user_id: UUID) -> list[Resume]:
        return await self._repo.list_for_user(user_id)

    async def get_resume(self, user_id: UUID, resume_id: UUID) -> Resume:
        resume = await self._repo.get_by_id_for_user(resume_id, user_id)
        if resume is None:
            raise NotFoundError("Resume was not found.")
        return resume

    async def apply_to_profile(self, user_id: UUID, resume_id: UUID) -> CandidateProfile:
        resume = await self.get_resume(user_id, resume_id)
        if resume.parse_status != "completed" or not resume.parsed_json:
            raise DomainValidationError("Resume must be parsed before applying to profile.")
        return await self._candidates.apply_parsed_resume(user_id, resume.parsed_json)
