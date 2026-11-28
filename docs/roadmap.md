# CareerOS — Phased Implementation Roadmap

Each phase leaves the repository runnable, tested, and verified before advancing.

## Phase 0: Architecture and Foundation (Current)
- **Deliverables**:
  - Architecture, folder structure, ER schema, API contracts, tech decisions, and roadmap in `docs/`.
  - `docker-compose.yml` (PostgreSQL+pgvector, Redis, MinIO, backend API, Celery worker, frontend).
  - FastAPI backend skeleton (`core/config`, `core/logging`, `core/exceptions`, `core/telemetry`, `db/session`, `api/v1/health`, Alembic setup).
  - Next.js App Router frontend skeleton (TypeScript strict, Tailwind CSS v4, shadcn/ui base components, TanStack Query + Zod setup, health status dashboard).
- **Verification Gate**: `pytest` passes on health/config/exception tests; `npm run typecheck && npm run build` passes cleanly; `docker compose config` validates.

## Phase 1: Candidate and Job Foundation
- **Deliverables**:
  - `auth` module: register, login, JWT auth, user isolation dependency.
  - `resumes` & `candidates` modules: S3/MinIO upload, Celery PDF/DOCX text extraction, structured LLM-assisted profile parsing with Pydantic validation, editable `CandidateProfile` UI & API.
  - `job_ingestion` & `jobs` modules: permitted public API connectors (e.g., Remotive / Greenhouse / Lever / USAJobs) + CSV import, normalization, deduplication (`source + external_id + content_hash`), saved jobs UI.
  - Initial Alembic migrations applied to PostgreSQL.
- **Verification Gate**: End-to-end auth, resume upload -> async parse -> profile edit, CSV/API job ingestion -> deduplicated job listing, and isolation tests pass.

## Phase 2: Search and Recommendation
- **Deliverables**:
  - Embedding pipeline (`SentenceTransformers` 384-d) for jobs and candidate profiles + `pgvector` HNSW index.
  - PostgreSQL `tsvector` GIN full-text search + RRF hybrid search in `search` module.
  - Deterministic `recommendations` engine: hard-constraint filtering, weighted scoring (`semantic`, `skill_overlap`, `experience_fit`, `soft_preference`), CrossEncoder reranking, evidence-based explanations.
  - Initial offline `evaluation` pipeline (`Precision@K`, `Recall@K`, `NDCG@K`, `MRR`) comparing keyword vs. vector vs. hybrid.
- **Verification Gate**: Unit tests for deterministic scoring/constraints, integration tests for hybrid search, reproducible baseline evaluation report.

## Phase 3: Agentic AI & Persistent Memory
- **Deliverables**:
  - `memory` module: `CandidatePreference` (`hard_constraint` vs `soft_preference`, `explicit` vs `inferred`), `PreferenceHistory`, `Conversation`, `Message`.
  - `agent` module: LangGraph `StateGraph` with PostgreSQL checkpointing and typed tools (`search_jobs`, `get_job_details`, `update_preferences`, `get_candidate_profile`, `compare_jobs`, `save_job`, `tailor_resume`).
  - Frontend conversational Career Agent workspace with preference confirmation drawer.
- **Verification Gate**: Agent tool-calling tests (mocked LLM + live integration test), preference confirmation & audit trail tests, failure/retry tests.

## Phase 4: Resume Tailoring, Observability & Evaluation
- **Deliverables**:
  - `tailoring` module: resume-vs-JD skill-gap analysis, grounded diff generation (strictly zero fabrication), explicit user approval workflow + side-by-side diff UI.
  - Full Langfuse + OpenTelemetry instrumentation, token/latency/tool-success tracking.
  - Labelled evaluation dataset and comprehensive ablation report (`keyword` vs `vector` vs `hybrid` vs `hybrid+rerank`) + Analytics UI.
- **Verification Gate**: Grounding/no-fabrication tests, approval workflow tests, full evaluation suite execution.

## Phase 5: Production Readiness
- **Deliverables**:
  - Expanded security & user-isolation test suite, rate limiting, CI/CD workflow (`.github/workflows/ci.yml`).
  - Complete production Docker Compose / deployment guide and polished `README.md`.
  - Verified end-to-end demo walkthrough with real ingested job data and reproducible evaluation results.
