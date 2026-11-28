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
  - Argon2 + JWT authentication and strict user-level data isolation (`auth`)
  - MinIO/S3 PDF & DOCX resume upload, Celery async parsing, and editable `CandidateProfile` (`resumes`, `candidates`)
  - Permitted job connectors (Remotive, Greenhouse, Lever) + CSV import, normalization, content-hash deduplication, and saved jobs (`job_ingestion`, `jobs`)
  - Alembic initial PostgreSQL + `pgvector` schema migration (`0001_phase1_foundation`)
  - Next.js App Router UI for login/registration, profile & resume management, and job discovery (`frontend/src/app`)
