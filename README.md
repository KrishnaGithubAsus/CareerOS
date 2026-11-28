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
  - 384-d embeddings (`SentenceTransformers` + deterministic fallback) and CrossEncoder reranking (`app/ai/embeddings.py`, `app/ai/reranker.py`)
  - Hybrid search combining PostgreSQL FTS `tsvector` + `pgvector` cosine similarity + Reciprocal Rank Fusion (`app/modules/search`)
  - Deterministic recommendation engine with hard-constraint filtering, weighted multi-factor scoring, evidence explanations, and `RecommendationLog` persistence (`app/modules/recommendations`)
  - Offline IR evaluation pipeline (`Precision@K`, `Recall@K`, `NDCG@K`, `MRR`, constraint violation rate) and retrieval mode ablation runner (`app/modules/evaluation`)
  - Alembic migration `0002_phase2_recommendations_eval` and Next.js `/recommendations` UI
