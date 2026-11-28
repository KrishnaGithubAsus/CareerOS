"""Resume tailoring Pydantic schemas."""

from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field


class TailoringAnalyzeRequest(BaseModel):
    job_id: UUID
    resume_id: UUID | None = Field(
        default=None,
        description="Optional resume ID; falls back to user's primary resume or profile.",
    )


class TailoredSectionDiff(BaseModel):
    section: str
    original: str
    modified: str
    rationale: str
    verified_grounded: bool = True
    grounding_warnings: list[str] = Field(default_factory=list)


class TailoringDecisionRequest(BaseModel):
    decision: Literal["approved", "rejected"]
    notes: str | None = Field(default=None, max_length=1000)


class TailoredResumeResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    user_id: UUID
    resume_id: UUID | None = None
    job_id: UUID
    status: str
    matched_skills: list[str]
    skill_gaps: list[str]
    sections_diff: list[TailoredSectionDiff]
    tailored_summary: str
    tailored_markdown: str
    approval_notes: str | None = None
    approved_at: datetime | None = None
    created_at: datetime
    updated_at: datetime


class TailoredExportResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    status: str
    tailored_markdown: str
    approved_at: datetime | None = None
