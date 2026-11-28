"""Agent orchestration service wrapping LangGraph execution and message persistence."""

import asyncio
import time
from typing import Any
from uuid import UUID, uuid4

from langchain_core.language_models.chat_models import BaseChatModel
from langchain_core.messages import AIMessage, HumanMessage, ToolMessage
from sqlalchemy.ext.asyncio import AsyncSession

from app.ai.observability import LangfuseTracer, ai_span
from app.core.config import Settings, get_settings
from app.modules.agent.checkpointer import SQLAlchemyCheckpointSaver
from app.modules.agent.graph import build_agent_graph
from app.modules.agent.schemas import AgentChatResponse, ToolExecutionSummary
from app.modules.agent.tools import build_career_tools
from app.modules.memory.repository import MemoryRepository
from app.modules.memory.schemas import MessageResponse, PreferenceResponse
from app.modules.memory.service import MemoryService


class AgentService:
    """Coordinates stateful LangGraph runs, tool auditing, and PostgreSQL memory."""

    def __init__(self, session: AsyncSession, settings: Settings | None = None) -> None:
        self._session = session
        self._settings = settings or get_settings()
        self._memory_repo = MemoryRepository(session)
        self._memory = MemoryService(session)
        self._tracer = LangfuseTracer(self._settings)

    async def send_message(
        self,
        *,
        user_id: UUID,
        conversation_id: UUID,
        user_text: str,
        model_override: BaseChatModel | None = None,
    ) -> AgentChatResponse:
        conv = await self._memory.get_conversation(user_id, conversation_id)
        trace_id = f"trace_{uuid4().hex[:16]}"

        user_msg = await self._memory_repo.add_message(
            conversation_id=conv.id,
            user_id=user_id,
            role="user",
            content=user_text,
            trace_id=trace_id,
        )

        db_lock = asyncio.Lock()
        tools = build_career_tools(
            session=self._session,
            settings=self._settings,
            user_id=user_id,
            conversation_id=conv.id,
            db_lock=db_lock,
        )
        checkpointer = SQLAlchemyCheckpointSaver(self._session, lock=db_lock)
        graph = build_agent_graph(
            tools=tools,
            settings=self._settings,
            checkpointer=checkpointer,
            model_override=model_override,
        )

        started = time.perf_counter()
        with ai_span("agent.turn", {"user_id": user_id, "conversation_id": conv.id}):
            result = await graph.ainvoke(
                {"messages": [HumanMessage(content=user_text)]},
                config={
                    "configurable": {"thread_id": conv.langgraph_thread_id},
                    "recursion_limit": 12,
                },
            )
        latency_ms = round((time.perf_counter() - started) * 1000.0, 2)

        # Extract newly generated tool calls & final assistant response from this turn
        turn_messages = self._slice_after_last_human(result.get("messages", []))
        tools_invoked: list[ToolExecutionSummary] = []
        token_usage: dict[str, Any] = {}
        assistant_text = ""

        pending_args_by_id: dict[str, dict[str, Any]] = {}
        for msg in turn_messages:
            if isinstance(msg, AIMessage):
                if getattr(msg, "usage_metadata", None):
                    token_usage = dict(msg.usage_metadata)  # type: ignore[arg-type]
                for tc in msg.tool_calls or []:
                    tc_id = str(tc.get("id", ""))
                    args = dict(tc.get("args", {}))
                    pending_args_by_id[tc_id] = args
                if msg.content:
                    assistant_text = str(msg.content)
            elif isinstance(msg, ToolMessage):
                raw_content = str(msg.content)
                ok = True
                try:
                    ok = bool(
                        __import__("json").loads(raw_content).get("ok", True)
                    )
                except Exception:
                    ok = True
                tools_invoked.append(
                    ToolExecutionSummary(
                        tool_name=msg.name or "unknown",
                        arguments=pending_args_by_id.get(str(msg.tool_call_id or ""), {}),
                        success=ok,
                        output_preview=raw_content[:300],
                    )
                )

        serialized_tool_calls = [
            {
                "id": t.tool_name,
                "name": t.tool_name,
                "args": t.arguments,
                "success": t.success,
            }
            for t in tools_invoked
        ]

        assistant_msg = await self._memory_repo.add_message(
            conversation_id=conv.id,
            user_id=user_id,
            role="assistant",
            content=assistant_text,
            tool_calls=serialized_tool_calls,
            token_usage=token_usage,
            latency_ms=latency_ms,
            trace_id=trace_id,
        )
        await self._session.commit()
        await self._session.refresh(user_msg)
        await self._session.refresh(assistant_msg)

        pending_prefs = await self._memory.list_preferences(user_id, status="pending_confirmation")

        self._tracer.record_trace(
            trace_id=trace_id,
            name="agent_turn",
            user_id=str(user_id),
            input_payload={"conversation_id": str(conv.id), "message": user_text},
            output_payload={
                "assistant_preview": assistant_text[:300],
                "tools": [t.tool_name for t in tools_invoked],
            },
            metadata={"latency_ms": latency_ms, "token_usage": token_usage},
        )

        return AgentChatResponse(
            conversation_id=conv.id,
            user_message=MessageResponse.model_validate(user_msg),
            assistant_message=MessageResponse.model_validate(assistant_msg),
            tools_invoked=tools_invoked,
            pending_confirmations=[PreferenceResponse.model_validate(p) for p in pending_prefs],
            latency_ms=latency_ms,
            token_usage=token_usage,
        )

    def _slice_after_last_human(self, messages: list[Any]) -> list[Any]:
        for idx in range(len(messages) - 1, -1, -1):
            if isinstance(messages[idx], HumanMessage):
                return messages[idx + 1 :]
        return messages
