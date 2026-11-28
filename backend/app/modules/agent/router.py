"""Conversational Career Agent API routes."""

from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings, get_settings
from app.db.session import get_async_db
from app.modules.agent.schemas import AgentChatResponse, AgentMessageRequest
from app.modules.agent.service import AgentService
from app.modules.auth.dependencies import get_current_user
from app.modules.auth.models import User
from app.modules.memory.schemas import (
    ConversationCreateRequest,
    ConversationResponse,
    MessageResponse,
)
from app.modules.memory.service import MemoryService

router = APIRouter(prefix="/agent", tags=["agent"])


@router.post(
    "/conversations",
    response_model=ConversationResponse,
    status_code=status.HTTP_201_CREATED,
)
async def create_conversation(
    payload: ConversationCreateRequest,
    current_user: Annotated[User, Depends(get_current_user)],
    session: Annotated[AsyncSession, Depends(get_async_db)],
) -> ConversationResponse:
    """Create a new persistent conversation thread for the CareerOS LangGraph agent."""
    conv = await MemoryService(session).create_conversation(current_user.id, payload.title)
    return ConversationResponse.model_validate(conv)


@router.get("/conversations", response_model=list[ConversationResponse])
async def list_conversations(
    current_user: Annotated[User, Depends(get_current_user)],
    session: Annotated[AsyncSession, Depends(get_async_db)],
) -> list[ConversationResponse]:
    """List conversations owned by the authenticated user."""
    convs = await MemoryService(session).list_conversations(current_user.id)
    return [ConversationResponse.model_validate(c) for c in convs]


@router.get("/conversations/{conversation_id}/messages", response_model=list[MessageResponse])
async def list_conversation_messages(
    conversation_id: UUID,
    current_user: Annotated[User, Depends(get_current_user)],
    session: Annotated[AsyncSession, Depends(get_async_db)],
) -> list[MessageResponse]:
    """Retrieve message history and tool metadata for a user-owned conversation."""
    msgs = await MemoryService(session).list_messages(current_user.id, conversation_id)
    return [MessageResponse.model_validate(m) for m in msgs]


@router.post("/conversations/{conversation_id}/messages", response_model=AgentChatResponse)
async def send_agent_message(
    conversation_id: UUID,
    payload: AgentMessageRequest,
    current_user: Annotated[User, Depends(get_current_user)],
    session: Annotated[AsyncSession, Depends(get_async_db)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> AgentChatResponse:
    """Send a message to the stateful LangGraph career agent."""
    return await AgentService(session, settings).send_message(
        user_id=current_user.id,
        conversation_id=conversation_id,
        user_text=payload.message,
    )
