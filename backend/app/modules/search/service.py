"""Hybrid search service combining FTS keyword search and pgvector similarity via RRF."""

from dataclasses import dataclass
from uuid import UUID

from sqlalchemy.ext.asyncio import AsyncSession

from app.ai.embeddings import get_embedding_provider
from app.core.config import Settings, get_settings
from app.modules.jobs.models import Job
from app.modules.jobs.schemas import JobResponse
from app.modules.search.repository import SearchRepository
from app.modules.search.schemas import (
    JobSearchFilters,
    JobSearchHit,
    JobSearchRequest,
    JobSearchResponse,
)


@dataclass
class FusedCandidate:
    job: Job
    score: float
    keyword_rank: int | None
    vector_rank: int | None
    keyword_score: float
    vector_score: float


def reciprocal_rank_fusion(
    keyword_results: list[tuple[Job, float]],
    vector_results: list[tuple[Job, float]],
    *,
    rrf_k: int = 60,
    keyword_weight: float = 1.0,
    vector_weight: float = 1.0,
) -> list[FusedCandidate]:
    """Fuse ranked keyword and vector lists deterministically using Reciprocal Rank Fusion."""
    by_id: dict[UUID, FusedCandidate] = {}

    for rank_idx, (job, kw_score) in enumerate(keyword_results, start=1):
        entry = by_id.setdefault(
            job.id,
            FusedCandidate(
                job=job,
                score=0.0,
                keyword_rank=None,
                vector_rank=None,
                keyword_score=0.0,
                vector_score=0.0,
            ),
        )
        entry.keyword_rank = rank_idx
        entry.keyword_score = kw_score
        entry.score += keyword_weight * (1.0 / (rrf_k + rank_idx))

    for rank_idx, (job, vec_score) in enumerate(vector_results, start=1):
        entry = by_id.setdefault(
            job.id,
            FusedCandidate(
                job=job,
                score=0.0,
                keyword_rank=None,
                vector_rank=None,
                keyword_score=0.0,
                vector_score=0.0,
            ),
        )
        entry.vector_rank = rank_idx
        entry.vector_score = vec_score
        entry.score += vector_weight * (1.0 / (rrf_k + rank_idx))

    fused = list(by_id.values())
    fused.sort(key=lambda item: (item.score, item.vector_score, item.keyword_score), reverse=True)
    return fused


class SearchService:
    """Executes keyword, vector, or RRF hybrid job retrieval."""

    def __init__(self, session: AsyncSession, settings: Settings | None = None) -> None:
        self._session = session
        self._settings = settings or get_settings()
        self._repo = SearchRepository(session)

    async def search(
        self,
        request: JobSearchRequest,
        *,
        query_embedding: list[float] | None = None,
    ) -> JobSearchResponse:
        pool_limit = max(request.limit * 4, 100)
        kw_results: list[tuple[Job, float]] = []
        vec_results: list[tuple[Job, float]] = []

        if request.mode in {"keyword", "hybrid"}:
            kw_results = await self._repo.keyword_search(
                request.query,
                request.filters,
                limit=pool_limit,
            )

        if request.mode in {"vector", "hybrid"}:
            q_vec = query_embedding or get_embedding_provider(self._settings).embed_text(
                request.query
            )
            vec_results = await self._repo.vector_search(
                q_vec,
                request.filters,
                limit=pool_limit,
            )

        if request.mode == "keyword":
            hits = [
                JobSearchHit(
                    job=JobResponse.model_validate(job),
                    rank=idx,
                    score=round(score, 6),
                    keyword_rank=idx,
                    keyword_score=round(score, 6),
                )
                for idx, (job, score) in enumerate(kw_results[: request.limit], start=1)
            ]
        elif request.mode == "vector":
            hits = [
                JobSearchHit(
                    job=JobResponse.model_validate(job),
                    rank=idx,
                    score=round(score, 6),
                    vector_rank=idx,
                    vector_score=round(score, 6),
                )
                for idx, (job, score) in enumerate(vec_results[: request.limit], start=1)
            ]
        else:
            fused = reciprocal_rank_fusion(
                kw_results,
                vec_results,
                rrf_k=request.rrf_k,
                keyword_weight=request.keyword_weight,
                vector_weight=request.vector_weight,
            )
            hits = [
                JobSearchHit(
                    job=JobResponse.model_validate(item.job),
                    rank=idx,
                    score=round(item.score, 6),
                    keyword_rank=item.keyword_rank,
                    vector_rank=item.vector_rank,
                    keyword_score=round(item.keyword_score, 6),
                    vector_score=round(item.vector_score, 6),
                )
                for idx, item in enumerate(fused[: request.limit], start=1)
            ]

        return JobSearchResponse(
            mode=request.mode,
            query=request.query,
            total_hits=len(hits),
            hits=hits,
        )

    async def retrieve_candidate_pool(
        self,
        *,
        query_text: str,
        query_embedding: list[float] | None,
        filters: JobSearchFilters,
        pool_size: int = 100,
    ) -> list[FusedCandidate]:
        kw_results = await self._repo.keyword_search(query_text, filters, limit=pool_size)
        q_vec = query_embedding or get_embedding_provider(self._settings).embed_text(query_text)
        vec_results = await self._repo.vector_search(q_vec, filters, limit=pool_size)
        return reciprocal_rank_fusion(kw_results, vec_results)[:pool_size]
