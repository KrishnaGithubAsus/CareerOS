"""Search and hybrid retrieval Pydantic schemas."""

from typing import Literal

from pydantic import BaseModel, Field

from app.modules.jobs.schemas import JobResponse

SearchMode = Literal["keyword", "vector", "hybrid"]


class JobSearchFilters(BaseModel):
    remote_type: str | None = None
    employment_type: str | None = None
    experience_level: str | None = None
    min_salary: int | None = Field(default=None, ge=0)


class JobSearchRequest(BaseModel):
    query: str = Field(min_length=1, max_length=1000)
    mode: SearchMode = "hybrid"
    filters: JobSearchFilters = Field(default_factory=JobSearchFilters)
    limit: int = Field(default=20, ge=1, le=100)
    rrf_k: int = Field(default=60, ge=1, le=200)
    keyword_weight: float = Field(default=1.0, ge=0.0, le=5.0)
    vector_weight: float = Field(default=1.0, ge=0.0, le=5.0)


class JobSearchHit(BaseModel):
    job: JobResponse
    rank: int
    score: float
    keyword_rank: int | None = None
    vector_rank: int | None = None
    keyword_score: float = 0.0
    vector_score: float = 0.0


class JobSearchResponse(BaseModel):
    mode: SearchMode
    query: str
    total_hits: int
    hits: list[JobSearchHit]
