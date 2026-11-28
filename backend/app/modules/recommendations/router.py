"""Recommendations API routes."""

from typing import Annotated

from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings, get_settings
from app.db.session import get_async_db
from app.modules.auth.dependencies import get_current_user
from app.modules.auth.models import User
from app.modules.recommendations.schemas import (
    RecommendationLogResponse,
    RecommendationRequest,
    RecommendationResponse,
)
from app.modules.recommendations.service import RecommendationService

router = APIRouter(prefix="/recommendations", tags=["recommendations"])


@router.post("/generate", response_model=RecommendationResponse)
async def generate_recommendations(
    payload: RecommendationRequest,
    current_user: Annotated[User, Depends(get_current_user)],
    session: Annotated[AsyncSession, Depends(get_async_db)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> RecommendationResponse:
    """Compute deterministic ranked job recommendations with constraint checks and explanations."""
    return await RecommendationService(session, settings).recommend(current_user.id, payload)


@router.get("/history", response_model=list[RecommendationLogResponse])
async def get_recommendation_history(
    current_user: Annotated[User, Depends(get_current_user)],
    session: Annotated[AsyncSession, Depends(get_async_db)],
    settings: Annotated[Settings, Depends(get_settings)],
    limit: int = Query(default=30, ge=1, le=100),
) -> list[RecommendationLogResponse]:
    """List persisted recommendation logs for the authenticated user."""
    logs = await RecommendationService(session, settings).list_history(current_user.id, limit=limit)
    return [RecommendationLogResponse.model_validate(item) for item in logs]
