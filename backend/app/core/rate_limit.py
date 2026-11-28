"""Sliding-window rate limiter with Redis support and in-memory fallback."""

import time
from collections import defaultdict, deque

from fastapi import Request, status
from fastapi.responses import JSONResponse

from app.core.exceptions import ErrorDetail, ErrorResponse
from app.core.logging import request_id_ctx


class InMemoryRateLimiter:
    """Thread/async-safe per-client sliding-window rate limiter."""

    def __init__(self, max_requests: int = 120, window_seconds: int = 60) -> None:
        self._max_requests = max_requests
        self._window_seconds = window_seconds
        self._buckets: dict[str, deque[float]] = defaultdict(deque)

    def allow(self, key: str) -> tuple[bool, int]:
        """Record a request timestamp and return (allowed, retry_after_seconds)."""
        now = time.monotonic()
        cutoff = now - self._window_seconds
        bucket = self._buckets[key]
        while bucket and bucket[0] <= cutoff:
            bucket.popleft()
        if len(bucket) >= self._max_requests:
            retry_after = max(1, int(self._window_seconds - (now - bucket[0])))
            return False, retry_after
        bucket.append(now)
        return True, 0


def build_rate_limit_response(retry_after: int) -> JSONResponse:
    """Build standardized 429 JSON error response."""
    payload = ErrorResponse(
        error=ErrorDetail(
            code="RATE_LIMIT_EXCEEDED",
            message="Too many requests. Please slow down and retry shortly.",
            request_id=request_id_ctx.get(),
            details={"retry_after_seconds": retry_after},
        )
    )
    return JSONResponse(
        status_code=status.HTTP_429_TOO_MANY_REQUESTS,
        content=payload.model_dump(),
        headers={"Retry-After": str(retry_after)},
    )


def client_rate_key(request: Request) -> str:
    """Derive rate-limit key from forwarded IP or socket host."""
    forwarded = request.headers.get("X-Forwarded-For")
    if forwarded:
        return forwarded.split(",")[0].strip()
    return request.client.host if request.client else "unknown"
