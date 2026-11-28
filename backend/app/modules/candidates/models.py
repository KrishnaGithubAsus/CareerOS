"""Candidate profile domain ORM models."""

from typing import Any
from uuid import UUID

from sqlalchemy import Float, ForeignKey, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base, TimestampMixin, UUIDPrimaryKeyMixin
from app.db.types import EmbeddingType, JSONBType


class CandidateProfile(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    """Structured professional profile belonging to a single user."""

    __tablename__ = "candidate_profiles"

    user_id: Mapped[UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"),
        unique=True,
        index=True,
        nullable=False,
    )
    headline: Mapped[str | None] = mapped_column(String(255), nullable=True)
    summary: Mapped[str | None] = mapped_column(Text, nullable=True)
    location: Mapped[str | None] = mapped_column(String(200), nullable=True)
    years_experience: Mapped[float | None] = mapped_column(Float, nullable=True)
    current_title: Mapped[str | None] = mapped_column(String(200), nullable=True)

    desired_roles: Mapped[list[str]] = mapped_column(JSONBType, default=list, nullable=False)
    skills: Mapped[list[dict[str, Any]]] = mapped_column(JSONBType, default=list, nullable=False)
    education: Mapped[list[dict[str, Any]]] = mapped_column(
        JSONBType, default=list, nullable=False
    )
    experience: Mapped[list[dict[str, Any]]] = mapped_column(
        JSONBType, default=list, nullable=False
    )
    projects: Mapped[list[dict[str, Any]]] = mapped_column(JSONBType, default=list, nullable=False)
    achievements: Mapped[list[str]] = mapped_column(JSONBType, default=list, nullable=False)
    links: Mapped[dict[str, str]] = mapped_column(JSONBType, default=dict, nullable=False)

    profile_embedding: Mapped[list[float] | None] = mapped_column(EmbeddingType, nullable=True)
