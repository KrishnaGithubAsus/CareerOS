# CareerOS — Technology & Dependency Decisions

All dependency versions were verified against PyPI and npm registries at Phase 0 inception for Python 3.12 and Node 20 compatibility.

## 1. Backend Stack (Python 3.12)

| Layer | Choice | Version Target | Rationale |
| :--- | :--- | :--- | :--- |
| Web Framework | **FastAPI** + Uvicorn | `0.165.0` / `0.55.0` | Native async I/O, OpenAPI generation, clean DI via `Depends`. |
| Validation & Config | **Pydantic** + `pydantic-settings` | `2.14.4` / `2.16.3` | Strict runtime schema validation for APIs, LLM structured outputs, and env config. |
| ORM & Migrations | **SQLAlchemy 2.0** (`2.0.x`) + **Alembic** | `>=2.0.36,<2.1` / `1.20.1` | Typed `Mapped[]` models, unified async/sync querying, reproducible schema migrations. |
| Vector + Relational DB | **PostgreSQL 16 + pgvector** + `psycopg` | `pgvector 0.5.1` / `psycopg 3.3.9` | Single transactional store for relational data, GIN full-text search, and HNSW vector similarity—avoids extra vector DB ops overhead. |
| Cache & Task Queue | **Redis** + **Celery** | `redis 8.2.0` / `celery 5.7.0` | Mature async job execution for PDF parsing, batch ingestion, and embedding generation. |
| Object Storage | **MinIO** (S3-compatible) + `boto3` | `1.44.13` | Local S3 parity for uploaded resumes without changing application code for cloud S3. |
| Agent Orchestration | **LangGraph** + `langchain-core` | `1.2.24` / `1.8.5` | Explicit stateful graph control, tool-calling loops, deterministic state persistence, and failure recovery without opaque agent magic. |
| LLM Providers | `langchain-openai` / `langchain-google-genai` | `1.8.5` / `4.5.3` | Thin provider abstraction allowing seamless switching between OpenAI and Gemini models via config. |
| Embeddings & Reranking | **SentenceTransformers** | `6.3.0` | Local, zero-cost, deterministic embeddings (`all-MiniLM-L6-v2`, 384-d) and cross-encoder reranking (`ms-marco-MiniLM-L-6-v2`) for reproducible IR evaluation. |
| Auth & Security | `PyJWT` + `pwdlib[argon2]` | `2.15.1` / `0.4.2` | Modern Argon2 password hashing (replaces deprecated passlib) and standard JWT bearer auth. |
| Observability | **Langfuse** + **OpenTelemetry** + `structlog` | `5.2.0` / `1.45.2` / `26.1.0` | Full LLM trace/cost/latency visibility alongside HTTP request tracing and structured JSON logs. |
| Testing | `pytest` + `pytest-asyncio` + `httpx` | `9.2.0` / `1.5.0` / `0.29.0` | Fast async API and domain unit/integration tests. |

## 2. Frontend Stack (Node 20)

| Layer | Choice | Version Target | Rationale |
| :--- | :--- | :--- | :--- |
| Framework | **Next.js (App Router)** + React | `16.4.6` / `19.3.1` | Modern React Server/Client split, clean route layouts, production-ready bundling. |
| Language & Styling | **TypeScript (strict)** + **Tailwind CSS v4** + **shadcn/ui** | `Tailwind v4` | Accessible, composable UI primitives owned directly in `src/components/ui`. |
| Data Fetching & Validation | **TanStack Query** + **Zod** | `5.108.4` / `4.6.7` | Declarative caching, polling for async resume/ingestion jobs, and runtime API contract validation. |

## 3. Key Trade-Offs

1. **Modular Monolith vs. Microservices**: Chosen modular monolith to eliminate distributed network failure modes, shared-schema drift, and local dev complexity while preserving clean internal module boundaries for future extraction.
2. **PostgreSQL Hybrid Search vs. Dedicated Vector DB**: Keeping `tsvector` + `pgvector` in one ACID database enables single-query filtering (hard constraints like salary/remote/active status combined with vector similarity) without eventual-consistency sync bugs.
3. **Local SentenceTransformers vs. API-only Embeddings**: Ensures offline evaluation runs (`Precision@K`, `Recall@K`, `NDCG@K`, `MRR`) are deterministic, fast, and free of external rate-limit flakiness.
