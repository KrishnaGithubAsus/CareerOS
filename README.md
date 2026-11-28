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
  - Persistent structured preference memory distinguishing `hard_constraint` vs `soft_preference` and `explicit` vs `inferred` (pending confirmation) + `PreferenceHistory` audit trail (`app/modules/memory`)
  - Stateful LangGraph `StateGraph` agent with SQLAlchemy/PostgreSQL checkpointing (`SQLAlchemyCheckpointSaver`) and 7 typed service-backed tools (`search_jobs`, `get_job_details`, `update_preferences`, `get_candidate_profile`, `compare_jobs`, `save_job`, `tailor_resume`) (`app/modules/agent`)
  - Alembic migration `0003_phase3_memory_agent` and Next.js `/agent` conversational workspace & preference confirmation panel
