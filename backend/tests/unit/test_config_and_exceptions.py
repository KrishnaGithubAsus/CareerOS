"""Unit tests for configuration and centralized exception handling."""

from fastapi import FastAPI
from httpx import ASGITransport, AsyncClient

from app.core.config import Settings
from app.core.exceptions import NotFoundError, register_exception_handlers


def test_settings_defaults() -> None:
    settings = Settings(app_env="test")
    assert settings.app_name == "CareerOS"
    assert settings.api_v1_prefix == "/api/v1"
    assert settings.llm_provider in {"openai", "gemini"}


async def test_domain_error_envelope() -> None:
    app = FastAPI()
    register_exception_handlers(app)

    @app.get("/missing")
    async def missing() -> None:
        raise NotFoundError("Job not found", details={"job_id": "123"})

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        resp = await client.get("/missing")

    assert resp.status_code == 404
    body = resp.json()
    assert body["error"]["code"] == "RESOURCE_NOT_FOUND"
    assert body["error"]["message"] == "Job not found"
    assert body["error"]["details"] == {"job_id": "123"}
