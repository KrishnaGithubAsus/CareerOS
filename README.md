# CareerOS

**CareerOS** is a modular, production-oriented AI career discovery, deterministic job recommendation, grounded resume tailoring, and stateful LangGraph agent platform.

## Architecture & Documentation

- [System Architecture & Diagrams](docs/architecture.md)
- [Project Folder Structure](docs/folder-structure.md)
- [Database ER Diagram & Schema](docs/database-schema.md)
- [REST API Contracts](docs/api-contracts.md)
- [Technology Decisions & Trade-offs](docs/tech-decisions.md)
- [Phased Implementation Roadmap](docs/roadmap.md)

## Implemented Capabilities (Phases 0–5)

1. **Candidate Intelligence (`auth`, `candidates`, `resumes`)**
   - Argon2 password hashing + JWT access/refresh tokens with strict per-user data isolation.
   - PDF & DOCX resume upload to S3/MinIO, SHA-256 hashing, Celery async extraction, structured Pydantic profile parsing, and editable candidate profiles.
2. **Permitted Job Discovery (`job_ingestion`, `jobs`)**
   - Connectors for permitted public APIs (`Remotive`, `Greenhouse`, `Lever`) and CSV import.
   - HTML cleaning, skill/salary/experience/remote/employment extraction, `(source, external_id)` + `content_hash` deduplication, and user-scoped saved jobs.
3. **Hybrid Search & Deterministic Recommendation Engine (`search`, `recommendations`)**
   - 384-d embeddings (`SentenceTransformers` + deterministic fallback) and CrossEncoder reranking.
   - PostgreSQL `tsvector` FTS + `pgvector` cosine similarity fused via Reciprocal Rank Fusion (RRF).
   - Hard-constraint filter engine + deterministic weighted scoring (`semantic`, `skill_overlap`, `experience_fit`, `soft_preference`) + evidence-based explanations.
4. **Stateful LangGraph Agent & Persistent Memory (`agent`, `memory`)**
   - `StateGraph` with SQLAlchemy/PostgreSQL checkpointing (`SQLAlchemyCheckpointSaver`) and 7 typed service-backed tools (`search_jobs`, `get_job_details`, `update_preferences`, `get_candidate_profile`, `compare_jobs`, `save_job`, `tailor_resume`).
   - Distinguishes `hard_constraint` vs. `soft_preference` and `explicit` vs. `inferred` (held as `pending_confirmation` until approved by the user) with full `PreferenceHistory` audit logging.
5. **Grounded Resume Tailoring & Observability (`tailoring`, `evaluation`)**
   - Skill-gap analysis, original-vs-modified section diffs, deterministic zero-fabrication grounding verifier, and explicit approval required before exporting.
   - Langfuse LLM tracing + OpenTelemetry instrumentation + offline IR evaluation (`Precision@K`, `Recall@K`, `NDCG@K`, `MRR`, `constraint_violation_rate`) + agent telemetry (`tool_success_rate`, `avg_latency_ms`, `token_usage`).
6. **Production Readiness**
   - Sliding-window rate limiting, HTTP security headers, production secret validation, non-root Docker image, `docker-compose.prod.yml`, and GitHub Actions CI/CD (`.github/workflows/ci.yml`).

## Quick Start

### Option A: Docker Compose (Full Stack)

```bash
cp .env.example .env
# Edit .env with your JWT_SECRET_KEY and optional OPENAI_API_KEY / GEMINI_API_KEY
docker compose up --build
```

Run database migrations inside the backend container:

```bash
docker compose exec backend alembic upgrade head
```

For production deployment:

```bash
docker compose -f docker-compose.yml -f docker-compose.prod.yml up --build -d
```

### Option B: Local Development

**Backend**
```bash
cd backend
python -m venv .venv
# Windows: .venv\Scripts\activate | Linux/macOS: source .venv/bin/activate
pip install -e ".[dev]"
# Optional ML packages (SentenceTransformers, Langfuse): pip install -e ".[dev,ai]"
uvicorn app.main:app --reload
```

**Frontend**
```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:3000` for the web UI and `http://localhost:8000/docs` for OpenAPI docs.

## Running Tests & Offline Evaluation

```bash
# Backend unit & API integration tests, lint, and strict typecheck
cd backend
pytest -v
ruff check app tests
mypy app

# Offline retrieval ablation benchmark (requires PostgreSQL + labelled eval_queries)
python scripts/run_offline_eval.py --k 5 --output eval_report.json

# Frontend typecheck, lint, and production build
cd ../frontend
npm run typecheck
npm run lint
npm run build
```
