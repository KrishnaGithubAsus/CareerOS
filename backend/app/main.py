"""FastAPI application factory, middleware, and lifespan wiring."""

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from uuid import uuid4

from fastapi import FastAPI, Request, Response
from fastapi.middleware.cors import CORSMiddleware

from app.api.v1.health import router as health_router
from app.api.v1.router import api_v1_router
from app.core.config import Settings, get_settings
from app.core.exceptions import register_exception_handlers
from app.core.logging import configure_logging, get_logger, request_id_ctx
from app.core.rate_limit import (
    InMemoryRateLimiter,
    build_rate_limit_response,
    client_rate_key,
)
from app.core.telemetry import configure_telemetry

logger = get_logger(__name__)


@asynccontextmanager
async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
    """Startup and shutdown hooks."""
    settings = get_settings()
    logger.info("careeros_starting", env=settings.app_env)
    yield
    logger.info("careeros_shutting_down")


def create_app(settings_override: Settings | None = None) -> FastAPI:
    """Create and configure the FastAPI application instance."""
    settings = settings_override or get_settings()
    configure_logging(debug=settings.debug)

    app = FastAPI(
        title=settings.app_name,
        version="0.1.0",
        description="Modular AI Career Discovery, Recommendation, and Agent Platform",
        lifespan=lifespan,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    rate_limiter = InMemoryRateLimiter(
        max_requests=settings.rate_limit_requests_per_minute,
        window_seconds=60,
    )

    @app.middleware("http")
    async def attach_request_id_and_security(request: Request, call_next: object) -> Response:
        req_id = request.headers.get("X-Request-ID") or f"req_{uuid4().hex[:12]}"
        token = request_id_ctx.set(req_id)
        try:
            if settings.rate_limit_enabled and request.url.path not in {"/healthz", "/readyz"}:
                allowed, retry_after = rate_limiter.allow(client_rate_key(request))
                if not allowed:
                    resp = build_rate_limit_response(retry_after)
                    resp.headers["X-Request-ID"] = req_id
                    return resp

            response: Response = await call_next(request)  # type: ignore[operator]
            response.headers["X-Request-ID"] = req_id
            response.headers["X-Content-Type-Options"] = "nosniff"
            response.headers["X-Frame-Options"] = "DENY"
            response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
            return response
        finally:
            request_id_ctx.reset(token)

    register_exception_handlers(app)
    configure_telemetry(app, settings)

    if settings_override is not None:
        app.dependency_overrides[get_settings] = lambda: settings_override

    app.include_router(health_router)
    app.include_router(api_v1_router, prefix=settings.api_v1_prefix)

    return app


app = create_app()
