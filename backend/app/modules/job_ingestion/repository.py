"""Job ingestion run repository."""

from datetime import UTC, datetime

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.modules.job_ingestion.models import JobIngestionRun


class JobIngestionRepository:
    """Data access layer for JobIngestionRun audit records."""

    def __init__(self, session: AsyncSession) -> None:
        self._session = session

    async def create_run(self, source: str) -> JobIngestionRun:
        run = JobIngestionRun(source=source, status="running", started_at=datetime.now(UTC))
        self._session.add(run)
        await self._session.flush()
        return run

    async def finish_run(
        self,
        run: JobIngestionRun,
        *,
        status: str,
        items_fetched: int = 0,
        items_created: int = 0,
        items_updated: int = 0,
        items_skipped: int = 0,
        error_message: str | None = None,
    ) -> JobIngestionRun:
        run.status = status
        run.items_fetched = items_fetched
        run.items_created = items_created
        run.items_updated = items_updated
        run.items_skipped = items_skipped
        run.error_message = error_message
        run.finished_at = datetime.now(UTC)
        await self._session.flush()
        return run

    async def list_runs(self, limit: int = 25) -> list[JobIngestionRun]:
        stmt = (
            select(JobIngestionRun)
            .order_by(JobIngestionRun.started_at.desc())
            .limit(limit)
        )
        return list((await self._session.execute(stmt)).scalars().all())
