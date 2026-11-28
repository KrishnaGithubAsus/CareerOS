"""Phase 1 end-to-end API tests: auth, isolation, resume parsing, profile, job ingestion."""

import io
from unittest.mock import AsyncMock, patch

from docx import Document
from httpx import AsyncClient

from app.modules.job_ingestion.normalizer import normalize_job_record


def _build_docx(lines: list[str]) -> bytes:
    doc = Document()
    for line in lines:
        doc.add_paragraph(line)
    buf = io.BytesIO()
    doc.save(buf)
    return buf.getvalue()


async def _register_and_login(
    client: AsyncClient, email: str, password: str, full_name: str
) -> dict[str, str]:
    reg = await client.post(
        "/api/v1/auth/register",
        json={"email": email, "password": password, "full_name": full_name},
    )
    assert reg.status_code == 201
    login = await client.post(
        "/api/v1/auth/login",
        json={"email": email, "password": password},
    )
    assert login.status_code == 200
    tokens = login.json()
    return {"Authorization": f"Bearer {tokens['access_token']}"}


async def test_auth_lifecycle_and_errors(async_client: AsyncClient) -> None:
    reg = await async_client.post(
        "/api/v1/auth/register",
        json={"email": "jane@example.com", "password": "StrongPassword123!", "full_name": "Jane"},
    )
    assert reg.status_code == 201

    dup = await async_client.post(
        "/api/v1/auth/register",
        json={"email": "jane@example.com", "password": "StrongPassword123!", "full_name": "Jane"},
    )
    assert dup.status_code == 409

    bad_login = await async_client.post(
        "/api/v1/auth/login",
        json={"email": "jane@example.com", "password": "wrong"},
    )
    assert bad_login.status_code == 401

    login = await async_client.post(
        "/api/v1/auth/login",
        json={"email": "jane@example.com", "password": "StrongPassword123!"},
    )
    assert login.status_code == 200
    tokens = login.json()

    me = await async_client.get(
        "/api/v1/auth/me",
        headers={"Authorization": f"Bearer {tokens['access_token']}"},
    )
    assert me.status_code == 200
    assert me.json()["email"] == "jane@example.com"

    refreshed = await async_client.post(
        "/api/v1/auth/refresh",
        json={"refresh_token": tokens["refresh_token"]},
    )
    assert refreshed.status_code == 200
    assert "access_token" in refreshed.json()


async def test_resume_upload_parse_profile_and_user_isolation(async_client: AsyncClient) -> None:
    headers_a = await _register_and_login(
        async_client, "alice@example.com", "Password123!", "Alice"
    )
    headers_b = await _register_and_login(async_client, "bob@example.com", "Password123!", "Bob")

    docx_bytes = _build_docx(
        [
            "Alice Chen",
            "Machine Learning Engineer",
            "Summary",
            "4+ years of experience with Python, PyTorch, FastAPI, PostgreSQL.",
            "Experience",
            "ML Engineer at DataCorp",
        ]
    )

    upload = await async_client.post(
        "/api/v1/resumes/upload?parse_sync=true",
        headers=headers_a,
        files={
            "file": (
                "alice.docx",
                docx_bytes,
                "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            )
        },
    )
    assert upload.status_code == 202
    resume = upload.json()
    assert resume["parse_status"] == "completed"
    resume_id = resume["id"]

    # User B cannot access User A's resume
    forbidden_get = await async_client.get(f"/api/v1/resumes/{resume_id}", headers=headers_b)
    assert forbidden_get.status_code == 404

    # User A applies parsed resume to profile and edits profile
    apply_resp = await async_client.post(
        f"/api/v1/resumes/{resume_id}/apply-to-profile",
        headers=headers_a,
    )
    assert apply_resp.status_code == 200
    profile = apply_resp.json()
    assert profile["years_experience"] == 4.0
    assert any(s["name"] == "Python" for s in profile["skills"])

    profile["location"] = "San Francisco, CA"
    profile["desired_roles"] = ["Senior ML Engineer"]
    update_resp = await async_client.put("/api/v1/candidates/me", headers=headers_a, json=profile)
    assert update_resp.status_code == 200
    assert update_resp.json()["location"] == "San Francisco, CA"


async def test_job_csv_ingestion_dedup_and_saved_jobs(async_client: AsyncClient) -> None:
    headers = await _register_and_login(async_client, "rec@example.com", "Password123!", "Rec")

    csv_v1 = (
        b"external_id,title,company,location,remote_type,description,skills\n"
        b'job-1,"Backend Python Engineer",Acme,"Remote",remote,'
        b'"Build FastAPI and PostgreSQL services.","Python,FastAPI"\n'
        b'job-2,"Frontend Engineer",Beta,"New York",hybrid,'
        b'"Build Next.js and TypeScript apps.","TypeScript,React"\n'
    )

    run1 = await async_client.post(
        "/api/v1/ingestion/import-csv",
        headers=headers,
        files={"file": ("jobs.csv", csv_v1, "text/csv")},
    )
    assert run1.status_code == 200
    assert run1.json()["items_created"] == 2
    assert run1.json()["items_skipped"] == 0

    # Re-import identical CSV -> skipped via content_hash deduplication
    run2 = await async_client.post(
        "/api/v1/ingestion/import-csv",
        headers=headers,
        files={"file": ("jobs.csv", csv_v1, "text/csv")},
    )
    assert run2.status_code == 200
    assert run2.json()["items_created"] == 0
    assert run2.json()["items_skipped"] == 2

    # Update job-1 description -> 1 updated, 1 skipped
    csv_v2 = (
        b"external_id,title,company,location,remote_type,description,skills\n"
        b'job-1,"Backend Python Engineer",Acme,"Remote",remote,'
        b'"Build FastAPI, PostgreSQL, and Redis services.","Python,FastAPI,Redis"\n'
        b'job-2,"Frontend Engineer",Beta,"New York",hybrid,'
        b'"Build Next.js and TypeScript apps.","TypeScript,React"\n'
    )
    run3 = await async_client.post(
        "/api/v1/ingestion/import-csv",
        headers=headers,
        files={"file": ("jobs.csv", csv_v2, "text/csv")},
    )
    assert run3.status_code == 200
    assert run3.json()["items_updated"] == 1
    assert run3.json()["items_skipped"] == 1

    # Filter jobs
    listed = await async_client.get("/api/v1/jobs?remote_type=remote")
    assert listed.status_code == 200
    assert listed.json()["total"] == 1
    job_id = listed.json()["items"][0]["id"]

    # Save and unsave job
    saved = await async_client.post(
        f"/api/v1/jobs/{job_id}/save",
        headers=headers,
        json={"status": "saved", "notes": "Great FastAPI match"},
    )
    assert saved.status_code == 200
    assert saved.json()["job"]["id"] == job_id

    saved_list = await async_client.get("/api/v1/jobs/saved", headers=headers)
    assert saved_list.status_code == 200
    assert len(saved_list.json()) == 1

    unsaved = await async_client.delete(f"/api/v1/jobs/{job_id}/save", headers=headers)
    assert unsaved.status_code == 204


async def test_remotive_connector_sync(async_client: AsyncClient) -> None:
    headers = await _register_and_login(async_client, "sync@example.com", "Password123!", "Sync")
    mock_job = normalize_job_record(
        source="remotive",
        external_id="rem-999",
        title="AI Systems Engineer",
        company="OpenTech",
        description_raw="<p>Python, LangGraph, and PostgreSQL.</p>",
        remote_hint="remote",
    )
    with patch(
        "app.modules.job_ingestion.service.fetch_remotive_jobs",
        new=AsyncMock(return_value=[mock_job]),
    ):
        resp = await async_client.post(
            "/api/v1/ingestion/sync/remotive",
            headers=headers,
            json={"query": "python", "limit": 10},
        )
    assert resp.status_code == 200
    assert resp.json()["status"] == "completed"
    assert resp.json()["items_created"] == 1
