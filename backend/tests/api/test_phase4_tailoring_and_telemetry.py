"""Phase 4 API tests: grounded resume tailoring, approval workflow, and agent telemetry."""

from httpx import AsyncClient


async def test_tailoring_workflow_approval_and_telemetry(async_client: AsyncClient) -> None:
    await async_client.post(
        "/api/v1/auth/register",
        json={"email": "tailor@example.com", "password": "Password123!", "full_name": "Tailor"},
    )
    login = await async_client.post(
        "/api/v1/auth/login",
        json={"email": "tailor@example.com", "password": "Password123!"},
    )
    headers = {"Authorization": f"Bearer {login.json()['access_token']}"}

    await async_client.post(
        "/api/v1/auth/register",
        json={"email": "intruder@example.com", "password": "Password123!", "full_name": "Other"},
    )
    other_login = await async_client.post(
        "/api/v1/auth/login",
        json={"email": "intruder@example.com", "password": "Password123!"},
    )
    other_headers = {"Authorization": f"Bearer {other_login.json()['access_token']}"}

    await async_client.put(
        "/api/v1/candidates/me",
        headers=headers,
        json={
            "headline": "Python & FastAPI Engineer",
            "current_title": "Backend Engineer",
            "years_experience": 4.0,
            "summary": "Built REST APIs with Python, FastAPI, and PostgreSQL.",
            "desired_roles": ["Senior Backend Engineer"],
            "skills": [{"name": "Python"}, {"name": "FastAPI"}, {"name": "PostgreSQL"}],
            "education": [],
            "experience": [
                {
                    "company": "Acme",
                    "title": "Backend Engineer",
                    "highlights": ["Improved API throughput by 30%"],
                }
            ],
            "projects": [],
            "achievements": [],
            "links": {},
        },
    )

    csv_bytes = (
        b"external_id,title,company,location,remote_type,description,skills\n"
        b't1,"Senior Backend Engineer",TargetCo,"Remote",remote,'
        b'"Build Python FastAPI PostgreSQL and Kubernetes services.",'
        b'"Python,FastAPI,PostgreSQL,Kubernetes"\n'
    )
    await async_client.post(
        "/api/v1/ingestion/import-csv",
        headers=headers,
        files={"file": ("jobs.csv", csv_bytes, "text/csv")},
    )
    jobs = (await async_client.get("/api/v1/jobs")).json()["items"]
    job_id = jobs[0]["id"]

    # Analyze & draft tailoring
    draft_resp = await async_client.post(
        "/api/v1/tailoring/analyze",
        headers=headers,
        json={"job_id": job_id},
    )
    assert draft_resp.status_code == 201
    draft = draft_resp.json()
    draft_id = draft["id"]
    assert draft["status"] == "draft"
    assert "Python" in draft["matched_skills"]
    assert "Kubernetes" in draft["skill_gaps"]
    assert all(sec["verified_grounded"] is True for sec in draft["sections_diff"])
    # Ensure unverified skill is NOT fabricated into tailored summary
    assert "Kubernetes" not in draft["tailored_summary"]

    # Cannot export before explicit approval
    pre_export = await async_client.get(f"/api/v1/tailoring/{draft_id}/export", headers=headers)
    assert pre_export.status_code == 422

    # User isolation: intruder cannot access or decide
    iso = await async_client.get(f"/api/v1/tailoring/{draft_id}", headers=other_headers)
    assert iso.status_code == 404

    # Approve and export
    approve = await async_client.post(
        f"/api/v1/tailoring/{draft_id}/decision",
        headers=headers,
        json={"decision": "approved", "notes": "Looks accurate and grounded"},
    )
    assert approve.status_code == 200
    assert approve.json()["status"] == "approved"

    exported = await async_client.get(f"/api/v1/tailoring/{draft_id}/export", headers=headers)
    assert exported.status_code == 200
    assert "Verified Matched Skills" in exported.json()["tailored_markdown"]

    # Run one agent turn and verify real telemetry aggregation
    conv = (
        await async_client.post(
            "/api/v1/agent/conversations",
            headers=headers,
            json={"title": "Telemetry Check"},
        )
    ).json()
    await async_client.post(
        f"/api/v1/agent/conversations/{conv['id']}/messages",
        headers=headers,
        json={"message": "Search remote Python jobs"},
    )
    telemetry = await async_client.get("/api/v1/evaluation/agent-metrics", headers=headers)
    assert telemetry.status_code == 200
    t_data = telemetry.json()
    assert t_data["total_agent_turns"] == 1
    assert t_data["total_tool_calls"] >= 1
    assert t_data["tool_success_rate"] == 1.0
    assert t_data["avg_latency_ms"] >= 0.0
