"""SQLAlchemy-backed LangGraph checkpoint saver for durable workflow persistence."""

import asyncio
import base64
from collections.abc import AsyncIterator, Iterator, Sequence
from typing import Any

from langchain_core.runnables import RunnableConfig
from langgraph.checkpoint.base import (
    BaseCheckpointSaver,
    ChannelVersions,
    Checkpoint,
    CheckpointMetadata,
    CheckpointTuple,
    get_checkpoint_id,
    get_checkpoint_metadata,
)
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.modules.agent.models import AgentCheckpoint


class SQLAlchemyCheckpointSaver(BaseCheckpointSaver[str]):
    """Persists LangGraph state checkpoints in PostgreSQL via SQLAlchemy AsyncSession."""

    def __init__(self, session: AsyncSession, lock: asyncio.Lock | None = None) -> None:
        super().__init__()
        self._session = session
        self._lock = lock or asyncio.Lock()

    async def aget_tuple(self, config: RunnableConfig) -> CheckpointTuple | None:
        async with self._lock:
            thread_id = str(config["configurable"]["thread_id"])
            checkpoint_ns = str(config["configurable"].get("checkpoint_ns", ""))
            checkpoint_id = get_checkpoint_id(config)

            stmt = select(AgentCheckpoint).where(
                AgentCheckpoint.thread_id == thread_id,
                AgentCheckpoint.checkpoint_ns == checkpoint_ns,
            )
            if checkpoint_id:
                stmt = stmt.where(AgentCheckpoint.checkpoint_id == checkpoint_id)
            else:
                stmt = stmt.order_by(AgentCheckpoint.checkpoint_id.desc()).limit(1)

            row = (await self._session.execute(stmt)).scalar_one_or_none()
            if row is None:
                return None
            return self._row_to_tuple(row)

    async def aput(
        self,
        config: RunnableConfig,
        checkpoint: Checkpoint,
        metadata: CheckpointMetadata,
        new_versions: ChannelVersions,
    ) -> RunnableConfig:
        del new_versions
        async with self._lock:
            thread_id = str(config["configurable"]["thread_id"])
            checkpoint_ns = str(config["configurable"].get("checkpoint_ns", ""))
            parent_id = config["configurable"].get("checkpoint_id")

            ckpt_type, ckpt_bytes = self.serde.dumps_typed(checkpoint)
            meta_type, meta_bytes = self.serde.dumps_typed(
                get_checkpoint_metadata(config, metadata)
            )

            stmt = select(AgentCheckpoint).where(
                AgentCheckpoint.thread_id == thread_id,
                AgentCheckpoint.checkpoint_ns == checkpoint_ns,
                AgentCheckpoint.checkpoint_id == checkpoint["id"],
            )
            existing = (await self._session.execute(stmt)).scalar_one_or_none()
            meta_payload: dict[str, Any] = {
                "ckpt_type": ckpt_type,
                "meta_type": meta_type,
                "meta_b64": base64.b64encode(meta_bytes).decode("ascii"),
                "writes": [],
            }

            if existing is None:
                row = AgentCheckpoint(
                    thread_id=thread_id,
                    checkpoint_ns=checkpoint_ns,
                    checkpoint_id=checkpoint["id"],
                    parent_checkpoint_id=str(parent_id) if parent_id else None,
                    checkpoint_blob=ckpt_bytes,
                    metadata_json=meta_payload,
                )
                self._session.add(row)
            else:
                existing.checkpoint_blob = ckpt_bytes
                existing.metadata_json = meta_payload
            await self._session.flush()

            return {
                "configurable": {
                    "thread_id": thread_id,
                    "checkpoint_ns": checkpoint_ns,
                    "checkpoint_id": checkpoint["id"],
                }
            }

    async def aput_writes(
        self,
        config: RunnableConfig,
        writes: Sequence[tuple[str, Any]],
        task_id: str,
        task_path: str = "",
    ) -> None:
        del task_path
        async with self._lock:
            thread_id = str(config["configurable"]["thread_id"])
            checkpoint_ns = str(config["configurable"].get("checkpoint_ns", ""))
            checkpoint_id = get_checkpoint_id(config)
            if not checkpoint_id:
                return

            stmt = select(AgentCheckpoint).where(
                AgentCheckpoint.thread_id == thread_id,
                AgentCheckpoint.checkpoint_ns == checkpoint_ns,
                AgentCheckpoint.checkpoint_id == checkpoint_id,
            )
            row = (await self._session.execute(stmt)).scalar_one_or_none()
            if row is None:
                return

            serialized_writes = list(row.metadata_json.get("writes", []))
            for channel, value in writes:
                v_type, v_bytes = self.serde.dumps_typed(value)
                serialized_writes.append(
                    {
                        "task_id": task_id,
                        "channel": channel,
                        "v_type": v_type,
                        "v_b64": base64.b64encode(v_bytes).decode("ascii"),
                    }
                )
            row.metadata_json = {**row.metadata_json, "writes": serialized_writes}
            await self._session.flush()

    async def alist(
        self,
        config: RunnableConfig | None,
        *,
        filter: dict[str, Any] | None = None,
        before: RunnableConfig | None = None,
        limit: int | None = None,
    ) -> AsyncIterator[CheckpointTuple]:
        del filter, before
        async with self._lock:
            stmt = select(AgentCheckpoint)
            if config is not None:
                thread_id = str(config["configurable"]["thread_id"])
                stmt = stmt.where(AgentCheckpoint.thread_id == thread_id)
            stmt = stmt.order_by(AgentCheckpoint.checkpoint_id.desc())
            if limit:
                stmt = stmt.limit(limit)
            rows = (await self._session.execute(stmt)).scalars().all()
            tuples = [self._row_to_tuple(row) for row in rows]
        for tup in tuples:
            yield tup

    def get_tuple(self, config: RunnableConfig) -> CheckpointTuple | None:
        del config
        return None

    def list(
        self,
        config: RunnableConfig | None,
        *,
        filter: dict[str, Any] | None = None,
        before: RunnableConfig | None = None,
        limit: int | None = None,
    ) -> Iterator[CheckpointTuple]:
        del config, filter, before, limit
        return iter(())

    def put(
        self,
        config: RunnableConfig,
        checkpoint: Checkpoint,
        metadata: CheckpointMetadata,
        new_versions: ChannelVersions,
    ) -> RunnableConfig:
        del checkpoint, metadata, new_versions
        return config

    def put_writes(
        self,
        config: RunnableConfig,
        writes: Sequence[tuple[str, Any]],
        task_id: str,
        task_path: str = "",
    ) -> None:
        del config, writes, task_id, task_path

    def _row_to_tuple(self, row: AgentCheckpoint) -> CheckpointTuple:
        meta = row.metadata_json
        ckpt_type = str(meta.get("ckpt_type", "msgpack"))
        checkpoint: Checkpoint = self.serde.loads_typed((ckpt_type, row.checkpoint_blob))

        meta_type = str(meta.get("meta_type", "msgpack"))
        meta_bytes = base64.b64decode(str(meta.get("meta_b64", "")))
        checkpoint_meta: CheckpointMetadata = (
            self.serde.loads_typed((meta_type, meta_bytes)) if meta_bytes else {}
        )

        pending_writes = [
            (
                str(w["task_id"]),
                str(w["channel"]),
                self.serde.loads_typed((str(w["v_type"]), base64.b64decode(str(w["v_b64"])))),
            )
            for w in meta.get("writes", [])
        ]

        return CheckpointTuple(
            config={
                "configurable": {
                    "thread_id": row.thread_id,
                    "checkpoint_ns": row.checkpoint_ns,
                    "checkpoint_id": row.checkpoint_id,
                }
            },
            checkpoint=checkpoint,
            metadata=checkpoint_meta,
            pending_writes=pending_writes,
            parent_config=(
                {
                    "configurable": {
                        "thread_id": row.thread_id,
                        "checkpoint_ns": row.checkpoint_ns,
                        "checkpoint_id": row.parent_checkpoint_id,
                    }
                }
                if row.parent_checkpoint_id
                else None
            ),
        )
