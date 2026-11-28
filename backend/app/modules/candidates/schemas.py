"""Candidate profile Pydantic schemas."""

from datetime import datetime
from typing import Any
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field


class SkillItem(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    category: str | None = Field(default=None, max_length=80)
    proficiency: str | None = Field(default=None, max_length=60)
    years: float | None = Field(default=None, ge=0, le=60)


class EducationItem(BaseModel):
    institution: str = Field(min_length=1, max_length=200)
    degree: str | None = Field(default=None, max_length=160)
    field_of_study: str | None = Field(default=None, max_length=160)
    start_year: int | None = Field(default=None, ge=1950, le=2100)
    end_year: int | None = Field(default=None, ge=1950, le=2100)


class ExperienceItem(BaseModel):
    company: str = Field(min_length=1, max_length=200)
    title: str = Field(min_length=1, max_length=200)
    location: str | None = Field(default=None, max_length=160)
    start_date: str | None = Field(default=None, max_length=40)
    end_date: str | None = Field(default=None, max_length=40)
    is_current: bool = False
    highlights: list[str] = Field(default_factory=list)


class ProjectItem(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    description: str | None = Field(default=None, max_length=2000)
    technologies: list[str] = Field(default_factory=list)
    url: str | None = Field(default=None, max_length=512)


class CandidateProfileUpdate(BaseModel):
    headline: str | None = Field(default=None, max_length=255)
    summary: str | None = Field(default=None, max_length=5000)
    location: str | None = Field(default=None, max_length=200)
    years_experience: float | None = Field(default=None, ge=0, le=70)
    current_title: str | None = Field(default=None, max_length=200)
    desired_roles: list[str] = Field(default_factory=list)
    skills: list[SkillItem] = Field(default_factory=list)
    education: list[EducationItem] = Field(default_factory=list)
    experience: list[ExperienceItem] = Field(default_factory=list)
    projects: list[ProjectItem] = Field(default_factory=list)
    achievements: list[str] = Field(default_factory=list)
    links: dict[str, str] = Field(default_factory=dict)


class CandidateProfileResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    user_id: UUID
    headline: str | None = None
    summary: str | None = None
    location: str | None = None
    years_experience: float | None = None
    current_title: str | None = None
    desired_roles: list[str]
    skills: list[dict[str, Any]]
    education: list[dict[str, Any]]
    experience: list[dict[str, Any]]
    projects: list[dict[str, Any]]
    achievements: list[str]
    links: dict[str, str]
    created_at: datetime
    updated_at: datetime
