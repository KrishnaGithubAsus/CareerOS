"""Resume upload, parsing, and profile hydration API routes."""

from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, File, Query, UploadFile, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings, get_settings
from app.db.session import get_async_db
from app.infrastructure.storage import StorageService, get_storage_service
from app.modules.auth.dependencies import get_current_user
from app.modules.auth.models import User
from app.modules.candidates.schemas import CandidateProfileResponse
from app.modules.resumes.schemas import ResumeResponse
from app.modules.resumes.service import ResumeService

router = APIRouter(prefix="/resumes", tags=["resumes"])


@router.post("/upload", response_model=ResumeResponse, status_code=status.HTTP_202_ACCEPTED)
async def upload_resume(
    current_user: Annotated[User, Depends(get_current_user)],
    session: Annotated[AsyncSession, Depends(get_async_db)],
    storage: Annotated[StorageService, Depends(get_storage_service)],
    settings: Annotated[Settings, Depends(get_settings)],
    file: Annotated[UploadFile, File(...)],
    parse_sync: Annotated[
        bool,
        Query(description="Parse immediately instead of queuing."),
    ] = False,
) -> ResumeResponse:
    """Upload a PDF or DOCX resume to object storage and dispatch parsing."""
    resume = await ResumeService(session, storage, settings).upload_resume(
        current_user.id,
        file,
        parse_sync=parse_sync,
    )
    return ResumeResponse.model_validate(resume)


@router.get("", response_model=list[ResumeResponse])
async def list_resumes(
    current_user: Annotated[User, Depends(get_current_user)],
    session: Annotated[AsyncSession, Depends(get_async_db)],
    storage: Annotated[StorageService, Depends(get_storage_service)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> list[ResumeResponse]:
    """List all resumes uploaded by the authenticated user."""
    resumes = await ResumeService(session, storage, settings).list_resumes(current_user.id)
    return [ResumeResponse.model_validate(item) for item in resumes]


@router.get("/{resume_id}", response_model=ResumeResponse)
async def get_resume(
    resume_id: UUID,
    current_user: Annotated[User, Depends(get_current_user)],
    session: Annotated[AsyncSession, Depends(get_async_db)],
    storage: Annotated[StorageService, Depends(get_storage_service)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> ResumeResponse:
    """Get metadata and parsed output for a specific user-owned resume."""
    resume = await ResumeService(session, storage, settings).get_resume(current_user.id, resume_id)
    return ResumeResponse.model_validate(resume)


@router.post("/{resume_id}/parse", response_model=ResumeResponse)
async def parse_resume_now(
    resume_id: UUID,
    current_user: Annotated[User, Depends(get_current_user)],
    session: Annotated[AsyncSession, Depends(get_async_db)],
    storage: Annotated[StorageService, Depends(get_storage_service)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> ResumeResponse:
    """Trigger immediate synchronous parsing of an uploaded resume."""
    resume = await ResumeService(session, storage, settings).parse_resume_now(
        current_user.id, resume_id
    )
    return ResumeResponse.model_validate(resume)


@router.post("/{resume_id}/apply-to-profile", response_model=CandidateProfileResponse)
async def apply_resume_to_profile(
    resume_id: UUID,
    current_user: Annotated[User, Depends(get_current_user)],
    session: Annotated[AsyncSession, Depends(get_async_db)],
    storage: Annotated[StorageService, Depends(get_storage_service)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> CandidateProfileResponse:
    """Merge parsed resume fields into the authenticated user's candidate profile."""
    profile = await ResumeService(session, storage, settings).apply_to_profile(
        current_user.id, resume_id
    )
    return CandidateProfileResponse.model_validate(profile)
