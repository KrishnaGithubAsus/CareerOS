# CareerOS

A modular, production-oriented AI career discovery, deterministic job recommendation, resume tailoring, and stateful LangGraph agent platform.

## Documentation

- [System Architecture](docs/architecture.md)
- [Folder Structure](docs/folder-structure.md)
- [Database Schema & ER Diagram](docs/database-schema.md)
- [API Contracts](docs/api-contracts.md)
- [Technology Decisions](docs/tech-decisions.md)
- [Phased Roadmap](docs/roadmap.md)

## Quick Start (Local Development)

1. Copy environment variables:
   ```bash
   cp .env.example .env
   ```
2. Start infrastructure & services via Docker Compose:
   ```bash
   docker compose up --build
   ```
3. Or run backend & frontend locally:
   - **Backend**:
     ```bash
     cd backend
     python -m venv .venv
     .venv\Scripts\activate   # Windows
     pip install -e ".[dev]"
     uvicorn app.main:app --reload
     ```
   - **Frontend**:
     ```bash
     cd frontend
     npm install
     npm run dev
     ```

## Current Status

- **Phase 0 (Architecture & Foundation)**: Complete.
- **Phase 1 (Candidate & Job Foundation)**: Complete.
- **Phase 2 (Search & Recommendation)**: Complete.
- **Phase 3 (Agentic AI & Persistent Memory)**: Complete.
- **Phase 4 (Resume Tailoring, Observability & Evaluation)**: Complete.
  - Skill-gap analysis, original-vs-modified resume diffs, deterministic zero-fabrication grounding verifier, and explicit user approval workflow (`app/modules/tailoring`)
  - Langfuse + OpenTelemetry observability (`app/ai/observability.py`), Redis caching (`app/infrastructure/cache.py`), and aggregated agent telemetry (`GET /api/v1/evaluation/agent-metrics`)
  - Alembic migration `0004_phase4_tailoring` and Next.js `/tailoring` and `/analytics` UI pages
