"""Resume Pydantic schemas."""

from datetime import datetime
from typing import Any
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field

from app.modules.candidates.schemas import (
    EducationItem,
    ExperienceItem,
    ProjectItem,
    SkillItem,
)


class ParsedResumeData(BaseModel):
    """Structured resume extraction output validated by Pydantic."""

    headline: str | None = None
    summary: str | None = None
    location: str | None = None
    years_experience: float | None = Field(default=None, ge=0, le=70)
    current_title: str | None = None
    desired_roles: list[str] = Field(default_factory=list)
    skills: list[SkillItem] = Field(default_factory=list)
    education: list[EducationItem] = Field(default_factory=list)
    experience: list[ExperienceItem] = Field(default_factory=list)
    projects: list[ProjectItem] = Field(default_factory=list)
    achievements: list[str] = Field(default_factory=list)
    links: dict[str, str] = Field(default_factory=dict)


class ResumeResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    user_id: UUID
    candidate_id: UUID
    filename: str
    content_type: str
    storage_key: str
    file_size_bytes: int
    sha256_hash: str
    raw_text: str | None = None
    parsed_json: dict[str, Any] | None = None
    parse_status: str
    parse_error: str | None = None
    is_primary: bool
    created_at: datetime
    updated_at: datetime
