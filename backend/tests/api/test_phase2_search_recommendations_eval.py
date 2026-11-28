"""Phase 2 API tests: hybrid search, deterministic recommendations, and evaluation runner."""

from httpx import AsyncClient


async def _setup_user_and_jobs(client: AsyncClient) -> tuple[dict[str, str], list[str]]:
    await client.post(
        "/api/v1/auth/register",
        json={"email": "ml@example.com", "password": "Password123!", "full_name": "ML Dev"},
    )
    login = await client.post(
        "/api/v1/auth/login",
        json={"email": "ml@example.com", "password": "Password123!"},
    )
    headers = {"Authorization": f"Bearer {login.json()['access_token']}"}

    await client.put(
        "/api/v1/candidates/me",
        headers=headers,
        json={
            "headline": "Senior Python & AI Backend Engineer",
            "current_title": "Senior Backend Engineer",
            "location": "Remote",
            "years_experience": 5.0,
            "desired_roles": ["AI Backend Engineer", "Senior Python Engineer"],
            "skills": [
                {"name": "Python"},
                {"name": "FastAPI"},
                {"name": "PostgreSQL"},
                {"name": "pgvector"},
                {"name": "Docker"},
            ],
            "education": [],
            "experience": [],
            "projects": [],
            "achievements": ["Built hybrid semantic search with pgvector"],
            "links": {},
        },
    )

    csv_bytes = (
        b"external_id,title,company,location,remote_type,salary_min,salary_max,description,skills\n"
        b'j1,"Senior AI Backend Engineer",VectorLabs,"Remote",remote,150000,190000,'
        b'"Build Python FastAPI microservices and pgvector hybrid search '
        b'with 4+ years of experience.","Python,FastAPI,PostgreSQL,pgvector"\n'
        b'j2,"Platform Python Engineer",CloudScale,"New York",onsite,140000,170000,'
        b'"Python Docker Kubernetes platform engineering '
        b'with 3+ years of experience.","Python,Docker,Kubernetes"\n'
        b'j3,"Junior iOS Developer",MobileCo,"Austin",onsite,80000,95000,'
        b'"Swift and SwiftUI mobile app development.","Swift"\n'
    )
    ingest = await client.post(
        "/api/v1/ingestion/import-csv",
        headers=headers,
        files={"file": ("jobs.csv", csv_bytes, "text/csv")},
    )
    assert ingest.status_code == 200
    assert ingest.json()["items_created"] == 3

    listed = await client.get("/api/v1/jobs")
    job_ids = [j["id"] for j in listed.json()["items"]]
    return headers, job_ids


async def test_search_modes_and_recommendations_flow(async_client: AsyncClient) -> None:
    headers, _ = await _setup_user_and_jobs(async_client)

    for mode in ("keyword", "vector", "hybrid"):
        resp = await async_client.post(
            "/api/v1/search/jobs",
            json={"query": "Python FastAPI pgvector", "mode": mode, "limit": 5},
        )
        assert resp.status_code == 200
        body = resp.json()
        assert body["mode"] == mode
        assert body["total_hits"] >= 1
        assert "VectorLabs" in body["hits"][0]["job"]["company"]

    # Deterministic recommendations with hard remote constraint
    rec_resp = await async_client.post(
        "/api/v1/recommendations/generate",
        headers=headers,
        json={
            "constraints": {"remote_policies": ["remote"], "min_salary": 130000},
            "top_k": 5,
            "use_reranker": True,
        },
    )
    assert rec_resp.status_code == 200
    rec_data = rec_resp.json()
    assert rec_data["reranker_used"] is True
    assert rec_data["filtered_out_count"] >= 2
    assert len(rec_data["items"]) == 1
    top = rec_data["items"][0]
    assert top["job"]["company"] == "VectorLabs"
    assert top["hard_constraints_passed"] is True
    assert "Python" in top["matched_skills"]
    assert "Matched skills" in top["explanation"]

    history = await async_client.get("/api/v1/recommendations/history", headers=headers)
    assert history.status_code == 200
    assert len(history.json()) == 1


async def test_evaluation_dataset_and_ablation_compare(async_client: AsyncClient) -> None:
    headers, _ = await _setup_user_and_jobs(async_client)
    jobs_resp = await async_client.get("/api/v1/jobs")
    by_ext = {j["external_id"]: j["id"] for j in jobs_resp.json()["items"]}

    create_q = await async_client.post(
        "/api/v1/evaluation/queries",
        headers=headers,
        json={
            "name": "Python pgvector AI role",
            "query_text": "Python FastAPI pgvector AI backend",
            "candidate_profile_snapshot": {"years_experience": 5.0},
            "constraints": {"remote_policies": ["remote"]},
            "judgments": [
                {"job_id": by_ext["j1"], "relevance_grade": 3, "notes": "Ideal match"},
                {"job_id": by_ext["j2"], "relevance_grade": 1, "notes": "Partial onsite match"},
                {"job_id": by_ext["j3"], "relevance_grade": 0, "notes": "Irrelevant"},
            ],
        },
    )
    assert create_q.status_code == 201

    compare = await async_client.post(
        "/api/v1/evaluation/compare",
        headers=headers,
        json={"run_name_prefix": "phase2-baseline", "k": 3},
    )
    assert compare.status_code == 200
    runs = compare.json()["runs"]
    assert len(runs) == 4
    modes = {r["retrieval_mode"] for r in runs}
    assert modes == {"keyword", "vector", "hybrid", "hybrid_rerank"}
    for run in runs:
        assert run["metrics"]["ndcg_at_k"] > 0.0
        assert run["metrics"]["mrr"] > 0.0
