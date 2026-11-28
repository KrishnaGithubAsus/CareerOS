"""Resume tailoring API routes."""

from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings, get_settings
from app.db.session import get_async_db
from app.modules.auth.dependencies import get_current_user
from app.modules.auth.models import User
from app.modules.tailoring.schemas import (
    TailoredExportResponse,
    TailoredResumeResponse,
    TailoringAnalyzeRequest,
    TailoringDecisionRequest,
)
from app.modules.tailoring.service import TailoringService

router = APIRouter(prefix="/tailoring", tags=["tailoring"])


@router.post(
    "/analyze",
    response_model=TailoredResumeResponse,
    status_code=status.HTTP_201_CREATED,
)
async def analyze_and_draft_tailoring(
    payload: TailoringAnalyzeRequest,
    current_user: Annotated[User, Depends(get_current_user)],
    session: Annotated[AsyncSession, Depends(get_async_db)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> TailoredResumeResponse:
    """Analyze resume-vs-JD skill gaps and generate a grounded tailoring draft."""
    draft = await TailoringService(session, settings).analyze_and_draft(
        user_id=current_user.id,
        job_id=payload.job_id,
        resume_id=payload.resume_id,
    )
    return TailoredResumeResponse.model_validate(draft)


@router.get("", response_model=list[TailoredResumeResponse])
async def list_tailoring_drafts(
    current_user: Annotated[User, Depends(get_current_user)],
    session: Annotated[AsyncSession, Depends(get_async_db)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> list[TailoredResumeResponse]:
    """List resume tailoring drafts owned by the authenticated user."""
    drafts = await TailoringService(session, settings).list_drafts(current_user.id)
    return [TailoredResumeResponse.model_validate(d) for d in drafts]


@router.get("/{draft_id}", response_model=TailoredResumeResponse)
async def get_tailoring_draft(
    draft_id: UUID,
    current_user: Annotated[User, Depends(get_current_user)],
    session: Annotated[AsyncSession, Depends(get_async_db)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> TailoredResumeResponse:
    """Retrieve a specific tailoring draft with original vs. modified diffs."""
    draft = await TailoringService(session, settings).get_draft(current_user.id, draft_id)
    return TailoredResumeResponse.model_validate(draft)


@router.post("/{draft_id}/decision", response_model=TailoredResumeResponse)
async def decide_tailoring_draft(
    draft_id: UUID,
    payload: TailoringDecisionRequest,
    current_user: Annotated[User, Depends(get_current_user)],
    session: Annotated[AsyncSession, Depends(get_async_db)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> TailoredResumeResponse:
    """Explicitly approve or reject a tailored resume draft."""
    draft = await TailoringService(session, settings).decide(current_user.id, draft_id, payload)
    return TailoredResumeResponse.model_validate(draft)


@router.get("/{draft_id}/export", response_model=TailoredExportResponse)
async def export_approved_resume(
    draft_id: UUID,
    current_user: Annotated[User, Depends(get_current_user)],
    session: Annotated[AsyncSession, Depends(get_async_db)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> TailoredExportResponse:
    """Export finalized markdown only after explicit user approval."""
    draft = await TailoringService(session, settings).export_approved(current_user.id, draft_id)
    return TailoredExportResponse.model_validate(draft)
