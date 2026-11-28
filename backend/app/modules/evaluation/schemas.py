"""Evaluation Pydantic schemas."""

from datetime import datetime
from typing import Any, Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field

EvalMode = Literal["keyword", "vector", "hybrid", "hybrid_rerank"]


class EvalJudgmentInput(BaseModel):
    job_id: UUID
    relevance_grade: int = Field(ge=0, le=3)
    notes: str | None = None


class EvalQueryCreate(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    query_text: str = Field(min_length=1, max_length=1000)
    candidate_profile_snapshot: dict[str, Any] = Field(default_factory=dict)
    constraints: dict[str, Any] = Field(default_factory=dict)
    judgments: list[EvalJudgmentInput] = Field(min_length=1)


class EvalJudgmentResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    job_id: UUID
    relevance_grade: int
    notes: str | None = None


class EvalQueryResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    name: str
    query_text: str
    candidate_profile_snapshot: dict[str, Any]
    constraints: dict[str, Any]
    created_at: datetime
    judgments: list[EvalJudgmentResponse] = Field(default_factory=list)


class EvalRunRequest(BaseModel):
    run_name: str = Field(default="baseline-eval", min_length=1, max_length=200)
    retrieval_mode: EvalMode = "hybrid"
    k: int = Field(default=5, ge=1, le=50)


class EvalCompareRequest(BaseModel):
    run_name_prefix: str = Field(default="ablation", min_length=1, max_length=120)
    k: int = Field(default=5, ge=1, le=50)


class EvalRunResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    run_name: str
    retrieval_mode: str
    k: int
    metrics: dict[str, Any]
    agent_metrics: dict[str, Any]
    config: dict[str, Any]
    created_at: datetime


class EvalComparisonResponse(BaseModel):
    k: int
    runs: list[EvalRunResponse]


class AgentTelemetrySummary(BaseModel):
    total_agent_turns: int
    total_tool_calls: int
    tool_success_rate: float
    avg_latency_ms: float
    total_input_tokens: int
    total_output_tokens: int
    total_tokens: int
    recommendation_constraint_violation_rate: float
