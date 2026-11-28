"""Job ingestion Pydantic schemas."""

from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field


class SyncSourceRequest(BaseModel):
    board_token: str | None = Field(
        default=None,
        description="Board/company slug required for greenhouse or lever connectors.",
    )
    query: str | None = Field(default=None, max_length=120)
    limit: int = Field(default=50, ge=1, le=200)


class JobIngestionRunResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    source: str
    status: Literal["running", "completed", "failed"] | str
    items_fetched: int
    items_created: int
    items_updated: int
    items_skipped: int
    error_message: str | None = None
    started_at: datetime
    finished_at: datetime | None = None
