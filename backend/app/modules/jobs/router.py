"""Jobs and saved jobs API routes."""

from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.session import get_async_db
from app.modules.auth.dependencies import get_current_user
from app.modules.auth.models import User
from app.modules.jobs.schemas import (
    JobListResponse,
    JobResponse,
    SavedJobResponse,
    SaveJobRequest,
)
from app.modules.jobs.service import JobService

router = APIRouter(prefix="/jobs", tags=["jobs"])


@router.get("", response_model=JobListResponse)
async def list_jobs(
    session: Annotated[AsyncSession, Depends(get_async_db)],
    q: str | None = Query(default=None, max_length=200),
    remote_type: str | None = Query(default=None),
    employment_type: str | None = Query(default=None),
    experience_level: str | None = Query(default=None),
    source: str | None = Query(default=None),
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
) -> JobListResponse:
    """List and filter normalized active job postings."""
    items, total = await JobService(session).list_jobs(
        q=q,
        remote_type=remote_type,
        employment_type=employment_type,
        experience_level=experience_level,
        source=source,
        limit=limit,
        offset=offset,
    )
    return JobListResponse(
        items=[JobResponse.model_validate(item) for item in items],
        total=total,
        limit=limit,
        offset=offset,
    )


@router.get("/saved", response_model=list[SavedJobResponse])
async def list_saved_jobs(
    current_user: Annotated[User, Depends(get_current_user)],
    session: Annotated[AsyncSession, Depends(get_async_db)],
) -> list[SavedJobResponse]:
    """List jobs saved by the authenticated user."""
    return await JobService(session).list_saved_jobs(current_user.id)


@router.get("/{job_id}", response_model=JobResponse)
async def get_job(
    job_id: UUID,
    session: Annotated[AsyncSession, Depends(get_async_db)],
) -> JobResponse:
    """Retrieve details for a specific job posting."""
    job = await JobService(session).get_job(job_id)
    return JobResponse.model_validate(job)


@router.post("/{job_id}/save", response_model=SavedJobResponse)
async def save_job(
    job_id: UUID,
    payload: SaveJobRequest,
    current_user: Annotated[User, Depends(get_current_user)],
    session: Annotated[AsyncSession, Depends(get_async_db)],
) -> SavedJobResponse:
    """Bookmark a job posting or update its tracking status for the current user."""
    return await JobService(session).save_job(current_user.id, job_id, payload)


@router.delete("/{job_id}/save", status_code=status.HTTP_204_NO_CONTENT)
async def unsave_job(
    job_id: UUID,
    current_user: Annotated[User, Depends(get_current_user)],
    session: Annotated[AsyncSession, Depends(get_async_db)],
) -> None:
    """Remove a saved job bookmark for the current user."""
    await JobService(session).unsave_job(current_user.id, job_id)
