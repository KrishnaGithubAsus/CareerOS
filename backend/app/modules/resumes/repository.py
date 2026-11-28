"""Resume persistence repository with strict user isolation."""

from typing import Any
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.modules.resumes.models import Resume


class ResumeRepository:
    """Data access layer for Resume entities."""

    def __init__(self, session: AsyncSession) -> None:
        self._session = session

    async def create(
        self,
        *,
        user_id: UUID,
        candidate_id: UUID,
        filename: str,
        content_type: str,
        storage_key: str,
        file_size_bytes: int,
        sha256_hash: str,
        is_primary: bool = True,
    ) -> Resume:
        resume = Resume(
            user_id=user_id,
            candidate_id=candidate_id,
            filename=filename,
            content_type=content_type,
            storage_key=storage_key,
            file_size_bytes=file_size_bytes,
            sha256_hash=sha256_hash,
            parse_status="pending",
            is_primary=is_primary,
        )
        self._session.add(resume)
        await self._session.flush()
        return resume

    async def get_by_id_for_user(self, resume_id: UUID, user_id: UUID) -> Resume | None:
        stmt = select(Resume).where(Resume.id == resume_id, Resume.user_id == user_id)
        result = await self._session.execute(stmt)
        return result.scalar_one_or_none()

    async def list_for_user(self, user_id: UUID) -> list[Resume]:
        stmt = (
            select(Resume)
            .where(Resume.user_id == user_id)
            .order_by(Resume.created_at.desc())
        )
        result = await self._session.execute(stmt)
        return list(result.scalars().all())

    async def update_parse_result(
        self,
        resume: Resume,
        *,
        parse_status: str,
        raw_text: str | None = None,
        parsed_json: dict[str, Any] | None = None,
        parse_error: str | None = None,
    ) -> Resume:
        resume.parse_status = parse_status
        resume.raw_text = raw_text
        resume.parsed_json = parsed_json
        resume.parse_error = parse_error
        await self._session.flush()
        return resume
