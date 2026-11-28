"""Candidate profile domain service."""

from typing import Any
from uuid import UUID

from sqlalchemy.ext.asyncio import AsyncSession

from app.ai.embeddings import build_profile_embedding_text, get_embedding_provider
from app.modules.candidates.models import CandidateProfile
from app.modules.candidates.repository import CandidateRepository
from app.modules.candidates.schemas import CandidateProfileUpdate


class CandidateService:
    """Business logic for retrieving, editing, and hydrating candidate profiles."""

    def __init__(self, session: AsyncSession) -> None:
        self._session = session
        self._repo = CandidateRepository(session)

    async def get_or_create_profile(self, user_id: UUID) -> CandidateProfile:
        profile = await self._repo.get_by_user_id(user_id)
        if profile is None:
            profile = await self._repo.create_for_user(user_id)
            await self._session.commit()
            await self._session.refresh(profile)
        return profile

    async def update_profile(
        self, user_id: UUID, payload: CandidateProfileUpdate
    ) -> CandidateProfile:
        profile = await self.get_or_create_profile(user_id)
        await self._repo.update_profile(profile, payload)
        embed_text = build_profile_embedding_text(
            headline=profile.headline,
            current_title=profile.current_title,
            summary=profile.summary,
            desired_roles=profile.desired_roles,
            skills=profile.skills,
        )
        profile.profile_embedding = get_embedding_provider().embed_text(embed_text)
        await self._session.commit()
        await self._session.refresh(profile)
        return profile

    async def apply_parsed_resume(
        self, user_id: UUID, parsed_json: dict[str, Any]
    ) -> CandidateProfile:
        """Validate parsed resume payload and merge into the user's CandidateProfile."""
        validated = CandidateProfileUpdate.model_validate(parsed_json)
        return await self.update_profile(user_id, validated)
