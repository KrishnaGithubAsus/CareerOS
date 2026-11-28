"""Authentication domain service."""

from uuid import UUID

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings
from app.core.exceptions import ConflictError, UnauthorizedError
from app.core.security import (
    create_access_token,
    create_refresh_token,
    decode_token,
    hash_password,
    verify_password,
)
from app.modules.auth.models import User
from app.modules.auth.repository import UserRepository
from app.modules.auth.schemas import LoginRequest, RegisterRequest, TokenResponse
from app.modules.candidates.repository import CandidateRepository


class AuthService:
    """Handles user registration, login, and token rotation."""

    def __init__(self, session: AsyncSession, settings: Settings) -> None:
        self._session = session
        self._settings = settings
        self._users = UserRepository(session)
        self._candidates = CandidateRepository(session)

    async def register(self, payload: RegisterRequest) -> User:
        existing = await self._users.get_by_email(payload.email)
        if existing is not None:
            raise ConflictError("An account with this email already exists.")

        user = await self._users.create(
            email=payload.email,
            hashed_password=hash_password(payload.password),
            full_name=payload.full_name,
        )
        await self._candidates.create_for_user(user.id)
        await self._session.commit()
        await self._session.refresh(user)
        return user

    async def login(self, payload: LoginRequest) -> TokenResponse:
        user = await self._users.get_by_email(payload.email)
        if user is None or not verify_password(payload.password, user.hashed_password):
            raise UnauthorizedError("Invalid email or password.")
        if not user.is_active:
            raise UnauthorizedError("User account is inactive.")

        return self._issue_tokens(user.id)

    async def refresh(self, refresh_token: str) -> TokenResponse:
        claims = decode_token(refresh_token, self._settings, expected_type="refresh")
        try:
            user_id = UUID(str(claims["sub"]))
        except ValueError as exc:
            raise UnauthorizedError("Malformed token subject.") from exc

        user = await self._users.get_by_id(user_id)
        if user is None or not user.is_active:
            raise UnauthorizedError("User account not found or inactive.")
        return self._issue_tokens(user.id)

    def _issue_tokens(self, user_id: UUID) -> TokenResponse:
        subject = str(user_id)
        return TokenResponse(
            access_token=create_access_token(subject, self._settings),
            refresh_token=create_refresh_token(subject, self._settings),
        )
