"""LLM observability wrapper for Langfuse tracing and OpenTelemetry spans."""

from collections.abc import Iterator
from contextlib import contextmanager
from typing import Any

from opentelemetry import trace

from app.core.config import Settings
from app.core.logging import get_logger

logger = get_logger(__name__)
_tracer = trace.get_tracer("careeros.ai")


class LangfuseTracer:
    """Optional Langfuse trace recorder with safe no-op fallback when disabled."""

    def __init__(self, settings: Settings) -> None:
        self._enabled = bool(
            settings.langfuse_enabled
            and settings.langfuse_public_key
            and settings.langfuse_secret_key
        )
        self._client: Any = None
        if self._enabled:
            try:
                from langfuse import Langfuse

                self._client = Langfuse(
                    public_key=settings.langfuse_public_key,
                    secret_key=settings.langfuse_secret_key,
                    host=settings.langfuse_host,
                )
            except Exception as exc:
                logger.warning("langfuse_init_failed", error=str(exc))
                self._enabled = False

    def record_trace(
        self,
        *,
        trace_id: str,
        name: str,
        user_id: str,
        input_payload: dict[str, Any],
        output_payload: dict[str, Any],
        metadata: dict[str, Any] | None = None,
    ) -> None:
        """Send trace metadata to Langfuse if enabled; never raises into caller."""
        if not self._enabled or self._client is None:
            return
        try:
            self._client.trace(
                id=trace_id,
                name=name,
                user_id=user_id,
                input=input_payload,
                output=output_payload,
                metadata=metadata or {},
            )
            self._client.flush()
        except Exception as exc:
            logger.warning("langfuse_record_failed", trace_id=trace_id, error=str(exc))


@contextmanager
def ai_span(name: str, attributes: dict[str, Any] | None = None) -> Iterator[Any]:
    """OpenTelemetry span context manager for AI operations."""
    with _tracer.start_as_current_span(name) as span:
        if attributes:
            for k, v in attributes.items():
                span.set_attribute(k, str(v))
        yield span
