"""Security utilities: Argon2 password hashing and JWT token creation/verification."""

from datetime import UTC, datetime, timedelta
from typing import Any, Literal

import jwt
from pwdlib import PasswordHash

from app.core.config import Settings
from app.core.exceptions import UnauthorizedError

_password_hash = PasswordHash.recommended()


def hash_password(password: str) -> str:
    """Hash a plaintext password using Argon2."""
    return _password_hash.hash(password)


def verify_password(plain_password: str, hashed_password: str) -> bool:
    """Verify a plaintext password against a stored Argon2 hash."""
    return _password_hash.verify(plain_password, hashed_password)


def create_token(
    subject: str,
    token_type: Literal["access", "refresh"],
    settings: Settings,
    expires_delta: timedelta,
) -> str:
    """Create a signed JWT token."""
    now = datetime.now(UTC)
    payload: dict[str, Any] = {
        "sub": subject,
        "type": token_type,
        "iat": int(now.timestamp()),
        "exp": int(now.timestamp() + expires_delta.total_seconds()),
    }
    return jwt.encode(payload, settings.jwt_secret_key, algorithm=settings.jwt_algorithm)


def create_access_token(subject: str, settings: Settings) -> str:
    """Create a short-lived access JWT."""
    return create_token(
        subject=subject,
        token_type="access",
        settings=settings,
        expires_delta=timedelta(minutes=settings.access_token_expire_minutes),
    )


def create_refresh_token(subject: str, settings: Settings) -> str:
    """Create a longer-lived refresh JWT."""
    return create_token(
        subject=subject,
        token_type="refresh",
        settings=settings,
        expires_delta=timedelta(days=settings.refresh_token_expire_days),
    )


def decode_token(
    token: str,
    settings: Settings,
    expected_type: Literal["access", "refresh"] = "access",
) -> dict[str, Any]:
    """Decode and validate a JWT token and its expected token type."""
    try:
        payload = jwt.decode(
            token,
            settings.jwt_secret_key,
            algorithms=[settings.jwt_algorithm],
        )
    except jwt.PyJWTError as exc:
        raise UnauthorizedError("Invalid or expired authentication token.") from exc

    if payload.get("type") != expected_type or not payload.get("sub"):
        raise UnauthorizedError("Invalid token type or subject.")
    return dict(payload)
