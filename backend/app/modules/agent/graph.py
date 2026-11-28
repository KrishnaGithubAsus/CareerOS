"""Stateful LangGraph career agent orchestration with tool calling & safe fallback."""

import json
import re
from collections.abc import Callable, Sequence
from typing import Any
from uuid import uuid4

from langchain_core.language_models.chat_models import BaseChatModel
from langchain_core.messages import (
    AIMessage,
    BaseMessage,
    HumanMessage,
    SystemMessage,
    ToolMessage,
)
from langchain_core.outputs import ChatGeneration, ChatResult
from langchain_core.prompt_values import PromptValue
from langchain_core.runnables import Runnable
from langchain_core.tools import BaseTool
from langgraph.checkpoint.base import BaseCheckpointSaver
from langgraph.graph import START, MessagesState, StateGraph
from langgraph.prebuilt import ToolNode, tools_condition

from app.ai.llm import get_chat_model
from app.core.config import Settings

AGENT_SYSTEM_PROMPT = """You are CareerOS, a grounded AI career advisor and job discovery agent.

Rules:
1. Always rely on your tools to inspect the candidate profile, search jobs, compare jobs,
   update preferences, save jobs, or check resume alignment.
   Never invent job listings, IDs, or candidate qualifications.
2. Distinguish clearly between:
   - Hard constraints (e.g. remote-only or minimum salary) -> call update_preferences
     with preference_type='hard_constraint', source='explicit'.
   - Soft preferences -> call update_preferences with preference_type='soft_preference'.
   - Uncertain inferred preferences -> call update_preferences with source='inferred' and
     confidence < 0.9 so the user can confirm before activation.
3. Explain recommendations using concrete evidence from tool outputs (matched skills,
   missing skills, salary, work mode, experience fit).
4. If a tool returns an error, acknowledge it clearly and propose next steps."""


class DeterministicFallbackChatModel(BaseChatModel):
    """Local tool-calling BaseChatModel used when no external LLM API key is configured.

    Emits genuine LangChain AIMessage(tool_calls=...) so the real LangGraph StateGraph
    and ToolNode execute end-to-end, then formats grounded answers from ToolMessages.
    """

    bound_tool_names: list[str] = []

    @property
    def _llm_type(self) -> str:
        return "careeros-deterministic-fallback"

    def bind_tools(
        self,
        tools: Sequence[dict[str, Any] | type | Callable[..., Any] | BaseTool],
        *,
        tool_choice: str | None = None,
        **kwargs: Any,
    ) -> Runnable[
        PromptValue
        | str
        | Sequence[
            BaseMessage
            | list[str]
            | tuple[str, str | list[str | dict[str, Any]]]
            | str
            | dict[str, Any]
        ],
        AIMessage,
    ]:
        del tool_choice, kwargs
        names = [getattr(t, "name", "") for t in tools]
        return self.model_copy(update={"bound_tool_names": names})

    def _generate(
        self,
        messages: list[BaseMessage],
        stop: list[str] | None = None,
        run_manager: Any = None,
        **kwargs: Any,
    ) -> ChatResult:
        del stop, run_manager, kwargs
        last = messages[-1]

        # Step 2: Summarize real ToolMessage outputs grounded in DB results
        if isinstance(last, ToolMessage):
            recent_tools = self._collect_recent_tool_outputs(messages)
            summary = self._format_tool_summary(recent_tools)
            return ChatResult(generations=[ChatGeneration(message=AIMessage(content=summary))])

        # Step 1: Parse latest HumanMessage intent into genuine tool calls
        user_text = ""
        for msg in reversed(messages):
            if isinstance(msg, HumanMessage):
                user_text = str(msg.content)
                break

        tool_calls = self._plan_tool_calls(user_text)
        if tool_calls:
            return ChatResult(
                generations=[ChatGeneration(message=AIMessage(content="", tool_calls=tool_calls))]
            )

        return ChatResult(
            generations=[
                ChatGeneration(
                    message=AIMessage(
                        content=(
                            "I can help search jobs, update your constraints/preferences, "
                            "compare roles, save opportunities, or inspect resume alignment. "
                            "Ask me e.g. 'Find remote Python jobs above $120k'."
                        )
                    )
                )
            ]
        )

    def _plan_tool_calls(self, text: str) -> list[dict[str, Any]]:
        lower = text.lower()
        calls: list[dict[str, Any]] = []

        # Detect explicit remote-only or salary constraints
        if any(p in lower for p in ("remote only", "must be remote", "only remote")):
            calls.append(
                {
                    "id": f"call_{uuid4().hex[:8]}",
                    "name": "update_preferences",
                    "args": {
                        "preference_type": "hard_constraint",
                        "source": "explicit",
                        "category": "remote_policy",
                        "key": "remote_policy",
                        "value": "remote",
                        "confidence": 1.0,
                        "reason": "Explicitly requested remote-only in chat",
                    },
                }
            )
        elif "prefer" in lower and "remote" in lower:
            calls.append(
                {
                    "id": f"call_{uuid4().hex[:8]}",
                    "name": "update_preferences",
                    "args": {
                        "preference_type": "soft_preference",
                        "source": "inferred",
                        "category": "remote_policy",
                        "key": "remote_policy",
                        "value": "remote",
                        "confidence": 0.75,
                        "reason": "Inferred preference for remote roles from conversation",
                    },
                }
            )

        sal_match = re.search(r"(?:above|min|minimum|at least)\s*\$?\s*(\d{2,3})k", lower)
        if sal_match:
            min_sal = int(sal_match.group(1)) * 1000
            calls.append(
                {
                    "id": f"call_{uuid4().hex[:8]}",
                    "name": "update_preferences",
                    "args": {
                        "preference_type": "hard_constraint",
                        "source": "explicit",
                        "category": "salary_min",
                        "key": "min_salary",
                        "value": str(min_sal),
                        "confidence": 1.0,
                        "reason": f"Minimum salary {min_sal} stated in chat",
                    },
                }
            )

        uuids = re.findall(
            r"[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}",
            lower,
        )

        if "compare" in lower and len(uuids) >= 2:
            calls.append(
                {
                    "id": f"call_{uuid4().hex[:8]}",
                    "name": "compare_jobs",
                    "args": {"job_ids": uuids[:5]},
                }
            )
        elif "save" in lower and uuids:
            calls.append(
                {
                    "id": f"call_{uuid4().hex[:8]}",
                    "name": "save_job",
                    "args": {"job_id": uuids[0], "status": "saved"},
                }
            )
        elif "tailor" in lower and uuids:
            calls.append(
                {
                    "id": f"call_{uuid4().hex[:8]}",
                    "name": "tailor_resume",
                    "args": {"job_id": uuids[0]},
                }
            )
        elif any(k in lower for k in ("profile", "my skills", "saved jobs", "preferences")):
            calls.append(
                {
                    "id": f"call_{uuid4().hex[:8]}",
                    "name": "get_candidate_profile",
                    "args": {},
                }
            )

        if any(k in lower for k in ("search", "find", "jobs", "roles", "opportunities", "match")):
            remote_arg = "remote" if "remote" in lower else None
            min_sal_arg = int(sal_match.group(1)) * 1000 if sal_match else None
            calls.append(
                {
                    "id": f"call_{uuid4().hex[:8]}",
                    "name": "search_jobs",
                    "args": {
                        "query": text[:200],
                        "remote_type": remote_arg,
                        "min_salary": min_sal_arg,
                        "limit": 5,
                    },
                }
            )

        return calls

    def _collect_recent_tool_outputs(
        self, messages: list[BaseMessage]
    ) -> list[tuple[str, dict[str, Any]]]:
        outputs: list[tuple[str, dict[str, Any]]] = []
        for msg in reversed(messages):
            if isinstance(msg, HumanMessage):
                break
            if isinstance(msg, ToolMessage):
                try:
                    parsed = json.loads(str(msg.content))
                except json.JSONDecodeError:
                    parsed = {"raw": str(msg.content)}
                outputs.append((msg.name or "tool", parsed))
        outputs.reverse()
        return outputs

    def _format_tool_summary(self, outputs: list[tuple[str, dict[str, Any]]]) -> str:
        lines: list[str] = []
        for name, data in outputs:
            if not data.get("ok", True):
                lines.append(f"[{name}] Error: {data.get('error')}")
                continue
            if name == "update_preferences":
                cat = data.get("category")
                val = data.get("value")
                lines.append(
                    f"Updated {data.get('preference_type')} ({cat}={val}) "
                    f"with status '{data.get('status')}'."
                )
            elif name == "search_jobs":
                jobs = data.get("jobs", [])
                if not jobs:
                    lines.append("No active jobs matched your query and hard constraints.")
                else:
                    evaluated = data.get("total_evaluated")
                    filtered = data.get("filtered_out_count")
                    lines.append(
                        f"Found {len(jobs)} matching jobs (evaluated {evaluated}, "
                        f"filtered {filtered} by constraints):"
                    )
                    for j in jobs:
                        matched_str = ", ".join(j["matched_skills"]) or "none"
                        lines.append(
                            f"- {j['title']} at {j['company']} ({j['remote_type']}) — "
                            f"Match {j['match_score']:.0%}; matched skills: {matched_str}."
                        )
            elif name == "get_candidate_profile":
                skills = ", ".join(data.get("skills", [])[:10]) or "none listed"
                headline = data.get("headline") or data.get("current_title") or "Candidate"
                pref_count = len(data.get("preferences", []))
                saved_count = len(data.get("saved_jobs", []))
                lines.append(
                    f"Profile: {headline} | Skills: {skills} | "
                    f"Active/Pending preferences: {pref_count} | Saved jobs: {saved_count}."
                )
            elif name == "compare_jobs":
                for c in data.get("comparison", []):
                    lines.append(
                        f"- {c['title']} at {c['company']}: {c['total_score']:.0%} match "
                        f"(constraints_ok={c['hard_constraints_passed']})"
                    )
            elif name == "save_job":
                lines.append(f"Saved '{data.get('title')}' with status '{data.get('status')}'.")
            elif name == "tailor_resume":
                lines.append(
                    f"Resume alignment for {data.get('target_role')}: "
                    f"{data.get('skill_coverage'):.0%} skill coverage. "
                    f"Highlight: {', '.join(data.get('matched_skills_to_highlight', []))}."
                )
            else:
                lines.append(json.dumps(data))
        return "\n".join(lines) or "Completed your request."


def build_agent_graph(
    *,
    tools: list[BaseTool],
    settings: Settings,
    checkpointer: BaseCheckpointSaver[str],
    model_override: BaseChatModel | None = None,
) -> Any:
    """Compile the stateful LangGraph career agent with tools and checkpointing."""
    base_model = model_override or get_chat_model(settings, temperature=0.1)
    if base_model is None:
        base_model = DeterministicFallbackChatModel()

    bound_model = base_model.bind_tools(tools)

    async def agent_node(state: MessagesState) -> dict[str, list[BaseMessage]]:
        msgs = state["messages"]
        if not msgs or not isinstance(msgs[0], SystemMessage):
            msgs = [SystemMessage(content=AGENT_SYSTEM_PROMPT), *msgs]
        response = await bound_model.ainvoke(msgs)
        return {"messages": [response]}

    tool_node = ToolNode(tools, handle_tool_errors=True)

    builder = StateGraph(MessagesState)
    builder.add_node("agent", agent_node)
    builder.add_node("tools", tool_node)
    builder.add_edge(START, "agent")
    builder.add_conditional_edges("agent", tools_condition)
    builder.add_edge("tools", "agent")

    return builder.compile(checkpointer=checkpointer)
