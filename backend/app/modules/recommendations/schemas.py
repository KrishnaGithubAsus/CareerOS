"""Recommendation and ranking Pydantic schemas."""

from datetime import datetime
from typing import Any
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field

from app.modules.jobs.schemas import JobResponse


class HardConstraintsInput(BaseModel):
    remote_policies: list[str] = Field(default_factory=list)
    min_salary: int | None = Field(default=None, ge=0)
    employment_types: list[str] = Field(default_factory=list)
    excluded_companies: list[str] = Field(default_factory=list)
    max_experience_gap_years: float | None = Field(default=None, ge=0, le=20)


class SoftPreferencesInput(BaseModel):
    preferred_locations: list[str] = Field(default_factory=list)
    preferred_roles: list[str] = Field(default_factory=list)
    preferred_remote: str | None = None
    target_salary: int | None = Field(default=None, ge=0)


class ScoringWeights(BaseModel):
    semantic: float = Field(default=0.30, ge=0.0, le=1.0)
    skill_overlap: float = Field(default=0.35, ge=0.0, le=1.0)
    experience_fit: float = Field(default=0.20, ge=0.0, le=1.0)
    soft_preference: float = Field(default=0.15, ge=0.0, le=1.0)
    rerank_blend: float = Field(default=0.25, ge=0.0, le=0.8)


class RecommendationRequest(BaseModel):
    query: str | None = Field(default=None, max_length=1000)
    constraints: HardConstraintsInput = Field(default_factory=HardConstraintsInput)
    soft_preferences: SoftPreferencesInput = Field(default_factory=SoftPreferencesInput)
    weights: ScoringWeights = Field(default_factory=ScoringWeights)
    top_k: int = Field(default=10, ge=1, le=50)
    use_reranker: bool = True
    include_violating: bool = False


class ScoreBreakdown(BaseModel):
    semantic: float
    skill_overlap: float
    experience_fit: float
    soft_preference: float
    rerank_score: float | None = None


class RecommendationItem(BaseModel):
    job: JobResponse
    rank: int
    total_score: float
    score_breakdown: ScoreBreakdown
    hard_constraints_passed: bool
    constraint_violations: list[str]
    matched_skills: list[str]
    missing_skills: list[str]
    explanation: str


class RecommendationResponse(BaseModel):
    items: list[RecommendationItem]
    total_evaluated: int
    filtered_out_count: int
    reranker_used: bool


class RecommendationLogResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    user_id: UUID
    job_id: UUID
    query_context: dict[str, Any]
    total_score: float
    score_breakdown: dict[str, Any]
    hard_constraints_passed: bool
    constraint_violations: list[str]
    explanation: str
    created_at: datetime
