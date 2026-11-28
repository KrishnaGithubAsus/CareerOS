"""Evaluation dataset and run repository."""

from uuid import UUID

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.modules.evaluation.models import EvalJudgment, EvalQuery, EvalRun


class EvaluationRepository:
    """Data access layer for EvalQuery, EvalJudgment, and EvalRun entities."""

    def __init__(self, session: AsyncSession) -> None:
        self._session = session

    async def create_query_with_judgments(
        self,
        query: EvalQuery,
        judgments: list[EvalJudgment],
    ) -> EvalQuery:
        self._session.add(query)
        await self._session.flush()
        for judgment in judgments:
            judgment.eval_query_id = query.id
            self._session.add(judgment)
        await self._session.flush()
        return query

    async def list_queries_with_judgments(self) -> list[tuple[EvalQuery, list[EvalJudgment]]]:
        queries = list(
            (await self._session.execute(select(EvalQuery).order_by(EvalQuery.created_at.desc())))
            .scalars()
            .all()
        )
        if not queries:
            return []
        judgments = list((await self._session.execute(select(EvalJudgment))).scalars().all())
        by_query: dict[UUID, list[EvalJudgment]] = {}
        for j in judgments:
            by_query.setdefault(j.eval_query_id, []).append(j)
        return [(q, by_query.get(q.id, [])) for q in queries]

    async def create_run(self, run: EvalRun) -> EvalRun:
        self._session.add(run)
        await self._session.flush()
        return run

    async def list_runs(self, limit: int = 30) -> list[EvalRun]:
        stmt = select(EvalRun).order_by(EvalRun.created_at.desc()).limit(limit)
        return list((await self._session.execute(stmt)).scalars().all())
