"""Evaluation dataset and benchmark run ORM models."""

from datetime import UTC, datetime
from typing import Any
from uuid import UUID

from sqlalchemy import DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base, UUIDPrimaryKeyMixin
from app.db.types import JSONBType


class EvalQuery(Base, UUIDPrimaryKeyMixin):
    """Benchmark candidate/query case for offline retrieval & ranking evaluation."""

    __tablename__ = "eval_queries"

    name: Mapped[str] = mapped_column(String(200), nullable=False)
    candidate_profile_snapshot: Mapped[dict[str, Any]] = mapped_column(
        JSONBType, default=dict, nullable=False
    )
    query_text: Mapped[str] = mapped_column(Text, nullable=False)
    constraints: Mapped[dict[str, Any]] = mapped_column(JSONBType, default=dict, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(UTC),
        nullable=False,
    )


class EvalJudgment(Base, UUIDPrimaryKeyMixin):
    """Manually labelled relevance judgment (0=irrelevant .. 3=ideal) for an EvalQuery."""

    __tablename__ = "eval_judgments"

    eval_query_id: Mapped[UUID] = mapped_column(
        ForeignKey("eval_queries.id", ondelete="CASCADE"),
        index=True,
        nullable=False,
    )
    job_id: Mapped[UUID] = mapped_column(
        ForeignKey("jobs.id", ondelete="CASCADE"),
        index=True,
        nullable=False,
    )
    relevance_grade: Mapped[int] = mapped_column(Integer, nullable=False)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)


class EvalRun(Base, UUIDPrimaryKeyMixin):
    """Persisted reproducible evaluation run comparing retrieval/ranking strategies."""

    __tablename__ = "eval_runs"

    run_name: Mapped[str] = mapped_column(String(200), nullable=False)
    retrieval_mode: Mapped[str] = mapped_column(String(64), nullable=False)
    k: Mapped[int] = mapped_column(Integer, nullable=False)
    metrics: Mapped[dict[str, Any]] = mapped_column(JSONBType, default=dict, nullable=False)
    agent_metrics: Mapped[dict[str, Any]] = mapped_column(JSONBType, default=dict, nullable=False)
    config: Mapped[dict[str, Any]] = mapped_column(JSONBType, default=dict, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(UTC),
        nullable=False,
    )
