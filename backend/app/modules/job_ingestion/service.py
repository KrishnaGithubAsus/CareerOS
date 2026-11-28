"""Job ingestion orchestration service."""

from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.ai.embeddings import build_job_embedding_text, get_embedding_provider
from app.core.config import Settings
from app.core.exceptions import DomainValidationError
from app.modules.job_ingestion.connectors import (
    fetch_greenhouse_jobs,
    fetch_lever_jobs,
    fetch_remotive_jobs,
    parse_jobs_csv,
)
from app.modules.job_ingestion.models import JobIngestionRun
from app.modules.job_ingestion.repository import JobIngestionRepository
from app.modules.job_ingestion.schemas import SyncSourceRequest
from app.modules.jobs.repository import JobRepository
from app.modules.jobs.schemas import JobCreateNormalized


class JobIngestionService:
    """Coordinates permitted API/CSV job ingestion, normalization, and deduplication."""

    def __init__(self, session: AsyncSession, settings: Settings) -> None:
        self._session = session
        self._settings = settings
        self._runs = JobIngestionRepository(session)
        self._jobs = JobRepository(session)

    async def sync_source(self, source: str, req: SyncSourceRequest) -> JobIngestionRun:
        norm_source = source.lower().strip()
        if norm_source not in {"remotive", "greenhouse", "lever"}:
            raise DomainValidationError(
                "Unsupported job source. Permitted connectors: remotive, greenhouse, lever."
            )

        run_label = f"{norm_source}:{req.board_token}" if req.board_token else norm_source
        run = await self._runs.create_run(run_label)
        await self._session.commit()

        try:
            timeout = self._settings.external_request_timeout_seconds
            if norm_source == "remotive":
                items = await fetch_remotive_jobs(query=req.query, limit=req.limit, timeout=timeout)
            elif norm_source == "greenhouse":
                items = await fetch_greenhouse_jobs(
                    board_token=req.board_token or "",
                    limit=req.limit,
                    timeout=timeout,
                )
            else:
                items = await fetch_lever_jobs(
                    company_slug=req.board_token or "",
                    limit=req.limit,
                    timeout=timeout,
                )

            return await self._persist_batch(run, items)
        except Exception as exc:
            await self._runs.finish_run(run, status="failed", error_message=str(exc))
            await self._session.commit()
            await self._session.refresh(run)
            raise

    async def import_csv(self, csv_bytes: bytes) -> JobIngestionRun:
        run = await self._runs.create_run("csv")
        await self._session.commit()
        try:
            items = parse_jobs_csv(csv_bytes)
            return await self._persist_batch(run, items)
        except Exception as exc:
            await self._runs.finish_run(run, status="failed", error_message=str(exc))
            await self._session.commit()
            await self._session.refresh(run)
            raise

    async def list_runs(self, limit: int = 25) -> list[JobIngestionRun]:
        return await self._runs.list_runs(limit=limit)

    async def _persist_batch(
        self,
        run: JobIngestionRun,
        items: list[JobCreateNormalized],
    ) -> JobIngestionRun:
        embedder = get_embedding_provider(self._settings)
        dialect_name = (
            self._session.bind.dialect.name if self._session.bind is not None else "sqlite"
        )
        created = updated = skipped = 0
        for dto in items:
            job, action = await self._jobs.upsert_normalized(dto)
            if action in {"created", "updated"}:
                text_for_vec = build_job_embedding_text(
                    title=job.title,
                    company=job.company,
                    required_skills=job.required_skills,
                    description_clean=job.description_clean,
                    location=job.location,
                    remote_type=job.remote_type,
                )
                job.embedding = embedder.embed_text(text_for_vec)
                if dialect_name == "postgresql":
                    await self._session.execute(
                        text(
                            "UPDATE jobs SET search_vector = "
                            "setweight(to_tsvector('english', coalesce(title, '')), 'A') || "
                            "setweight(to_tsvector('english', coalesce(company, '')), 'A') || "
                            "setweight(to_tsvector('english', "
                            "coalesce(description_clean, '')), 'C') "
                            "WHERE id = :job_id"
                        ),
                        {"job_id": job.id},
                    )
            if action == "created":
                created += 1
            elif action == "updated":
                updated += 1
            else:
                skipped += 1

        await self._runs.finish_run(
            run,
            status="completed",
            items_fetched=len(items),
            items_created=created,
            items_updated=updated,
            items_skipped=skipped,
        )
        await self._session.commit()
        await self._session.refresh(run)
        return run
