"""Phase 5 security, auth guard, rate-limit, and production settings tests."""

import pytest
from httpx import ASGITransport, AsyncClient
from pydantic import ValidationError

from app.core.config import Settings
from app.main import create_app


def test_production_rejects_insecure_jwt_secret() -> None:
    with pytest.raises(ValidationError):
        Settings(
            app_env="production",
            jwt_secret_key="change-me-in-local-env-minimum-32-chars-secret",
        )

    prod = Settings(
        app_env="production",
        jwt_secret_key="a-real-cryptographic-secret-with-more-than-thirty-two-bytes",
    )
    assert prod.app_env == "production"


@pytest.mark.parametrize(
    ("method", "path"),
    [
        ("GET", "/api/v1/auth/me"),
        ("GET", "/api/v1/candidates/me"),
        ("GET", "/api/v1/resumes"),
        ("GET", "/api/v1/jobs/saved"),
        ("POST", "/api/v1/recommendations/generate"),
        ("GET", "/api/v1/memory/preferences"),
        ("GET", "/api/v1/agent/conversations"),
        ("GET", "/api/v1/tailoring"),
        ("GET", "/api/v1/evaluation/agent-metrics"),
    ],
)
async def test_protected_endpoints_require_authentication(
    async_client: AsyncClient,
    method: str,
    path: str,
) -> None:
    resp = await async_client.request(method, path)
    assert resp.status_code == 401
    assert resp.headers["X-Content-Type-Options"] == "nosniff"
    assert resp.headers["X-Frame-Options"] == "DENY"


async def test_rate_limiter_enforces_429_and_preserves_healthz() -> None:
    limited_settings = Settings(
        app_env="test",
        rate_limit_enabled=True,
        rate_limit_requests_per_minute=2,
        otel_enabled=False,
        langfuse_enabled=False,
    )
    app = create_app(settings_override=limited_settings)
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        assert (await client.get("/api/v1/info")).status_code == 200
        assert (await client.get("/api/v1/info")).status_code == 200
        blocked = await client.get("/api/v1/info")
        assert blocked.status_code == 429
        assert blocked.json()["error"]["code"] == "RATE_LIMIT_EXCEEDED"
        assert "Retry-After" in blocked.headers
        # Liveness probe stays exempt
        assert (await client.get("/healthz")).status_code == 200
