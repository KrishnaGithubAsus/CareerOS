"""Memory and preference Pydantic schemas."""

from datetime import datetime
from typing import Any, Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field

PreferenceType = Literal["hard_constraint", "soft_preference"]
PreferenceSource = Literal["explicit", "inferred"]
PreferenceStatus = Literal["active", "pending_confirmation", "rejected", "superseded"]
PreferenceCategory = Literal[
    "location",
    "remote_policy",
    "salary_min",
    "employment_type",
    "role",
    "industry",
    "company_size",
    "visa",
    "excluded_company",
    "other",
]


class PreferenceUpsertRequest(BaseModel):
    preference_type: PreferenceType
    source: PreferenceSource = "explicit"
    category: PreferenceCategory
    key: str = Field(min_length=1, max_length=128)
    value: dict[str, Any] = Field(description="Structured JSON payload, e.g. {'val': 'remote'}.")
    confidence: float = Field(default=1.0, ge=0.0, le=1.0)
    reason: str | None = Field(default=None, max_length=1000)


class PreferenceConfirmRequest(BaseModel):
    approved: bool
    reason: str | None = Field(default=None, max_length=500)


class PreferenceResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    user_id: UUID
    preference_type: str
    source: str
    status: str
    category: str
    key: str
    value: dict[str, Any]
    confidence: float
    reason: str | None = None
    conversation_id: UUID | None = None
    created_at: datetime
    updated_at: datetime


class PreferenceHistoryResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    preference_id: UUID
    user_id: UUID
    action: str
    previous_value: dict[str, Any] | None = None
    new_value: dict[str, Any] | None = None
    actor: str
    reason: str | None = None
    created_at: datetime


class ConversationCreateRequest(BaseModel):
    title: str = Field(default="Career Discovery Session", min_length=1, max_length=255)


class ConversationResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    user_id: UUID
    title: str
    summary: str | None = None
    langgraph_thread_id: str
    created_at: datetime
    updated_at: datetime


class MessageResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    conversation_id: UUID
    user_id: UUID
    role: str
    content: str
    tool_calls: list[dict[str, Any]]
    tool_call_id: str | None = None
    tool_name: str | None = None
    token_usage: dict[str, Any]
    latency_ms: float | None = None
    trace_id: str | None = None
    created_at: datetime
