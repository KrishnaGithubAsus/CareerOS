"""Search API routes."""

from typing import Annotated

from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings, get_settings
from app.db.session import get_async_db
from app.modules.search.schemas import JobSearchRequest, JobSearchResponse
from app.modules.search.service import SearchService

router = APIRouter(prefix="/search", tags=["search"])


@router.post("/jobs", response_model=JobSearchResponse)
async def search_jobs(
    payload: JobSearchRequest,
    session: Annotated[AsyncSession, Depends(get_async_db)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> JobSearchResponse:
    """Search active job postings using keyword, vector, or hybrid RRF retrieval."""
    return await SearchService(session, settings).search(payload)
