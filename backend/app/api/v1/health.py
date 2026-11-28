"""Liveness and readiness endpoints."""

import asyncio
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, Response, status
from pydantic import BaseModel

from app.core.config import Settings, get_settings
from app.db.session import check_db_connection
from app.infrastructure.redis_client import check_redis_connection
from app.infrastructure.storage import check_storage_connection

router = APIRouter(tags=["health"])


class LivenessResponse(BaseModel):
    status: Literal["ok"]
    service: str
    environment: str


class DependencyStatus(BaseModel):
    status: Literal["ok", "error"]
    detail: str


class ReadinessResponse(BaseModel):
    status: Literal["ready", "degraded"]
    dependencies: dict[str, DependencyStatus]


@router.get("/healthz", response_model=LivenessResponse)
async def healthz(settings: Annotated[Settings, Depends(get_settings)]) -> LivenessResponse:
    """Liveness probe indicating the API process is running."""
    return LivenessResponse(
        status="ok",
        service=settings.app_name,
        environment=settings.app_env,
    )


@router.get("/readyz", response_model=ReadinessResponse)
async def readyz(response: Response) -> ReadinessResponse:
    """Readiness probe verifying PostgreSQL, Redis, and MinIO/S3 connectivity."""
    db_res, redis_res, storage_res = await asyncio.gather(
        check_db_connection(),
        check_redis_connection(),
        check_storage_connection(),
    )
    checks = {
        "postgres": db_res,
        "redis": redis_res,
        "storage": storage_res,
    }
    dependencies = {
        name: DependencyStatus(status="ok" if ok else "error", detail=detail)
        for name, (ok, detail) in checks.items()
    }
    all_ok = all(ok for ok, _ in checks.values())
    if not all_ok:
        response.status_code = status.HTTP_503_SERVICE_UNAVAILABLE
    return ReadinessResponse(
        status="ready" if all_ok else "degraded",
        dependencies=dependencies,
    )
