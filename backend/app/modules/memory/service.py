"""Memory and structured preference management service."""

from typing import Literal
from uuid import UUID, uuid4

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import NotFoundError
from app.modules.memory.models import (
    CandidatePreference,
    Conversation,
    Message,
    PreferenceHistory,
)
from app.modules.memory.repository import MemoryRepository
from app.modules.memory.schemas import PreferenceUpsertRequest
from app.modules.recommendations.schemas import HardConstraintsInput, SoftPreferencesInput


class MemoryService:
    """Manages persistent conversations and explicit vs. inferred candidate preferences."""

    def __init__(self, session: AsyncSession) -> None:
        self._session = session
        self._repo = MemoryRepository(session)

    async def create_conversation(self, user_id: UUID, title: str) -> Conversation:
        conv = await self._repo.create_conversation(
            user_id=user_id,
            title=title.strip(),
            thread_id=f"thread_{user_id.hex[:8]}_{uuid4().hex[:12]}",
        )
        await self._session.commit()
        await self._session.refresh(conv)
        return conv

    async def list_conversations(self, user_id: UUID) -> list[Conversation]:
        return await self._repo.list_conversations(user_id)

    async def get_conversation(self, user_id: UUID, conversation_id: UUID) -> Conversation:
        conv = await self._repo.get_conversation_for_user(conversation_id, user_id)
        if conv is None:
            raise NotFoundError("Conversation was not found.")
        return conv

    async def list_messages(self, user_id: UUID, conversation_id: UUID) -> list[Message]:
        await self.get_conversation(user_id, conversation_id)
        return await self._repo.list_messages(conversation_id, user_id)

    async def upsert_preference(
        self,
        user_id: UUID,
        req: PreferenceUpsertRequest,
        *,
        actor: Literal["user", "agent"] = "user",
        conversation_id: UUID | None = None,
        auto_commit: bool = True,
    ) -> CandidatePreference:
        """Persist a structured preference, keeping inferred items pending confirmation."""
        # Never silently promote inferred preferences to active status
        target_status = "active" if req.source == "explicit" else "pending_confirmation"

        if target_status == "active":
            existing = await self._repo.find_active_by_key(user_id, req.category, req.key)
            if existing is not None:
                existing.status = "superseded"
                await self._repo.add_history(
                    PreferenceHistory(
                        preference_id=existing.id,
                        user_id=user_id,
                        action="superseded",
                        previous_value=existing.value,
                        new_value=req.value,
                        actor=actor,
                        reason=req.reason or "Superseded by explicit update",
                    )
                )

        pref = CandidatePreference(
            user_id=user_id,
            preference_type=req.preference_type,
            source=req.source,
            status=target_status,
            category=req.category,
            key=req.key.strip(),
            value=req.value,
            confidence=1.0 if req.source == "explicit" else req.confidence,
            reason=req.reason,
            conversation_id=conversation_id,
        )
        await self._repo.add_preference(pref)
        await self._repo.add_history(
            PreferenceHistory(
                preference_id=pref.id,
                user_id=user_id,
                action="created",
                previous_value=None,
                new_value=req.value,
                actor=actor,
                reason=req.reason,
            )
        )
        if auto_commit:
            await self._session.commit()
            await self._session.refresh(pref)
        return pref

    async def confirm_preference(
        self,
        user_id: UUID,
        preference_id: UUID,
        *,
        approved: bool,
        reason: str | None = None,
    ) -> CandidatePreference:
        pref = await self._repo.get_preference_for_user(preference_id, user_id)
        if pref is None:
            raise NotFoundError("Preference was not found.")

        if approved:
            existing = await self._repo.find_active_by_key(user_id, pref.category, pref.key)
            if existing is not None and existing.id != pref.id:
                existing.status = "superseded"
                await self._repo.add_history(
                    PreferenceHistory(
                        preference_id=existing.id,
                        user_id=user_id,
                        action="superseded",
                        previous_value=existing.value,
                        new_value=pref.value,
                        actor="user",
                        reason="Superseded upon user confirmation",
                    )
                )
            pref.status = "active"
            action = "confirmed"
        else:
            pref.status = "rejected"
            action = "rejected"

        await self._repo.add_history(
            PreferenceHistory(
                preference_id=pref.id,
                user_id=user_id,
                action=action,
                previous_value=pref.value,
                new_value=pref.value if approved else None,
                actor="user",
                reason=reason,
            )
        )
        await self._session.commit()
        await self._session.refresh(pref)
        return pref

    async def list_preferences(
        self, user_id: UUID, *, status: str | None = None
    ) -> list[CandidatePreference]:
        return await self._repo.list_preferences(user_id, status=status)

    async def list_history(self, user_id: UUID, limit: int = 50) -> list[PreferenceHistory]:
        return await self._repo.list_preference_history(user_id, limit=limit)

    async def compile_recommendation_inputs(
        self, user_id: UUID
    ) -> tuple[HardConstraintsInput, SoftPreferencesInput]:
        """Compile active persisted preferences into deterministic recommender inputs."""
        active_prefs = await self._repo.list_preferences(user_id, status="active")
        constraints = HardConstraintsInput()
        soft = SoftPreferencesInput()

        for pref in active_prefs:
            raw_val = pref.value.get("val", pref.value.get("value"))
            if raw_val is None:
                continue

            if pref.preference_type == "hard_constraint":
                if pref.category == "remote_policy":
                    vals = raw_val if isinstance(raw_val, list) else [str(raw_val)]
                    constraints.remote_policies.extend(str(v) for v in vals)
                elif pref.category == "employment_type":
                    vals = raw_val if isinstance(raw_val, list) else [str(raw_val)]
                    constraints.employment_types.extend(str(v) for v in vals)
                elif pref.category == "salary_min" and str(raw_val).isdigit():
                    constraints.min_salary = int(raw_val)
                elif pref.category == "excluded_company":
                    vals = raw_val if isinstance(raw_val, list) else [str(raw_val)]
                    constraints.excluded_companies.extend(str(v) for v in vals)
            else:
                if pref.category == "location":
                    vals = raw_val if isinstance(raw_val, list) else [str(raw_val)]
                    soft.preferred_locations.extend(str(v) for v in vals)
                elif pref.category == "role":
                    vals = raw_val if isinstance(raw_val, list) else [str(raw_val)]
                    soft.preferred_roles.extend(str(v) for v in vals)
                elif pref.category == "remote_policy":
                    soft.preferred_remote = str(raw_val)
                elif pref.category == "salary_min" and str(raw_val).isdigit():
                    soft.target_salary = int(raw_val)

        return constraints, soft
