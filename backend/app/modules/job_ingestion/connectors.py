"""Permitted public job API connectors and CSV parser (no unauthorized scraping)."""

import csv
import io
from datetime import UTC, datetime
from typing import Any

import httpx

from app.core.exceptions import DomainValidationError, ExternalServiceError
from app.modules.job_ingestion.normalizer import normalize_job_record
from app.modules.jobs.schemas import JobCreateNormalized


def _parse_iso_datetime(value: str | None) -> datetime | None:
    if not value:
        return None
    try:
        dt = datetime.fromisoformat(value.replace("Z", "+00:00"))
        return dt if dt.tzinfo else dt.replace(tzinfo=UTC)
    except ValueError:
        return None


async def fetch_remotive_jobs(
    *,
    query: str | None = None,
    limit: int = 50,
    timeout: float = 15.0,
) -> list[JobCreateNormalized]:
    """Fetch remote jobs from Remotive's official public JSON API."""
    params: dict[str, Any] = {"limit": limit}
    if query:
        params["search"] = query

    try:
        async with httpx.AsyncClient(timeout=timeout) as client:
            resp = await client.get("https://remotive.com/api/remote-jobs", params=params)
            resp.raise_for_status()
            payload = resp.json()
    except httpx.HTTPError as exc:
        raise ExternalServiceError(
            "Failed to fetch jobs from Remotive API.",
            details=str(exc),
        ) from exc

    jobs: list[JobCreateNormalized] = []
    for item in payload.get("jobs", [])[:limit]:
        jobs.append(
            normalize_job_record(
                source="remotive",
                external_id=str(item["id"]),
                title=item.get("title") or "Untitled Role",
                company=item.get("company_name") or "Unknown Company",
                description_raw=item.get("description") or "",
                location=item.get("candidate_required_location") or "Remote",
                remote_hint="remote",
                employment_hint=item.get("job_type"),
                salary_hint=item.get("salary"),
                tags=item.get("tags") or [],
                apply_url=item.get("url"),
                posted_at=_parse_iso_datetime(item.get("publication_date")),
            )
        )
    return jobs


async def fetch_greenhouse_jobs(
    *,
    board_token: str,
    limit: int = 50,
    timeout: float = 15.0,
) -> list[JobCreateNormalized]:
    """Fetch postings from Greenhouse's official public Job Board API."""
    if not board_token.strip():
        raise DomainValidationError("board_token is required for Greenhouse connector.")
    url = f"https://boards-api.greenhouse.io/v1/boards/{board_token.strip()}/jobs"
    try:
        async with httpx.AsyncClient(timeout=timeout) as client:
            resp = await client.get(url, params={"content": "true"})
            resp.raise_for_status()
            payload = resp.json()
    except httpx.HTTPError as exc:
        raise ExternalServiceError(
            f"Failed to fetch jobs from Greenhouse board '{board_token}'.",
            details=str(exc),
        ) from exc

    jobs: list[JobCreateNormalized] = []
    for item in payload.get("jobs", [])[:limit]:
        loc = (item.get("location") or {}).get("name")
        jobs.append(
            normalize_job_record(
                source=f"greenhouse:{board_token.strip()}",
                external_id=str(item["id"]),
                title=item.get("title") or "Untitled Role",
                company=board_token.strip(),
                description_raw=item.get("content") or "",
                location=loc,
                apply_url=item.get("absolute_url"),
                posted_at=_parse_iso_datetime(item.get("updated_at")),
            )
        )
    return jobs


async def fetch_lever_jobs(
    *,
    company_slug: str,
    limit: int = 50,
    timeout: float = 15.0,
) -> list[JobCreateNormalized]:
    """Fetch postings from Lever's official public Postings API."""
    if not company_slug.strip():
        raise DomainValidationError("board_token (company slug) is required for Lever connector.")
    url = f"https://api.lever.co/v0/postings/{company_slug.strip()}"
    try:
        async with httpx.AsyncClient(timeout=timeout) as client:
            resp = await client.get(url, params={"mode": "json"})
            resp.raise_for_status()
            items = resp.json()
    except httpx.HTTPError as exc:
        raise ExternalServiceError(
            f"Failed to fetch jobs from Lever company '{company_slug}'.",
            details=str(exc),
        ) from exc

    jobs: list[JobCreateNormalized] = []
    for item in (items if isinstance(items, list) else [])[:limit]:
        categories = item.get("categories") or {}
        created_ms = item.get("createdAt")
        posted_at = (
            datetime.fromtimestamp(created_ms / 1000.0, tz=UTC)
            if isinstance(created_ms, (int, float))
            else None
        )
        jobs.append(
            normalize_job_record(
                source=f"lever:{company_slug.strip()}",
                external_id=str(item["id"]),
                title=item.get("text") or "Untitled Role",
                company=company_slug.strip(),
                description_raw=item.get("descriptionPlain") or item.get("description") or "",
                location=categories.get("location"),
                employment_hint=categories.get("commitment"),
                apply_url=item.get("hostedUrl"),
                posted_at=posted_at,
            )
        )
    return jobs


def parse_jobs_csv(csv_bytes: bytes) -> list[JobCreateNormalized]:
    """Parse normalized job postings from a UTF-8 CSV upload."""
    try:
        text = csv_bytes.decode("utf-8-sig")
    except UnicodeDecodeError as exc:
        raise DomainValidationError("CSV file must be UTF-8 encoded.") from exc

    reader = csv.DictReader(io.StringIO(text))
    if not reader.fieldnames:
        raise DomainValidationError("CSV file is empty or missing header row.")

    required_cols = {"title", "company", "description"}
    normalized_headers = {h.strip().lower() for h in reader.fieldnames if h}
    if not required_cols.issubset(normalized_headers):
        raise DomainValidationError(
            "CSV must include at least 'title', 'company', and 'description' columns."
        )

    jobs: list[JobCreateNormalized] = []
    for idx, row in enumerate(reader, start=1):
        norm_row = {k.strip().lower(): (v or "").strip() for k, v in row.items() if k}
        title = norm_row.get("title", "")
        company = norm_row.get("company", "")
        description = norm_row.get("description", "")
        if not title or not company or not description:
            continue

        ext_id = norm_row.get("external_id") or f"csv-{idx}-{title[:32]}"
        raw_tags = [t.strip() for t in norm_row.get("skills", "").split(",") if t.strip()]
        sal_min = int(norm_row["salary_min"]) if norm_row.get("salary_min", "").isdigit() else None
        sal_max = int(norm_row["salary_max"]) if norm_row.get("salary_max", "").isdigit() else None

        jobs.append(
            normalize_job_record(
                source=norm_row.get("source") or "csv",
                external_id=ext_id,
                title=title,
                company=company,
                description_raw=description,
                location=norm_row.get("location") or None,
                remote_hint=norm_row.get("remote_type") or None,
                employment_hint=norm_row.get("employment_type") or None,
                salary_min=sal_min,
                salary_max=sal_max,
                salary_currency=norm_row.get("salary_currency") or "USD",
                tags=raw_tags,
                apply_url=norm_row.get("apply_url") or None,
                posted_at=_parse_iso_datetime(norm_row.get("posted_at")),
            )
        )
    if not jobs:
        raise DomainValidationError("No valid job rows were found in the CSV file.")
    return jobs
