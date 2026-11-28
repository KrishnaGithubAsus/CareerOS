"""Resume tailoring draft and approval ORM models."""

from datetime import datetime
from typing import Any
from uuid import UUID

from sqlalchemy import DateTime, ForeignKey, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base, TimestampMixin, UUIDPrimaryKeyMixin
from app.db.types import JSONBType


class TailoredResume(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    """Grounded resume tailoring draft comparing original vs. modified sections."""

    __tablename__ = "tailored_resumes"

    user_id: Mapped[UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"),
        index=True,
        nullable=False,
    )
    resume_id: Mapped[UUID | None] = mapped_column(
        ForeignKey("resumes.id", ondelete="SET NULL"),
        index=True,
        nullable=True,
    )
    job_id: Mapped[UUID] = mapped_column(
        ForeignKey("jobs.id", ondelete="CASCADE"),
        index=True,
        nullable=False,
    )
    status: Mapped[str] = mapped_column(String(32), default="draft", index=True, nullable=False)
    matched_skills: Mapped[list[str]] = mapped_column(JSONBType, default=list, nullable=False)
    skill_gaps: Mapped[list[str]] = mapped_column(JSONBType, default=list, nullable=False)
    sections_diff: Mapped[list[dict[str, Any]]] = mapped_column(
        JSONBType, default=list, nullable=False
    )
    tailored_summary: Mapped[str] = mapped_column(Text, default="", nullable=False)
    tailored_markdown: Mapped[str] = mapped_column(Text, default="", nullable=False)
    approval_notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    approved_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
