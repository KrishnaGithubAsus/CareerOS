# CareerOS — API Contracts

All backend endpoints are served under `/api/v1` (except health probes `/healthz` and `/readyz`) with OpenAPI documentation at `/docs` and `/openapi.json`.

## 1. Conventions

- **Authentication**: `Authorization: Bearer <jwt_access_token>` for all protected endpoints.
- **Error Envelope**: Centralized exception handlers return consistent JSON:
  ```json
  {
    "error": {
      "code": "RESOURCE_NOT_FOUND",
      "message": "Job listing was not found.",
      "request_id": "req_01J...",
      "details": null
    }
  }
  ```
- **Pagination**: Offset/limit (`limit`, `offset`) with `{ "items": [...], "total": 120, "limit": 20, "offset": 0 }`.

## 2. Endpoint Surface (Planned Across Phases)

### Health & System (Phase 0)
- `GET /healthz` — Liveness probe (process alive).
- `GET /readyz` — Readiness probe (verifies PostgreSQL, Redis, MinIO connectivity).

### Auth (Phase 1)
- `POST /api/v1/auth/register` — Create user account (`email`, `password`, `full_name`).
- `POST /api/v1/auth/login` — Issue JWT access token + refresh token.
- `POST /api/v1/auth/refresh` — Rotate refresh token.
- `GET /api/v1/auth/me` — Return authenticated user summary.

### Candidates & Resumes (Phase 1)
- `GET /api/v1/candidates/me` — Get current user's structured `CandidateProfile`.
- `PUT /api/v1/candidates/me` — Update structured profile fields (skills, experience, education, projects, achievements).
- `POST /api/v1/resumes/upload` — Multipart PDF/DOCX upload -> MinIO + Celery async parse.
- `GET /api/v1/resumes` — List user's uploaded resumes and parse statuses.
- `GET /api/v1/resumes/{resume_id}` — Get parsed resume details & status.
- `POST /api/v1/resumes/{resume_id}/apply-to-profile` — Hydrate/merge parsed resume data into `CandidateProfile`.

### Job Ingestion & Jobs (Phase 1)
- `POST /api/v1/ingestion/import-csv` — Upload/ingest normalized jobs from CSV.
- `POST /api/v1/ingestion/sync/{source}` — Trigger permitted API connector sync (e.g., `remotive`, `greenhouse`, `lever`, `usajobs`).
- `GET /api/v1/ingestion/runs` — Inspect ingestion audit runs.
- `GET /api/v1/jobs` — List/filter jobs.
- `GET /api/v1/jobs/{job_id}` — Get full normalized job detail.
- `POST /api/v1/jobs/{job_id}/save` — Save/bookmark job (`status`, `notes`).
- `GET /api/v1/jobs/saved` — List saved jobs for current user.
- `DELETE /api/v1/jobs/{job_id}/save` — Remove saved job.

### Search & Recommendations (Phase 2)
- `POST /api/v1/search/jobs` — Search with `mode` (`keyword | vector | hybrid`), filters, pagination.
- `POST /api/v1/recommendations/generate` — Compute deterministic ranked job matches with score breakdown & explanations.
- `GET /api/v1/recommendations/history` — Retrieve recent recommendation logs.

### Conversational Agent & Memory (Phase 3)
- `POST /api/v1/agent/conversations` — Start a new stateful conversation thread.
- `GET /api/v1/agent/conversations` — List user conversations.
- `GET /api/v1/agent/conversations/{id}/messages` — Retrieve conversation history + tool call metadata.
- `POST /api/v1/agent/conversations/{id}/messages` — Send user message and run LangGraph agent (supports streaming or structured JSON response).
- `GET /api/v1/memory/preferences` — List active and `pending_confirmation` preferences.
- `POST /api/v1/memory/preferences` — Explicitly add/update a constraint or soft preference.
- `POST /api/v1/memory/preferences/{id}/confirm` — Confirm or reject an agent-inferred preference.
- `GET /api/v1/memory/preferences/history` — View preference audit log.

### Resume Tailoring & Evaluation (Phase 4)
- `POST /api/v1/tailoring/analyze` — Run skill-gap analysis & generate grounded tailored draft for `(resume_id, job_id)`.
- `GET /api/v1/tailoring/{draft_id}` — View original vs modified diff and grounding checks.
- `POST /api/v1/tailoring/{draft_id}/decision` — Approve or reject tailored changes (`approved | rejected`, `notes`).
- `POST /api/v1/evaluation/run` — Execute offline retrieval/ranking benchmark (`keyword` vs `vector` vs `hybrid`).
- `GET /api/v1/evaluation/runs` — List evaluation reports and agent telemetry summaries.
