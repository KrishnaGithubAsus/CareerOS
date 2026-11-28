# CareerOS — Project Folder Structure

```text
CapStone_project/
├── .github/
│   └── workflows/
│       └── ci.yml                      # Lint, typecheck, unit & integration tests, Docker build
├── docs/
│   ├── architecture.md                 # System diagram, module responsibilities, interaction flows
│   ├── folder-structure.md             # Repository layout conventions
│   ├── database-schema.md              # PostgreSQL + pgvector ER diagram and table specs
│   ├── api-contracts.md                # REST endpoints, schemas, auth, error envelope
│   ├── tech-decisions.md               # Versioned stack rationale and trade-offs
│   └── roadmap.md                      # Phase 0 -> Phase 5 deliverables & verification gates
├── docker-compose.yml                  # Local stack: postgres (pgvector), redis, minio, api, worker, frontend
├── .env.example                        # Safe template for all environment variables
├── .gitignore
├── README.md
│
├── backend/
│   ├── pyproject.toml                  # Dependencies, pytest, ruff, mypy configuration
│   ├── alembic.ini                     # Alembic migration runner config
│   ├── Dockerfile                      # Multi-stage Python 3.12 production/dev image
│   ├── alembic/
│   │   ├── env.py
│   │   └── versions/                   # Versioned SQLAlchemy migrations
│   ├── app/
│   │   ├── main.py                     # FastAPI app factory, lifespan, middleware, router mounting
│   │   ├── core/
│   │   │   ├── config.py               # Pydantic Settings (env-driven, zero hardcoded secrets)
│   │   │   ├── logging.py              # structlog JSON/console setup + request_id binding
│   │   │   ├── exceptions.py           # Domain exceptions + centralized RFC-7807/JSON error handler
│   │   │   ├── security.py             # Argon2 hashing (pwdlib) + JWT creation/validation (PyJWT)
│   │   │   └── telemetry.py            # OpenTelemetry tracer + FastAPI instrumentation
│   │   ├── db/
│   │   │   ├── base.py                 # DeclarativeBase + common UUID/Timestamp mixins
│   │   │   └── session.py              # Async & sync SQLAlchemy engines + session dependencies
│   │   ├── infrastructure/
│   │   │   ├── redis_client.py         # Async Redis connection & cache helpers
│   │   │   ├── storage.py              # S3 / MinIO boto3 client abstraction
│   │   │   └── celery_app.py           # Celery instance, queues, retry policies
│   │   ├── ai/
│   │   │   ├── llm.py                  # Provider-agnostic LLM interface (OpenAI, Gemini)
│   │   │   ├── embeddings.py           # SentenceTransformers local embedding service
│   │   │   ├── reranker.py             # Cross-encoder reranking service
│   │   │   ├── observability.py        # Langfuse callback & trace wrapper
│   │   │   └── prompts/                # Versioned prompt templates (parsing, agent, tailoring)
│   │   ├── api/
│   │   │   └── v1/
│   │   │       ├── router.py           # Aggregates all module routers under /api/v1
│   │   │       └── health.py           # /healthz (liveness) and /readyz (DB + Redis + MinIO)
│   │   ├── modules/
│   │   │   ├── auth/                   # router, schemas, service, repository, models, dependencies
│   │   │   ├── candidates/             # router, schemas, service, repository, models
│   │   │   ├── resumes/                # router, schemas, service, repository, models, parser, tasks
│   │   │   ├── job_ingestion/          # router, schemas, service, connectors/, normalizer, tasks
│   │   │   ├── jobs/                   # router, schemas, service, repository, models
│   │   │   ├── search/                 # router, schemas, service, repository (FTS + vector + RRF)
│   │   │   ├── recommendations/        # router, schemas, service, scorer, constraints, explainer, models
│   │   │   ├── agent/                  # router, schemas, service, graph, state, tools/
│   │   │   ├── memory/                 # router, schemas, service, repository, models
│   │   │   ├── tailoring/              # router, schemas, service, repository, models, diff_engine
│   │   │   └── evaluation/             # router, schemas, service, repository, models, metrics, runner
│   │   └── workers/
│   │       └── tasks.py                # Central Celery task registration
│   └── tests/
│       ├── conftest.py                 # Pytest fixtures (DB test session, FastAPI TestClient, fakes)
│       ├── unit/                       # Pure logic tests (ranking, metrics, parsers, diffing, schemas)
│       ├── integration/                # Repository, hybrid search, migrations, Celery task tests
│       └── api/                        # End-to-end FastAPI endpoint + auth isolation tests
│
└── frontend/
    ├── package.json
    ├── tsconfig.json                   # Strict TypeScript enabled
    ├── next.config.ts
    ├── components.json                 # shadcn/ui configuration
    ├── Dockerfile
    └── src/
        ├── app/                        # Next.js App Router pages & layouts
        │   ├── layout.tsx              # Root layout, QueryProvider, Theme, Toaster
        │   ├── page.tsx                # Overview / Landing & quick status
        │   ├── login/page.tsx
        │   ├── register/page.tsx
        │   ├── profile/page.tsx        # Candidate profile & resume upload/review
        │   ├── jobs/page.tsx           # Hybrid job search & saved jobs
        │   ├── recommendations/page.tsx# Ranked matches + score breakdown + explanations
        │   ├── agent/page.tsx          # Stateful conversational career agent + preference drawer
        │   ├── tailoring/page.tsx      # Side-by-side diff & approval workflow
        │   └── analytics/page.tsx      # Retrieval & agent evaluation metrics dashboard
        ├── components/
        │   ├── ui/                     # shadcn/ui primitives
        │   ├── layout/                 # App shell, sidebar nav, auth guard
        │   ├── profile/
        │   ├── jobs/
        │   ├── agent/
        │   └── tailoring/
        ├── lib/
        │   ├── api-client.ts           # Typed fetch wrapper with JWT refresh & Zod validation
        │   ├── query-client.ts         # TanStack Query configuration
        │   └── schemas/                # Zod schemas mirroring backend Pydantic contracts
        └── hooks/                      # Feature-specific React Query hooks
```
