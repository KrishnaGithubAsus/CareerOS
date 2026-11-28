"""Memory and preference repository with strict user isolation."""

from typing import Any
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.modules.memory.models import (
    CandidatePreference,
    Conversation,
    Message,
    PreferenceHistory,
)


class MemoryRepository:
    """Data access layer for conversations, messages, preferences, and preference history."""

    def __init__(self, session: AsyncSession) -> None:
        self._session = session

    async def create_conversation(
        self, *, user_id: UUID, title: str, thread_id: str
    ) -> Conversation:
        conv = Conversation(user_id=user_id, title=title, langgraph_thread_id=thread_id)
        self._session.add(conv)
        await self._session.flush()
        return conv

    async def list_conversations(self, user_id: UUID) -> list[Conversation]:
        stmt = (
            select(Conversation)
            .where(Conversation.user_id == user_id)
            .order_by(Conversation.updated_at.desc())
        )
        return list((await self._session.execute(stmt)).scalars().all())

    async def get_conversation_for_user(
        self, conversation_id: UUID, user_id: UUID
    ) -> Conversation | None:
        stmt = select(Conversation).where(
            Conversation.id == conversation_id,
            Conversation.user_id == user_id,
        )
        return (await self._session.execute(stmt)).scalar_one_or_none()

    async def add_message(
        self,
        *,
        conversation_id: UUID,
        user_id: UUID,
        role: str,
        content: str,
        tool_calls: list[dict[str, Any]] | None = None,
        tool_call_id: str | None = None,
        tool_name: str | None = None,
        token_usage: dict[str, Any] | None = None,
        latency_ms: float | None = None,
        trace_id: str | None = None,
    ) -> Message:
        msg = Message(
            conversation_id=conversation_id,
            user_id=user_id,
            role=role,
            content=content,
            tool_calls=tool_calls or [],
            tool_call_id=tool_call_id,
            tool_name=tool_name,
            token_usage=token_usage or {},
            latency_ms=latency_ms,
            trace_id=trace_id,
        )
        self._session.add(msg)
        await self._session.flush()
        return msg

    async def list_messages(self, conversation_id: UUID, user_id: UUID) -> list[Message]:
        stmt = (
            select(Message)
            .where(Message.conversation_id == conversation_id, Message.user_id == user_id)
            .order_by(Message.created_at.asc())
        )
        return list((await self._session.execute(stmt)).scalars().all())

    async def list_preferences(
        self,
        user_id: UUID,
        *,
        status: str | None = None,
    ) -> list[CandidatePreference]:
        stmt = select(CandidatePreference).where(CandidatePreference.user_id == user_id)
        if status:
            stmt = stmt.where(CandidatePreference.status == status)
        stmt = stmt.order_by(CandidatePreference.updated_at.desc())
        return list((await self._session.execute(stmt)).scalars().all())

    async def get_preference_for_user(
        self, preference_id: UUID, user_id: UUID
    ) -> CandidatePreference | None:
        stmt = select(CandidatePreference).where(
            CandidatePreference.id == preference_id,
            CandidatePreference.user_id == user_id,
        )
        return (await self._session.execute(stmt)).scalar_one_or_none()

    async def find_active_by_key(
        self, user_id: UUID, category: str, key: str
    ) -> CandidatePreference | None:
        stmt = select(CandidatePreference).where(
            CandidatePreference.user_id == user_id,
            CandidatePreference.category == category,
            CandidatePreference.key == key,
            CandidatePreference.status == "active",
        )
        return (await self._session.execute(stmt)).scalar_one_or_none()

    async def add_preference(self, pref: CandidatePreference) -> CandidatePreference:
        self._session.add(pref)
        await self._session.flush()
        return pref

    async def add_history(self, history: PreferenceHistory) -> PreferenceHistory:
        self._session.add(history)
        await self._session.flush()
        return history

    async def list_preference_history(
        self, user_id: UUID, limit: int = 50
    ) -> list[PreferenceHistory]:
        stmt = (
            select(PreferenceHistory)
            .where(PreferenceHistory.user_id == user_id)
            .order_by(PreferenceHistory.created_at.desc())
            .limit(limit)
        )
        return list((await self._session.execute(stmt)).scalars().all())
