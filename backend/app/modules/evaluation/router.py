"""Evaluation and analytics API routes."""

from typing import Annotated

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings, get_settings
from app.db.session import get_async_db
from app.modules.auth.dependencies import get_current_user
from app.modules.auth.models import User
from app.modules.evaluation.schemas import (
    AgentTelemetrySummary,
    EvalCompareRequest,
    EvalComparisonResponse,
    EvalQueryCreate,
    EvalQueryResponse,
    EvalRunRequest,
    EvalRunResponse,
)
from app.modules.evaluation.service import EvaluationService

router = APIRouter(prefix="/evaluation", tags=["evaluation"])


@router.post("/queries", response_model=EvalQueryResponse, status_code=status.HTTP_201_CREATED)
async def create_eval_query(
    payload: EvalQueryCreate,
    _current_user: Annotated[User, Depends(get_current_user)],
    session: Annotated[AsyncSession, Depends(get_async_db)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> EvalQueryResponse:
    """Create a manually labelled candidate/query evaluation case."""
    return await EvaluationService(session, settings).create_query(payload)


@router.get("/queries", response_model=list[EvalQueryResponse])
async def list_eval_queries(
    _current_user: Annotated[User, Depends(get_current_user)],
    session: Annotated[AsyncSession, Depends(get_async_db)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> list[EvalQueryResponse]:
    """List labelled evaluation queries and judgments."""
    return await EvaluationService(session, settings).list_queries()


@router.post("/run", response_model=EvalRunResponse)
async def run_evaluation(
    payload: EvalRunRequest,
    _current_user: Annotated[User, Depends(get_current_user)],
    session: Annotated[AsyncSession, Depends(get_async_db)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> EvalRunResponse:
    """Run an offline IR evaluation for a single retrieval mode."""
    run = await EvaluationService(session, settings).run_evaluation(payload)
    return EvalRunResponse.model_validate(run)


@router.post("/compare", response_model=EvalComparisonResponse)
async def compare_retrieval_modes(
    payload: EvalCompareRequest,
    _current_user: Annotated[User, Depends(get_current_user)],
    session: Annotated[AsyncSession, Depends(get_async_db)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> EvalComparisonResponse:
    """Compare keyword, vector, hybrid, and hybrid+rerank across the labelled dataset."""
    return await EvaluationService(session, settings).compare_modes(payload)


@router.get("/runs", response_model=list[EvalRunResponse])
async def list_evaluation_runs(
    _current_user: Annotated[User, Depends(get_current_user)],
    session: Annotated[AsyncSession, Depends(get_async_db)],
    settings: Annotated[Settings, Depends(get_settings)],
    limit: int = Query(default=30, ge=1, le=100),
) -> list[EvalRunResponse]:
    """List persisted evaluation runs."""
    runs = await EvaluationService(session, settings).list_runs(limit=limit)
    return [EvalRunResponse.model_validate(r) for r in runs]


@router.get("/agent-metrics", response_model=AgentTelemetrySummary)
async def get_agent_telemetry(
    current_user: Annotated[User, Depends(get_current_user)],
    session: Annotated[AsyncSession, Depends(get_async_db)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> AgentTelemetrySummary:
    """Return aggregated agent latency, token usage, tool success rate, and violations."""
    return await EvaluationService(session, settings).get_agent_telemetry(current_user.id)
