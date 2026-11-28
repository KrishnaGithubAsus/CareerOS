"""Jobs and saved jobs domain ORM models."""

from datetime import datetime
from uuid import UUID

from sqlalchemy import Boolean, DateTime, Float, ForeignKey, Integer, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base, TimestampMixin, UUIDPrimaryKeyMixin
from app.db.types import EmbeddingType, JSONBType, TSVectorType


class Job(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    """Normalized job posting stored with FTS and vector search columns."""

    __tablename__ = "jobs"
    __table_args__ = (
        UniqueConstraint("source", "external_id", name="uq_jobs_source_external_id"),
    )

    source: Mapped[str] = mapped_column(String(64), index=True, nullable=False)
    external_id: Mapped[str] = mapped_column(String(255), nullable=False)
    content_hash: Mapped[str] = mapped_column(String(64), index=True, nullable=False)

    title: Mapped[str] = mapped_column(String(300), index=True, nullable=False)
    company: Mapped[str] = mapped_column(String(255), index=True, nullable=False)
    location: Mapped[str | None] = mapped_column(String(255), nullable=True)
    remote_type: Mapped[str] = mapped_column(
        String(32), default="unknown", index=True, nullable=False
    )
    employment_type: Mapped[str] = mapped_column(
        String(32), default="unknown", index=True, nullable=False
    )
    experience_level: Mapped[str] = mapped_column(String(32), default="unknown", nullable=False)

    min_years_experience: Mapped[float | None] = mapped_column(Float, nullable=True)
    max_years_experience: Mapped[float | None] = mapped_column(Float, nullable=True)
    salary_min: Mapped[int | None] = mapped_column(Integer, nullable=True)
    salary_max: Mapped[int | None] = mapped_column(Integer, nullable=True)
    salary_currency: Mapped[str] = mapped_column(String(8), default="USD", nullable=False)

    description_raw: Mapped[str] = mapped_column(Text, nullable=False)
    description_clean: Mapped[str] = mapped_column(Text, nullable=False)

    required_skills: Mapped[list[str]] = mapped_column(JSONBType, default=list, nullable=False)
    preferred_skills: Mapped[list[str]] = mapped_column(JSONBType, default=list, nullable=False)
    benefits: Mapped[list[str]] = mapped_column(JSONBType, default=list, nullable=False)

    apply_url: Mapped[str | None] = mapped_column(String(1024), nullable=True)
    posted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    expires_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, index=True, nullable=False)

    search_vector: Mapped[str | None] = mapped_column(TSVectorType, nullable=True)
    embedding: Mapped[list[float] | None] = mapped_column(EmbeddingType, nullable=True)


class SavedJob(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    """Candidate bookmark and application tracking record for a job."""

    __tablename__ = "saved_jobs"
    __table_args__ = (
        UniqueConstraint("user_id", "job_id", name="uq_saved_jobs_user_job"),
    )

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
    status: Mapped[str] = mapped_column(String(32), default="saved", nullable=False)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
