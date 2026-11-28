"""Offline retrieval & ranking evaluation service."""

import time
from uuid import UUID

from sqlalchemy.ext.asyncio import AsyncSession

from app.ai.reranker import get_reranker_provider
from app.core.config import Settings, get_settings
from app.core.exceptions import DomainValidationError
from app.modules.evaluation.metrics import (
    aggregate_query_metrics,
    mrr,
    ndcg_at_k,
    precision_at_k,
    recall_at_k,
)
from app.modules.evaluation.models import EvalJudgment, EvalQuery, EvalRun
from app.modules.evaluation.repository import EvaluationRepository
from app.modules.evaluation.schemas import (
    EvalCompareRequest,
    EvalComparisonResponse,
    EvalJudgmentResponse,
    EvalMode,
    EvalQueryCreate,
    EvalQueryResponse,
    EvalRunRequest,
    EvalRunResponse,
)
from app.modules.recommendations.constraints import evaluate_hard_constraints
from app.modules.recommendations.schemas import HardConstraintsInput
from app.modules.search.repository import SearchRepository
from app.modules.search.schemas import JobSearchFilters, JobSearchRequest
from app.modules.search.service import SearchService


class EvaluationService:
    """Runs reproducible offline IR and constraint-adherence benchmarks."""

    def __init__(self, session: AsyncSession, settings: Settings | None = None) -> None:
        self._session = session
        self._settings = settings or get_settings()
        self._repo = EvaluationRepository(session)
        self._search = SearchService(session, self._settings)
        self._search_repo = SearchRepository(session)

    async def create_query(self, payload: EvalQueryCreate) -> EvalQueryResponse:
        query = EvalQuery(
            name=payload.name,
            query_text=payload.query_text,
            candidate_profile_snapshot=payload.candidate_profile_snapshot,
            constraints=payload.constraints,
        )
        judgments = [
            EvalJudgment(
                eval_query_id=query.id,
                job_id=j.job_id,
                relevance_grade=j.relevance_grade,
                notes=j.notes,
            )
            for j in payload.judgments
        ]
        await self._repo.create_query_with_judgments(query, judgments)
        await self._session.commit()
        await self._session.refresh(query)
        return EvalQueryResponse(
            id=query.id,
            name=query.name,
            query_text=query.query_text,
            candidate_profile_snapshot=query.candidate_profile_snapshot,
            constraints=query.constraints,
            created_at=query.created_at,
            judgments=[EvalJudgmentResponse.model_validate(j) for j in judgments],
        )

    async def list_queries(self) -> list[EvalQueryResponse]:
        rows = await self._repo.list_queries_with_judgments()
        return [
            EvalQueryResponse(
                id=q.id,
                name=q.name,
                query_text=q.query_text,
                candidate_profile_snapshot=q.candidate_profile_snapshot,
                constraints=q.constraints,
                created_at=q.created_at,
                judgments=[EvalJudgmentResponse.model_validate(j) for j in js],
            )
            for q, js in rows
        ]

    async def run_evaluation(self, req: EvalRunRequest) -> EvalRun:
        dataset = await self._repo.list_queries_with_judgments()
        if not dataset:
            raise DomainValidationError("No labelled evaluation queries exist yet.")

        started = time.perf_counter()
        per_query_metrics: list[dict[str, float]] = []

        for eval_query, judgments in dataset:
            grades: dict[UUID, int] = {j.job_id: j.relevance_grade for j in judgments}
            relevant_ids: set[UUID] = {
                j.job_id for j in judgments if j.relevance_grade >= 1
            }

            constraints_model = HardConstraintsInput.model_validate(eval_query.constraints or {})
            base_mode = "hybrid" if req.retrieval_mode == "hybrid_rerank" else req.retrieval_mode
            search_resp = await self._search.search(
                JobSearchRequest(
                    query=eval_query.query_text,
                    mode=base_mode,
                    filters=JobSearchFilters(),
                    limit=max(req.k * 4, 25),
                )
            )
            ranked_ids = [hit.job.id for hit in search_resp.hits]

            if req.retrieval_mode == "hybrid_rerank" and search_resp.hits:
                reranker = get_reranker_provider(self._settings)
                docs = [
                    f"{h.job.title} at {h.job.company}. {h.job.description_clean[:1200]}"
                    for h in search_resp.hits
                ]
                scores = reranker.score_pairs(eval_query.query_text, docs)
                paired = sorted(
                    zip(search_resp.hits, scores, strict=True),
                    key=lambda pair: pair[1],
                    reverse=True,
                )
                ranked_ids = [hit.job.id for hit, _ in paired]

            top_k_ids = ranked_ids[: req.k]
            jobs_map = await self._search_repo.get_jobs_by_ids(top_k_ids)
            cand_years_raw = eval_query.candidate_profile_snapshot.get("years_experience")
            cand_years = float(cand_years_raw) if isinstance(cand_years_raw, (int, float)) else None

            violations_count = 0
            for job_id in top_k_ids:
                job = jobs_map.get(job_id)
                if job is not None:
                    passed, _ = evaluate_hard_constraints(job, cand_years, constraints_model)
                    if not passed:
                        violations_count += 1

            violation_rate = (violations_count / len(top_k_ids)) if top_k_ids else 0.0
            per_query_metrics.append(
                {
                    "precision_at_k": precision_at_k(ranked_ids, relevant_ids, req.k),
                    "recall_at_k": recall_at_k(ranked_ids, relevant_ids, req.k),
                    "ndcg_at_k": ndcg_at_k(ranked_ids, grades, req.k),
                    "mrr": mrr(ranked_ids, relevant_ids),
                    "constraint_violation_rate": round(violation_rate, 6),
                }
            )

        elapsed_ms = round((time.perf_counter() - started) * 1000.0, 2)
        agg = aggregate_query_metrics(per_query_metrics)
        run = EvalRun(
            run_name=req.run_name,
            retrieval_mode=req.retrieval_mode,
            k=req.k,
            metrics=agg,
            agent_metrics={"eval_latency_ms": elapsed_ms},
            config={"k": req.k, "retrieval_mode": req.retrieval_mode},
        )
        await self._repo.create_run(run)
        await self._session.commit()
        await self._session.refresh(run)
        return run

    async def compare_modes(self, req: EvalCompareRequest) -> EvalComparisonResponse:
        eval_modes: tuple[EvalMode, ...] = ("keyword", "vector", "hybrid", "hybrid_rerank")
        modes: list[EvalRunRequest] = [
            EvalRunRequest(
                run_name=f"{req.run_name_prefix}-{mode}",
                retrieval_mode=mode,
                k=req.k,
            )
            for mode in eval_modes
        ]
        runs: list[EvalRunResponse] = []
        for mode_req in modes:
            run = await self.run_evaluation(mode_req)
            runs.append(EvalRunResponse.model_validate(run))
        return EvalComparisonResponse(k=req.k, runs=runs)

    async def list_runs(self, limit: int = 30) -> list[EvalRun]:
        return await self._repo.list_runs(limit=limit)
