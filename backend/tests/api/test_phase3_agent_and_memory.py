"""Phase 3 tests: persistent memory, explicit vs inferred preferences, and LangGraph agent."""

from httpx import AsyncClient


async def _bootstrap_candidate_and_jobs(client: AsyncClient) -> tuple[dict[str, str], list[str]]:
    await client.post(
        "/api/v1/auth/register",
        json={"email": "agent@example.com", "password": "Password123!", "full_name": "Agent User"},
    )
    login = await client.post(
        "/api/v1/auth/login",
        json={"email": "agent@example.com", "password": "Password123!"},
    )
    headers = {"Authorization": f"Bearer {login.json()['access_token']}"}

    await client.put(
        "/api/v1/candidates/me",
        headers=headers,
        json={
            "headline": "Backend & AI Engineer",
            "current_title": "Software Engineer",
            "location": "Remote",
            "years_experience": 4.0,
            "desired_roles": ["AI Engineer", "Backend Engineer"],
            "skills": [
                {"name": "Python"},
                {"name": "FastAPI"},
                {"name": "PostgreSQL"},
                {"name": "LangGraph"},
            ],
            "education": [],
            "experience": [],
            "projects": [],
            "achievements": [],
            "links": {},
        },
    )

    csv_bytes = (
        b"external_id,title,company,location,remote_type,salary_min,salary_max,description,skills\n"
        b'a1,"Senior AI Agent Engineer",AgentCorp,"Remote",remote,140000,180000,'
        b'"Build Python FastAPI and LangGraph agents with PostgreSQL.",'
        b'"Python,FastAPI,LangGraph,PostgreSQL"\n'
        b'a2,"Onsite Java Engineer",LegacyCo,"Chicago",onsite,110000,130000,'
        b'"Java Spring Boot enterprise services.","Java"\n'
    )
    ingest = await client.post(
        "/api/v1/ingestion/import-csv",
        headers=headers,
        files={"file": ("jobs.csv", csv_bytes, "text/csv")},
    )
    assert ingest.status_code == 200
    listed = await client.get("/api/v1/jobs")
    return headers, [item["id"] for item in listed.json()["items"]]


async def test_preference_explicit_vs_inferred_and_history(async_client: AsyncClient) -> None:
    headers, _ = await _bootstrap_candidate_and_jobs(async_client)

    # Explicit hard constraint becomes active immediately
    explicit_resp = await async_client.post(
        "/api/v1/memory/preferences",
        headers=headers,
        json={
            "preference_type": "hard_constraint",
            "source": "explicit",
            "category": "remote_policy",
            "key": "remote_policy",
            "value": {"val": "remote"},
            "reason": "User set remote-only requirement",
        },
    )
    assert explicit_resp.status_code == 201
    assert explicit_resp.json()["status"] == "active"

    # Inferred soft preference remains pending_confirmation until user confirms
    inferred_resp = await async_client.post(
        "/api/v1/memory/preferences",
        headers=headers,
        json={
            "preference_type": "soft_preference",
            "source": "inferred",
            "category": "location",
            "key": "preferred_city",
            "value": {"val": "Austin"},
            "confidence": 0.7,
            "reason": "Mentioned Austin meetup",
        },
    )
    assert inferred_resp.status_code == 201
    pref_id = inferred_resp.json()["id"]
    assert inferred_resp.json()["status"] == "pending_confirmation"

    confirm_resp = await async_client.post(
        f"/api/v1/memory/preferences/{pref_id}/confirm",
        headers=headers,
        json={"approved": True, "reason": "Yes, open to Austin"},
    )
    assert confirm_resp.status_code == 200
    assert confirm_resp.json()["status"] == "active"

    history_resp = await async_client.get("/api/v1/memory/preferences/history", headers=headers)
    assert history_resp.status_code == 200
    actions = [h["action"] for h in history_resp.json()]
    assert "confirmed" in actions
    assert "created" in actions


async def test_langgraph_agent_tool_calling_memory_and_isolation(async_client: AsyncClient) -> None:
    headers, job_ids = await _bootstrap_candidate_and_jobs(async_client)

    # Second user for isolation check
    await async_client.post(
        "/api/v1/auth/register",
        json={"email": "other@example.com", "password": "Password123!", "full_name": "Other"},
    )
    other_login = await async_client.post(
        "/api/v1/auth/login",
        json={"email": "other@example.com", "password": "Password123!"},
    )
    other_headers = {"Authorization": f"Bearer {other_login.json()['access_token']}"}

    conv_resp = await async_client.post(
        "/api/v1/agent/conversations",
        headers=headers,
        json={"title": "AI Engineer Search"},
    )
    assert conv_resp.status_code == 201
    conv_id = conv_resp.json()["id"]

    # User isolation: other user cannot access conversation
    iso_resp = await async_client.get(
        f"/api/v1/agent/conversations/{conv_id}/messages",
        headers=other_headers,
    )
    assert iso_resp.status_code == 404

    # Turn 1: explicit constraint + job search
    turn1 = await async_client.post(
        f"/api/v1/agent/conversations/{conv_id}/messages",
        headers=headers,
        json={"message": "Find remote only AI jobs above $130k"},
    )
    assert turn1.status_code == 200
    t1_data = turn1.json()
    tool_names = {t["tool_name"] for t in t1_data["tools_invoked"]}
    assert "update_preferences" in tool_names
    assert "search_jobs" in tool_names
    assert "AgentCorp" in t1_data["assistant_message"]["content"]

    # Turn 2: inferred preference stays pending confirmation
    turn2 = await async_client.post(
        f"/api/v1/agent/conversations/{conv_id}/messages",
        headers=headers,
        json={"message": "I prefer remote roles if possible"},
    )
    assert turn2.status_code == 200
    assert len(turn2.json()["pending_confirmations"]) >= 1

    # Turn 3: compare jobs & save job
    turn3 = await async_client.post(
        f"/api/v1/agent/conversations/{conv_id}/messages",
        headers=headers,
        json={"message": f"Compare {job_ids[0]} and {job_ids[1]}"},
    )
    assert turn3.status_code == 200
    assert any(t["tool_name"] == "compare_jobs" for t in turn3.json()["tools_invoked"])

    turn4 = await async_client.post(
        f"/api/v1/agent/conversations/{conv_id}/messages",
        headers=headers,
        json={"message": f"Save {job_ids[0]}"},
    )
    assert turn4.status_code == 200
    assert any(t["tool_name"] == "save_job" for t in turn4.json()["tools_invoked"])

    saved_resp = await async_client.get("/api/v1/jobs/saved", headers=headers)
    assert saved_resp.status_code == 200
    assert len(saved_resp.json()) == 1

    # Persisted message history has 4 user + 4 assistant messages
    msgs = await async_client.get(
        f"/api/v1/agent/conversations/{conv_id}/messages",
        headers=headers,
    )
    assert msgs.status_code == 200
    assert len(msgs.json()) == 8
