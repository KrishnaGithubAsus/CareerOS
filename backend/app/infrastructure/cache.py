"""Resilient Redis JSON cache helper with graceful no-op fallback."""

import json
from typing import Any

from app.core.logging import get_logger
from app.infrastructure.redis_client import get_redis_client

logger = get_logger(__name__)


async def cache_get_json(key: str) -> dict[str, Any] | None:
    """Fetch JSON object from Redis; returns None on miss or connection error."""
    client = get_redis_client()
    try:
        raw = await client.get(key)
        if not raw:
            return None
        parsed = json.loads(raw)
        return parsed if isinstance(parsed, dict) else None
    except Exception as exc:
        logger.debug("redis_cache_get_skipped", key=key, error=str(exc))
        return None
    finally:
        await client.aclose()


async def cache_set_json(key: str, payload: dict[str, Any], ttl_seconds: int = 120) -> None:
    """Store JSON object in Redis with TTL; fails silently if Redis is unavailable."""
    client = get_redis_client()
    try:
        await client.set(key, json.dumps(payload), ex=ttl_seconds)
    except Exception as exc:
        logger.debug("redis_cache_set_skipped", key=key, error=str(exc))
    finally:
        await client.aclose()
