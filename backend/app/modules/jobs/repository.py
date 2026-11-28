"""Jobs and saved jobs data access repository."""

from typing import Literal
from uuid import UUID

from sqlalchemy import func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.modules.jobs.models import Job, SavedJob
from app.modules.jobs.schemas import JobCreateNormalized


class JobRepository:
    """Data access layer for normalized Job and SavedJob records."""

    def __init__(self, session: AsyncSession) -> None:
        self._session = session

    async def get_by_id(self, job_id: UUID) -> Job | None:
        stmt = select(Job).where(Job.id == job_id)
        result = await self._session.execute(stmt)
        return result.scalar_one_or_none()

    async def get_by_source_external_id(self, source: str, external_id: str) -> Job | None:
        stmt = select(Job).where(Job.source == source, Job.external_id == external_id)
        result = await self._session.execute(stmt)
        return result.scalar_one_or_none()

    async def upsert_normalized(
        self, dto: JobCreateNormalized
    ) -> tuple[Job, Literal["created", "updated", "skipped"]]:
        """Insert a new job, update if content_hash changed, or skip if unchanged."""
        existing = await self.get_by_source_external_id(dto.source, dto.external_id)
        if existing is None:
            job = Job(**dto.model_dump())
            self._session.add(job)
            await self._session.flush()
            return job, "created"

        if existing.content_hash == dto.content_hash and existing.is_active == dto.is_active:
            return existing, "skipped"

        for field, value in dto.model_dump().items():
            setattr(existing, field, value)
        await self._session.flush()
        return existing, "updated"

    async def list_jobs(
        self,
        *,
        q: str | None = None,
        remote_type: str | None = None,
        employment_type: str | None = None,
        experience_level: str | None = None,
        source: str | None = None,
        limit: int = 20,
        offset: int = 0,
    ) -> tuple[list[Job], int]:
        stmt = select(Job).where(Job.is_active.is_(True))
        count_stmt = select(func.count(Job.id)).where(Job.is_active.is_(True))

        if q:
            pattern = f"%{q.strip()}%"
            filter_cond = or_(
                Job.title.ilike(pattern),
                Job.company.ilike(pattern),
                Job.description_clean.ilike(pattern),
            )
            stmt = stmt.where(filter_cond)
            count_stmt = count_stmt.where(filter_cond)
        if remote_type:
            stmt = stmt.where(Job.remote_type == remote_type)
            count_stmt = count_stmt.where(Job.remote_type == remote_type)
        if employment_type:
            stmt = stmt.where(Job.employment_type == employment_type)
            count_stmt = count_stmt.where(Job.employment_type == employment_type)
        if experience_level:
            stmt = stmt.where(Job.experience_level == experience_level)
            count_stmt = count_stmt.where(Job.experience_level == experience_level)
        if source:
            stmt = stmt.where(Job.source == source)
            count_stmt = count_stmt.where(Job.source == source)

        total = int((await self._session.execute(count_stmt)).scalar_one())
        stmt = stmt.order_by(Job.posted_at.desc().nullslast(), Job.created_at.desc())
        stmt = stmt.limit(limit).offset(offset)
        items = list((await self._session.execute(stmt)).scalars().all())
        return items, total

    async def upsert_saved_job(
        self,
        *,
        user_id: UUID,
        job_id: UUID,
        status: str,
        notes: str | None,
    ) -> SavedJob:
        stmt = select(SavedJob).where(SavedJob.user_id == user_id, SavedJob.job_id == job_id)
        existing = (await self._session.execute(stmt)).scalar_one_or_none()
        if existing is None:
            saved = SavedJob(user_id=user_id, job_id=job_id, status=status, notes=notes)
            self._session.add(saved)
            await self._session.flush()
            return saved
        existing.status = status
        existing.notes = notes
        await self._session.flush()
        return existing

    async def list_saved_jobs(self, user_id: UUID) -> list[tuple[SavedJob, Job]]:
        stmt = (
            select(SavedJob, Job)
            .join(Job, SavedJob.job_id == Job.id)
            .where(SavedJob.user_id == user_id)
            .order_by(SavedJob.updated_at.desc())
        )
        rows = (await self._session.execute(stmt)).all()
        return [(row[0], row[1]) for row in rows]

    async def delete_saved_job(self, user_id: UUID, job_id: UUID) -> bool:
        stmt = select(SavedJob).where(SavedJob.user_id == user_id, SavedJob.job_id == job_id)
        existing = (await self._session.execute(stmt)).scalar_one_or_none()
        if existing is None:
            return False
        await self._session.delete(existing)
        await self._session.flush()
        return True
