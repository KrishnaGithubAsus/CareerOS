"""Jobs domain service."""

from uuid import UUID

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import NotFoundError
from app.modules.jobs.models import Job
from app.modules.jobs.repository import JobRepository
from app.modules.jobs.schemas import JobResponse, SavedJobResponse, SaveJobRequest


class JobService:
    """Business logic for querying jobs and managing user-saved jobs."""

    def __init__(self, session: AsyncSession) -> None:
        self._session = session
        self._repo = JobRepository(session)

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
        return await self._repo.list_jobs(
            q=q,
            remote_type=remote_type,
            employment_type=employment_type,
            experience_level=experience_level,
            source=source,
            limit=limit,
            offset=offset,
        )

    async def get_job(self, job_id: UUID) -> Job:
        job = await self._repo.get_by_id(job_id)
        if job is None:
            raise NotFoundError("Job posting was not found.")
        return job

    async def save_job(
        self,
        user_id: UUID,
        job_id: UUID,
        payload: SaveJobRequest,
    ) -> SavedJobResponse:
        job = await self.get_job(job_id)
        saved = await self._repo.upsert_saved_job(
            user_id=user_id,
            job_id=job.id,
            status=payload.status,
            notes=payload.notes,
        )
        await self._session.commit()
        await self._session.refresh(saved)
        return SavedJobResponse(
            id=saved.id,
            user_id=saved.user_id,
            job_id=saved.job_id,
            status=saved.status,
            notes=saved.notes,
            created_at=saved.created_at,
            updated_at=saved.updated_at,
            job=JobResponse.model_validate(job),
        )

    async def list_saved_jobs(self, user_id: UUID) -> list[SavedJobResponse]:
        pairs = await self._repo.list_saved_jobs(user_id)
        return [
            SavedJobResponse(
                id=saved.id,
                user_id=saved.user_id,
                job_id=saved.job_id,
                status=saved.status,
                notes=saved.notes,
                created_at=saved.created_at,
                updated_at=saved.updated_at,
                job=JobResponse.model_validate(job),
            )
            for saved, job in pairs
        ]

    async def unsave_job(self, user_id: UUID, job_id: UUID) -> None:
        deleted = await self._repo.delete_saved_job(user_id, job_id)
        if not deleted:
            raise NotFoundError("Saved job entry was not found.")
        await self._session.commit()
