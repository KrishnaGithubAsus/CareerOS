"""S3-compatible object storage service (MinIO locally, AWS S3 in production)."""

import asyncio
from functools import lru_cache
from typing import Any, Protocol

import boto3
from botocore.config import Config
from botocore.exceptions import ClientError

from app.core.config import Settings, get_settings


class S3ClientProtocol(Protocol):
    """Minimal S3 client interface used by StorageService."""

    def head_bucket(self, *, Bucket: str) -> Any: ...
    def create_bucket(self, *, Bucket: str) -> Any: ...
    def put_object(self, *, Bucket: str, Key: str, Body: bytes, ContentType: str) -> Any: ...
    def get_object(self, *, Bucket: str, Key: str) -> dict[str, Any]: ...
    def list_buckets(self) -> Any: ...


class StorageService:
    """Thin S3-compatible object storage abstraction."""

    def __init__(self, client: S3ClientProtocol, bucket_name: str) -> None:
        self._client = client
        self._bucket_name = bucket_name

    def ensure_bucket_exists(self) -> None:
        """Create the configured bucket if it does not already exist."""
        try:
            self._client.head_bucket(Bucket=self._bucket_name)
        except ClientError:
            self._client.create_bucket(Bucket=self._bucket_name)

    def upload_bytes(self, key: str, data: bytes, content_type: str) -> str:
        """Upload raw bytes to object storage and return the storage key."""
        self.ensure_bucket_exists()
        self._client.put_object(
            Bucket=self._bucket_name,
            Key=key,
            Body=data,
            ContentType=content_type,
        )
        return key

    def download_bytes(self, key: str) -> bytes:
        """Download object bytes by key."""
        response = self._client.get_object(Bucket=self._bucket_name, Key=key)
        body = response["Body"].read()
        return bytes(body)

    def health_check(self) -> tuple[bool, str]:
        """Check connectivity to the S3/MinIO endpoint."""
        try:
            self._client.list_buckets()
            return True, "ok"
        except Exception as exc:
            return False, str(exc)


@lru_cache
def get_storage_service() -> StorageService:
    """Return a cached StorageService bound to application settings."""
    settings: Settings = get_settings()
    client = boto3.client(
        "s3",
        endpoint_url=settings.s3_endpoint_url,
        aws_access_key_id=settings.s3_access_key_id,
        aws_secret_access_key=settings.s3_secret_access_key,
        region_name=settings.s3_region,
        config=Config(connect_timeout=2, read_timeout=5, retries={"max_attempts": 1}),
    )
    return StorageService(client=client, bucket_name=settings.s3_bucket_name)


async def check_storage_connection() -> tuple[bool, str]:
    """Run S3/MinIO connectivity check off the event loop."""
    service = get_storage_service()
    return await asyncio.to_thread(service.health_check)
