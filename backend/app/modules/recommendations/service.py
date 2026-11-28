"""Deterministic recommendation and ranking orchestration service."""

from uuid import UUID

from sqlalchemy.ext.asyncio import AsyncSession

from app.ai.embeddings import build_profile_embedding_text, get_embedding_provider
from app.ai.reranker import get_reranker_provider
from app.core.config import Settings, get_settings
from app.modules.candidates.service import CandidateService
from app.modules.jobs.schemas import JobResponse
from app.modules.recommendations.constraints import evaluate_hard_constraints
from app.modules.recommendations.models import RecommendationLog
from app.modules.recommendations.repository import RecommendationRepository
from app.modules.recommendations.schemas import (
    RecommendationItem,
    RecommendationRequest,
    RecommendationResponse,
)
from app.modules.recommendations.scorer import (
    build_evidence_explanation,
    score_job_for_candidate,
)
from app.modules.search.schemas import JobSearchFilters
from app.modules.search.service import SearchService


class RecommendationService:
    """Deterministic job recommendation engine independent of LLM inference."""

    def __init__(self, session: AsyncSession, settings: Settings | None = None) -> None:
        self._session = session
        self._settings = settings or get_settings()
        self._candidates = CandidateService(session)
        self._search = SearchService(session, self._settings)
        self._repo = RecommendationRepository(session)

    async def recommend(
        self,
        user_id: UUID,
        request: RecommendationRequest,
        *,
        persist_logs: bool = True,
    ) -> RecommendationResponse:
        profile = await self._candidates.get_or_create_profile(user_id)
        candidate_skills = [str(s.get("name", "")) for s in profile.skills if s.get("name")]

        profile_text = build_profile_embedding_text(
            headline=profile.headline,
            current_title=profile.current_title,
            summary=profile.summary,
            desired_roles=profile.desired_roles,
            skills=profile.skills,
        )
        query_text = (request.query or "").strip() or (
            f"{profile.current_title or ''} {' '.join(profile.desired_roles)} "
            f"{' '.join(candidate_skills[:12])}"
        ).strip() or "software engineer"

        embedder = get_embedding_provider(self._settings)
        profile_vec = profile.profile_embedding or embedder.embed_text(profile_text)
        query_vec = embedder.embed_text(query_text) if request.query else profile_vec

        pool = await self._search.retrieve_candidate_pool(
            query_text=query_text,
            query_embedding=query_vec,
            filters=JobSearchFilters(),
            pool_size=max(request.top_k * 5, 100),
        )

        evaluated: list[RecommendationItem] = []
        filtered_out = 0

        for cand in pool:
            job = cand.job
            passed, violations = evaluate_hard_constraints(
                job,
                profile.years_experience,
                request.constraints,
            )
            if not passed:
                filtered_out += 1
                if not request.include_violating:
                    continue

            total_score, breakdown, matched, missing = score_job_for_candidate(
                job=job,
                profile_embedding=profile_vec,
                candidate_skills=candidate_skills,
                candidate_years=profile.years_experience,
                candidate_desired_roles=profile.desired_roles,
                candidate_location=profile.location,
                soft_prefs=request.soft_preferences,
                weights=request.weights,
                fallback_semantic=cand.vector_score,
            )

            explanation = build_evidence_explanation(
                job=job,
                total_score=total_score,
                breakdown=breakdown,
                matched_skills=matched,
                missing_skills=missing,
                hard_passed=passed,
                violations=violations,
                candidate_years=profile.years_experience,
            )
            evaluated.append(
                RecommendationItem(
                    job=JobResponse.model_validate(job),
                    rank=0,
                    total_score=total_score,
                    score_breakdown=breakdown,
                    hard_constraints_passed=passed,
                    constraint_violations=violations,
                    matched_skills=matched,
                    missing_skills=missing,
                    explanation=explanation,
                )
            )

        evaluated.sort(
            key=lambda item: (item.hard_constraints_passed, item.total_score),
            reverse=True,
        )

        reranker_used = False
        if request.use_reranker and evaluated:
            top_pool = evaluated[: max(request.top_k * 2, 20)]
            reranker = get_reranker_provider(self._settings)
            docs = [
                f"{item.job.title} at {item.job.company}. "
                f"Skills: {', '.join(item.job.required_skills)}. "
                f"{item.job.description_clean[:1200]}"
                for item in top_pool
            ]
            rerank_scores = reranker.score_pairs(query_text, docs)
            blend = request.weights.rerank_blend
            for item, r_score in zip(top_pool, rerank_scores, strict=True):
                item.score_breakdown.rerank_score = r_score
                item.total_score = round((1.0 - blend) * item.total_score + blend * r_score, 6)
            reranker_used = True
            evaluated.sort(
                key=lambda item: (item.hard_constraints_passed, item.total_score),
                reverse=True,
            )

        final_items = evaluated[: request.top_k]
        for idx, item in enumerate(final_items, start=1):
            item.rank = idx
            if persist_logs:
                await self._repo.create_log(
                    RecommendationLog(
                        user_id=user_id,
                        job_id=item.job.id,
                        query_context={"query": query_text},
                        total_score=item.total_score,
                        score_breakdown=item.score_breakdown.model_dump(),
                        hard_constraints_passed=item.hard_constraints_passed,
                        constraint_violations=item.constraint_violations,
                        explanation=item.explanation,
                    )
                )

        if persist_logs and final_items:
            await self._session.commit()

        return RecommendationResponse(
            items=final_items,
            total_evaluated=len(pool),
            filtered_out_count=filtered_out,
            reranker_used=reranker_used,
        )

    async def list_history(self, user_id: UUID, limit: int = 30) -> list[RecommendationLog]:
        return await self._repo.list_for_user(user_id, limit=limit)
