"""Agent orchestration Pydantic schemas."""

from typing import Any
from uuid import UUID

from pydantic import BaseModel, Field

from app.modules.memory.schemas import MessageResponse, PreferenceResponse


class AgentMessageRequest(BaseModel):
    message: str = Field(min_length=1, max_length=4000)


class ToolExecutionSummary(BaseModel):
    tool_name: str
    arguments: dict[str, Any] = Field(default_factory=dict)
    success: bool
    output_preview: str


class AgentChatResponse(BaseModel):
    conversation_id: UUID
    user_message: MessageResponse
    assistant_message: MessageResponse
    tools_invoked: list[ToolExecutionSummary] = Field(default_factory=list)
    pending_confirmations: list[PreferenceResponse] = Field(default_factory=list)
    latency_ms: float
    token_usage: dict[str, Any] = Field(default_factory=dict)
