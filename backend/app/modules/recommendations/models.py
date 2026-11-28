"""Recommendation log ORM models."""

from datetime import UTC, datetime
from typing import Any
from uuid import UUID

from sqlalchemy import Boolean, DateTime, Float, ForeignKey, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base, UUIDPrimaryKeyMixin
from app.db.types import JSONBType


class RecommendationLog(Base, UUIDPrimaryKeyMixin):
    """Auditable record of deterministic recommendation scores and explanations."""

    __tablename__ = "recommendation_logs"

    user_id: Mapped[UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"),
        index=True,
        nullable=False,
    )
    job_id: Mapped[UUID] = mapped_column(
        ForeignKey("jobs.id", ondelete="CASCADE"),
        index=True,
        nullable=False,
    )
    query_context: Mapped[dict[str, Any]] = mapped_column(JSONBType, default=dict, nullable=False)
    total_score: Mapped[float] = mapped_column(Float, nullable=False)
    score_breakdown: Mapped[dict[str, Any]] = mapped_column(JSONBType, default=dict, nullable=False)
    hard_constraints_passed: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    constraint_violations: Mapped[list[str]] = mapped_column(
        JSONBType, default=list, nullable=False
    )
    explanation: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(UTC),
        nullable=False,
    )
