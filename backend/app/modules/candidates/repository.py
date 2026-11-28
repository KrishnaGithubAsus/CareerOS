"""Candidate profile repository."""

from uuid import UUID

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.modules.candidates.models import CandidateProfile
from app.modules.candidates.schemas import CandidateProfileUpdate


class CandidateRepository:
    """Data access layer for CandidateProfile entities."""

    def __init__(self, session: AsyncSession) -> None:
        self._session = session

    async def get_by_user_id(self, user_id: UUID) -> CandidateProfile | None:
        stmt = select(CandidateProfile).where(CandidateProfile.user_id == user_id)
        result = await self._session.execute(stmt)
        return result.scalar_one_or_none()

    async def create_for_user(self, user_id: UUID) -> CandidateProfile:
        profile = CandidateProfile(user_id=user_id)
        self._session.add(profile)
        await self._session.flush()
        return profile

    async def update_profile(
        self, profile: CandidateProfile, data: CandidateProfileUpdate
    ) -> CandidateProfile:
        profile.headline = data.headline
        profile.summary = data.summary
        profile.location = data.location
        profile.years_experience = data.years_experience
        profile.current_title = data.current_title
        profile.desired_roles = data.desired_roles
        profile.skills = [item.model_dump() for item in data.skills]
        profile.education = [item.model_dump() for item in data.education]
        profile.experience = [item.model_dump() for item in data.experience]
        profile.projects = [item.model_dump() for item in data.projects]
        profile.achievements = data.achievements
        profile.links = data.links
        await self._session.flush()
        return profile
