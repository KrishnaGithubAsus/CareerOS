"""Resume tailoring repository with strict user isolation."""

from uuid import UUID

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.modules.tailoring.models import TailoredResume


class TailoringRepository:
    """Data access layer for TailoredResume drafts."""

    def __init__(self, session: AsyncSession) -> None:
        self._session = session

    async def create(self, draft: TailoredResume) -> TailoredResume:
        self._session.add(draft)
        await self._session.flush()
        return draft

    async def get_by_id_for_user(self, draft_id: UUID, user_id: UUID) -> TailoredResume | None:
        stmt = select(TailoredResume).where(
            TailoredResume.id == draft_id,
            TailoredResume.user_id == user_id,
        )
        return (await self._session.execute(stmt)).scalar_one_or_none()

    async def list_for_user(self, user_id: UUID) -> list[TailoredResume]:
        stmt = (
            select(TailoredResume)
            .where(TailoredResume.user_id == user_id)
            .order_by(TailoredResume.created_at.desc())
        )
        return list((await self._session.execute(stmt)).scalars().all())
