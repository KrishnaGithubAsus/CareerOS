"""Memory and candidate preference API routes."""

from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.session import get_async_db
from app.modules.auth.dependencies import get_current_user
from app.modules.auth.models import User
from app.modules.memory.schemas import (
    PreferenceConfirmRequest,
    PreferenceHistoryResponse,
    PreferenceResponse,
    PreferenceUpsertRequest,
)
from app.modules.memory.service import MemoryService

router = APIRouter(prefix="/memory", tags=["memory"])


@router.get("/preferences", response_model=list[PreferenceResponse])
async def list_preferences(
    current_user: Annotated[User, Depends(get_current_user)],
    session: Annotated[AsyncSession, Depends(get_async_db)],
    pref_status: Annotated[str | None, Query(alias="status")] = None,
) -> list[PreferenceResponse]:
    """List structured candidate preferences and constraints for the current user."""
    prefs = await MemoryService(session).list_preferences(current_user.id, status=pref_status)
    return [PreferenceResponse.model_validate(p) for p in prefs]


@router.post("/preferences", response_model=PreferenceResponse, status_code=status.HTTP_201_CREATED)
async def upsert_preference(
    payload: PreferenceUpsertRequest,
    current_user: Annotated[User, Depends(get_current_user)],
    session: Annotated[AsyncSession, Depends(get_async_db)],
) -> PreferenceResponse:
    """Create or update a structured candidate preference."""
    pref = await MemoryService(session).upsert_preference(
        current_user.id,
        payload,
        actor="user",
    )
    return PreferenceResponse.model_validate(pref)


@router.post("/preferences/{preference_id}/confirm", response_model=PreferenceResponse)
async def confirm_preference(
    preference_id: UUID,
    payload: PreferenceConfirmRequest,
    current_user: Annotated[User, Depends(get_current_user)],
    session: Annotated[AsyncSession, Depends(get_async_db)],
) -> PreferenceResponse:
    """Approve or reject an agent-inferred preference pending confirmation."""
    pref = await MemoryService(session).confirm_preference(
        current_user.id,
        preference_id,
        approved=payload.approved,
        reason=payload.reason,
    )
    return PreferenceResponse.model_validate(pref)


@router.get("/preferences/history", response_model=list[PreferenceHistoryResponse])
async def list_preference_history(
    current_user: Annotated[User, Depends(get_current_user)],
    session: Annotated[AsyncSession, Depends(get_async_db)],
    limit: int = Query(default=50, ge=1, le=200),
) -> list[PreferenceHistoryResponse]:
    """Retrieve preference change audit history for the current user."""
    rows = await MemoryService(session).list_history(current_user.id, limit=limit)
    return [PreferenceHistoryResponse.model_validate(r) for r in rows]
