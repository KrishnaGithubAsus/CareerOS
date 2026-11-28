"""OpenTelemetry initialization for FastAPI application observability."""

from fastapi import FastAPI
from opentelemetry import trace
from opentelemetry.instrumentation.fastapi import FastAPIInstrumentor
from opentelemetry.sdk.resources import Resource
from opentelemetry.sdk.trace import TracerProvider

from app.core.config import Settings
from app.core.logging import get_logger

logger = get_logger(__name__)


def configure_telemetry(app: FastAPI, settings: Settings) -> None:
    """Initialize OpenTelemetry tracing when enabled via settings."""
    if not settings.otel_enabled:
        return

    resource = Resource.create(
        {
            "service.name": settings.app_name.lower(),
            "deployment.environment": settings.app_env,
        }
    )
    provider = TracerProvider(resource=resource)
    trace.set_tracer_provider(provider)
    FastAPIInstrumentor.instrument_app(app, tracer_provider=provider)
    logger.info("opentelemetry_configured", endpoint=settings.otel_exporter_otlp_endpoint)
