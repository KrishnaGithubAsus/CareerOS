"""Recommendation logs data access repository."""

from uuid import UUID

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.modules.recommendations.models import RecommendationLog


class RecommendationRepository:
    """Data access layer for persisted RecommendationLog entries."""

    def __init__(self, session: AsyncSession) -> None:
        self._session = session

    async def create_log(self, log: RecommendationLog) -> RecommendationLog:
        self._session.add(log)
        await self._session.flush()
        return log

    async def list_for_user(self, user_id: UUID, limit: int = 30) -> list[RecommendationLog]:
        stmt = (
            select(RecommendationLog)
            .where(RecommendationLog.user_id == user_id)
            .order_by(RecommendationLog.created_at.desc())
            .limit(limit)
        )
        return list((await self._session.execute(stmt)).scalars().all())
