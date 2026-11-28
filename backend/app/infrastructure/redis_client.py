"""Async Redis client and readiness probe."""

from redis.asyncio import Redis

from app.core.config import get_settings


def get_redis_client() -> Redis:
    """Create a Redis async client using configured URL."""
    settings = get_settings()
    return Redis.from_url(settings.redis_url, decode_responses=True, socket_timeout=2.0)


async def check_redis_connection() -> tuple[bool, str]:
    """Verify Redis connectivity for readiness probes."""
    client = get_redis_client()
    try:
        pong = await client.ping()
        return (True, "ok") if pong else (False, "unexpected ping response")
    except Exception as exc:
        return False, str(exc)
    finally:
        await client.aclose()
