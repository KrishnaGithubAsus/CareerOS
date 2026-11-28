"""Jobs and saved jobs Pydantic schemas."""

from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field


class JobCreateNormalized(BaseModel):
    """Normalized internal DTO produced by ingestion connectors before persistence."""

    source: str = Field(min_length=1, max_length=64)
    external_id: str = Field(min_length=1, max_length=255)
    content_hash: str = Field(min_length=64, max_length=64)
    title: str = Field(min_length=1, max_length=300)
    company: str = Field(min_length=1, max_length=255)
    location: str | None = Field(default=None, max_length=255)
    remote_type: Literal["remote", "hybrid", "onsite", "unknown"] = "unknown"
    employment_type: Literal[
        "full_time", "part_time", "contract", "internship", "unknown"
    ] = "unknown"
    experience_level: Literal["entry", "mid", "senior", "staff", "lead", "unknown"] = "unknown"
    min_years_experience: float | None = None
    max_years_experience: float | None = None
    salary_min: int | None = None
    salary_max: int | None = None
    salary_currency: str = "USD"
    description_raw: str
    description_clean: str
    required_skills: list[str] = Field(default_factory=list)
    preferred_skills: list[str] = Field(default_factory=list)
    benefits: list[str] = Field(default_factory=list)
    apply_url: str | None = None
    posted_at: datetime | None = None
    expires_at: datetime | None = None
    is_active: bool = True


class JobResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    source: str
    external_id: str
    title: str
    company: str
    location: str | None = None
    remote_type: str
    employment_type: str
    experience_level: str
    min_years_experience: float | None = None
    max_years_experience: float | None = None
    salary_min: int | None = None
    salary_max: int | None = None
    salary_currency: str
    description_clean: str
    required_skills: list[str]
    preferred_skills: list[str]
    benefits: list[str]
    apply_url: str | None = None
    posted_at: datetime | None = None
    is_active: bool
    created_at: datetime
    updated_at: datetime


class JobListResponse(BaseModel):
    items: list[JobResponse]
    total: int
    limit: int
    offset: int


class SaveJobRequest(BaseModel):
    status: Literal["saved", "applied", "interviewing", "archived"] = "saved"
    notes: str | None = Field(default=None, max_length=2000)


class SavedJobResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    user_id: UUID
    job_id: UUID
    status: str
    notes: str | None = None
    created_at: datetime
    updated_at: datetime
    job: JobResponse
