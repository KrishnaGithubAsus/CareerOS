"""Shared pytest fixtures for CareerOS backend tests."""

from collections.abc import AsyncIterator
from typing import Any

import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy.ext.asyncio import (
    AsyncEngine,
    AsyncSession,
    async_sessionmaker,
    create_async_engine,
)
from sqlalchemy.pool import StaticPool

from app.core.config import Settings
from app.db import models as _models  # noqa: F401
from app.db.base import Base
from app.db.session import get_async_db
from app.infrastructure.storage import StorageService, get_storage_service
from app.main import create_app


class InMemoryS3Client:
    """In-memory S3-compatible mock client for isolated storage tests."""

    def __init__(self) -> None:
        self.buckets: set[str] = set()
        self.objects: dict[tuple[str, str], bytes] = {}

    def head_bucket(self, *, Bucket: str) -> dict[str, Any]:
        if Bucket not in self.buckets:
            from botocore.exceptions import ClientError

            raise ClientError({"Error": {"Code": "404", "Message": "Not Found"}}, "HeadBucket")
        return {}

    def create_bucket(self, *, Bucket: str) -> dict[str, Any]:
        self.buckets.add(Bucket)
        return {}

    def put_object(self, *, Bucket: str, Key: str, Body: bytes, ContentType: str) -> dict[str, Any]:
        self.objects[(Bucket, Key)] = Body
        return {"ETag": "mock"}

    def get_object(self, *, Bucket: str, Key: str) -> dict[str, Any]:
        import io

        return {"Body": io.BytesIO(self.objects[(Bucket, Key)])}

    def list_buckets(self) -> dict[str, Any]:
        return {"Buckets": [{"Name": b} for b in self.buckets]}


@pytest.fixture
def test_settings() -> Settings:
    """Provide isolated test settings without external LLM keys."""
    return Settings(
        app_env="test",
        debug=True,
        otel_enabled=False,
        langfuse_enabled=False,
        jwt_secret_key="test-secret-key-at-least-32-characters-long",
        llm_provider="openai",
        openai_api_key=None,
        gemini_api_key=None,
        groq_api_key=None,
    )


@pytest.fixture
async def db_engine() -> AsyncIterator[AsyncEngine]:
    """Create an isolated in-memory SQLite async engine for unit/API tests."""
    engine = create_async_engine(
        "sqlite+aiosqlite:///:memory:",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    yield engine
    await engine.dispose()


@pytest.fixture
def memory_storage() -> StorageService:
    """Provide an in-memory StorageService."""
    return StorageService(client=InMemoryS3Client(), bucket_name="test-resumes")


@pytest.fixture
async def async_client(
    test_settings: Settings,
    db_engine: AsyncEngine,
    memory_storage: StorageService,
) -> AsyncIterator[AsyncClient]:
    """Provide an async HTTP test client wired to test DB and storage."""
    session_factory = async_sessionmaker(
        bind=db_engine,
        class_=AsyncSession,
        expire_on_commit=False,
        autoflush=False,
    )

    async def override_db() -> AsyncIterator[AsyncSession]:
        async with session_factory() as session:
            yield session

    app = create_app(settings_override=test_settings)
    app.dependency_overrides[get_async_db] = override_db
    app.dependency_overrides[get_storage_service] = lambda: memory_storage

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://testserver") as client:
        yield client
