"""API tests for health, readiness, request IDs, and system info endpoints."""

from unittest.mock import AsyncMock, patch

from httpx import AsyncClient


async def test_healthz_returns_ok(async_client: AsyncClient) -> None:
    response = await async_client.get("/healthz")
    assert response.status_code == 200
    assert "X-Request-ID" in response.headers
    payload = response.json()
    assert payload["status"] == "ok"
    assert payload["service"] == "CareerOS"
    assert payload["environment"] == "test"


async def test_api_info(async_client: AsyncClient) -> None:
    response = await async_client.get("/api/v1/info", headers={"X-Request-ID": "req_custom_1"})
    assert response.status_code == 200
    assert response.headers["X-Request-ID"] == "req_custom_1"
    assert response.json() == {"api_version": "v1", "platform": "CareerOS"}


async def test_readyz_all_healthy(async_client: AsyncClient) -> None:
    with (
        patch("app.api.v1.health.check_db_connection", new=AsyncMock(return_value=(True, "ok"))),
        patch("app.api.v1.health.check_redis_connection", new=AsyncMock(return_value=(True, "ok"))),
        patch(
            "app.api.v1.health.check_storage_connection",
            new=AsyncMock(return_value=(True, "ok")),
        ),
    ):
        response = await async_client.get("/readyz")

    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "ready"
    assert data["dependencies"]["postgres"]["status"] == "ok"
    assert data["dependencies"]["redis"]["status"] == "ok"
    assert data["dependencies"]["storage"]["status"] == "ok"


async def test_readyz_degraded_returns_503(async_client: AsyncClient) -> None:
    with (
        patch("app.api.v1.health.check_db_connection", new=AsyncMock(return_value=(True, "ok"))),
        patch(
            "app.api.v1.health.check_redis_connection",
            new=AsyncMock(return_value=(False, "connection refused")),
        ),
        patch(
            "app.api.v1.health.check_storage_connection",
            new=AsyncMock(return_value=(True, "ok")),
        ),
    ):
        response = await async_client.get("/readyz")

    assert response.status_code == 503
    data = response.json()
    assert data["status"] == "degraded"
    assert data["dependencies"]["redis"]["status"] == "error"
    assert data["dependencies"]["redis"]["detail"] == "connection refused"
