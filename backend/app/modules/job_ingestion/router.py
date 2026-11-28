"""Job ingestion API routes (authenticated)."""

from typing import Annotated

from fastapi import APIRouter, Depends, File, Query, UploadFile
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings, get_settings
from app.db.session import get_async_db
from app.modules.auth.dependencies import get_current_user
from app.modules.auth.models import User
from app.modules.job_ingestion.schemas import JobIngestionRunResponse, SyncSourceRequest
from app.modules.job_ingestion.service import JobIngestionService

router = APIRouter(prefix="/ingestion", tags=["job_ingestion"])


@router.post("/sync/{source}", response_model=JobIngestionRunResponse)
async def sync_source(
    source: str,
    payload: SyncSourceRequest,
    _current_user: Annotated[User, Depends(get_current_user)],
    session: Annotated[AsyncSession, Depends(get_async_db)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> JobIngestionRunResponse:
    """Sync and normalize jobs from a permitted public API connector."""
    run = await JobIngestionService(session, settings).sync_source(source, payload)
    return JobIngestionRunResponse.model_validate(run)


@router.post("/import-csv", response_model=JobIngestionRunResponse)
async def import_csv(
    _current_user: Annotated[User, Depends(get_current_user)],
    session: Annotated[AsyncSession, Depends(get_async_db)],
    settings: Annotated[Settings, Depends(get_settings)],
    file: Annotated[UploadFile, File(...)],
) -> JobIngestionRunResponse:
    """Import, normalize, and deduplicate job postings from a UTF-8 CSV file."""
    data = await file.read()
    run = await JobIngestionService(session, settings).import_csv(data)
    return JobIngestionRunResponse.model_validate(run)


@router.get("/runs", response_model=list[JobIngestionRunResponse])
async def list_ingestion_runs(
    _current_user: Annotated[User, Depends(get_current_user)],
    session: Annotated[AsyncSession, Depends(get_async_db)],
    settings: Annotated[Settings, Depends(get_settings)],
    limit: int = Query(default=25, ge=1, le=100),
) -> list[JobIngestionRunResponse]:
    """List recent job ingestion runs."""
    runs = await JobIngestionService(session, settings).list_runs(limit=limit)
    return [JobIngestionRunResponse.model_validate(r) for r in runs]
