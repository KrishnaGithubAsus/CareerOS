"""Hybrid search repository: PostgreSQL FTS + pgvector and portable test fallback."""

import re
from typing import Any
from uuid import UUID

from sqlalchemy import Select, func, or_, select, text
from sqlalchemy.ext.asyncio import AsyncSession

from app.ai.embeddings import build_job_embedding_text, cosine_similarity, get_embedding_provider
from app.modules.jobs.models import Job
from app.modules.search.schemas import JobSearchFilters

_TOKEN_RE = re.compile(r"[a-z0-9\+\.#]+")


def _tokenize(value: str) -> list[str]:
    return _TOKEN_RE.findall((value or "").lower())


def _lexical_score(query_tokens: list[str], job: Job) -> float:
    if not query_tokens:
        return 0.0
    title_tokens = set(_tokenize(job.title))
    company_tokens = set(_tokenize(job.company))
    skill_tokens = set(_tokenize(" ".join(job.required_skills)))
    desc_tokens = _tokenize(job.description_clean)
    desc_set = set(desc_tokens)

    score = 0.0
    for tok in query_tokens:
        if tok in title_tokens:
            score += 3.0
        if tok in skill_tokens:
            score += 2.5
        if tok in company_tokens:
            score += 1.5
        if tok in desc_set:
            # Soft TF saturation
            tf = desc_tokens.count(tok)
            score += 1.0 + min(tf - 1, 3) * 0.25
    return round(score / max(len(query_tokens), 1), 6)


class SearchRepository:
    """Data access layer for keyword (FTS) and semantic vector search."""

    def __init__(self, session: AsyncSession) -> None:
        self._session = session

    def _dialect(self) -> str:
        return self._session.bind.dialect.name if self._session.bind is not None else "sqlite"

    def _apply_filters(self, stmt: Select[Any], filters: JobSearchFilters) -> Select[Any]:
        s = stmt
        if filters.remote_type:
            s = s.where(Job.remote_type == filters.remote_type)
        if filters.employment_type:
            s = s.where(Job.employment_type == filters.employment_type)
        if filters.experience_level:
            s = s.where(Job.experience_level == filters.experience_level)
        if filters.min_salary is not None:
            s = s.where(or_(Job.salary_max.is_(None), Job.salary_max >= filters.min_salary))
        return s

    async def keyword_search(
        self,
        query: str,
        filters: JobSearchFilters,
        *,
        limit: int = 100,
    ) -> list[tuple[Job, float]]:
        if self._dialect() == "postgresql":
            ts_query = func.plainto_tsquery("english", query)
            ts_vec = func.coalesce(
                Job.search_vector,
                func.to_tsvector("english", Job.title + " " + Job.description_clean),
            )
            rank_expr = func.ts_rank_cd(ts_vec, ts_query)
            stmt = select(Job, rank_expr.label("kw_score")).where(
                Job.is_active.is_(True),
                ts_vec.op("@@")(ts_query),
            )
            stmt = self._apply_filters(stmt, filters)
            stmt = stmt.order_by(text("kw_score DESC")).limit(limit)
            rows = (await self._session.execute(stmt)).all()
            return [(row[0], float(row[1])) for row in rows]

        stmt = select(Job).where(Job.is_active.is_(True))
        stmt = self._apply_filters(stmt, filters)
        jobs = list((await self._session.execute(stmt)).scalars().all())
        q_tokens = _tokenize(query)
        scored: list[tuple[Job, float]] = []
        for job in jobs:
            sc = _lexical_score(q_tokens, job)
            if sc > 0:
                scored.append((job, sc))
        scored.sort(key=lambda pair: pair[1], reverse=True)
        return scored[:limit]

    async def vector_search(
        self,
        query_embedding: list[float],
        filters: JobSearchFilters,
        *,
        limit: int = 100,
    ) -> list[tuple[Job, float]]:
        if self._dialect() == "postgresql":
            dist_expr = Job.embedding.cosine_distance(query_embedding)
            stmt = select(Job, (1.0 - dist_expr).label("vec_score")).where(
                Job.is_active.is_(True),
                Job.embedding.is_not(None),
            )
            stmt = self._apply_filters(stmt, filters)
            stmt = stmt.order_by(dist_expr.asc()).limit(limit)
            rows = (await self._session.execute(stmt)).all()
            return [(row[0], max(0.0, float(row[1]))) for row in rows]

        stmt = select(Job).where(Job.is_active.is_(True))
        stmt = self._apply_filters(stmt, filters)
        jobs = list((await self._session.execute(stmt)).scalars().all())
        embedder = get_embedding_provider()
        scored: list[tuple[Job, float]] = []
        for job in jobs:
            vec = job.embedding
            if vec is None:
                vec = embedder.embed_text(
                    build_job_embedding_text(
                        title=job.title,
                        company=job.company,
                        required_skills=job.required_skills,
                        description_clean=job.description_clean,
                        location=job.location,
                        remote_type=job.remote_type,
                    )
                )
            sim = cosine_similarity(query_embedding, vec)
            scored.append((job, round(sim, 6)))
        scored.sort(key=lambda pair: pair[1], reverse=True)
        return scored[:limit]

    async def get_jobs_by_ids(self, job_ids: list[UUID]) -> dict[UUID, Job]:
        if not job_ids:
            return {}
        stmt = select(Job).where(Job.id.in_(job_ids))
        rows = (await self._session.execute(stmt)).scalars().all()
        return {job.id: job for job in rows}
