"""Candidate profile API routes."""

from typing import Annotated

from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.session import get_async_db
from app.modules.auth.dependencies import get_current_user
from app.modules.auth.models import User
from app.modules.candidates.schemas import CandidateProfileResponse, CandidateProfileUpdate
from app.modules.candidates.service import CandidateService

router = APIRouter(prefix="/candidates", tags=["candidates"])


@router.get("/me", response_model=CandidateProfileResponse)
async def get_my_profile(
    current_user: Annotated[User, Depends(get_current_user)],
    session: Annotated[AsyncSession, Depends(get_async_db)],
) -> CandidateProfileResponse:
    """Retrieve the authenticated user's structured candidate profile."""
    profile = await CandidateService(session).get_or_create_profile(current_user.id)
    return CandidateProfileResponse.model_validate(profile)


@router.put("/me", response_model=CandidateProfileResponse)
async def update_my_profile(
    payload: CandidateProfileUpdate,
    current_user: Annotated[User, Depends(get_current_user)],
    session: Annotated[AsyncSession, Depends(get_async_db)],
) -> CandidateProfileResponse:
    """Update the authenticated user's structured candidate profile."""
    profile = await CandidateService(session).update_profile(current_user.id, payload)
    return CandidateProfileResponse.model_validate(profile)
