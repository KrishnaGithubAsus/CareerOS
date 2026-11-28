# CareerOS — System Architecture

## 1. Architectural Style

CareerOS is designed as a **Modular Monolith with Clean Architecture** and strict domain boundaries.

- **Single deployable API (`backend/app`)** plus **async Celery workers** sharing domain services, rather than premature microservices.
- **Domain isolation**: Each business capability lives in `backend/app/modules/<domain>` with clear separation between HTTP controllers (`router.py`), DTOs (`schemas.py`), business logic (`service.py`), persistence (`repository.py`), and ORM entities (`models.py`).
- **Safety boundary for AI**: The LLM / LangGraph agent **never** executes raw SQL or directly mutates database state. Every action flows through validated, user-scoped application services invoked by typed LangGraph tools.
- **Deterministic recommendation core**: Filtering, scoring, and ranking live in `modules/recommendations` independent of the LLM, making ranking reproducible, explainable, and testable offline.

## 2. System Architecture Diagram

```mermaid
flowchart TB
    User["Candidate / User Browser"]

    subgraph Frontend["Next.js App Router Frontend (TypeScript + Tailwind + shadcn/ui)"]
        UI["Pages: Dashboard, Profile, Jobs, Recommendations, Agent Chat, Tailoring, Analytics"]
        TQ["TanStack Query + Zod API Client"]
        UI --> TQ
    end

    User --> UI

    subgraph Backend["FastAPI Modular Monolith (Python 3.12)"]
        GW["API Gateway /api/v1 + Auth Middleware + OTel + Error Handler"]
        subgraph Modules["Domain Modules"]
            AUTH["auth"]
            CAND["candidates"]
            RES["resumes"]
            ING["job_ingestion"]
            JOBS["jobs"]
            SEARCH["search (FTS + Vector + RRF)"]
            REC["recommendations (Filter + Score + Rerank)"]
            AGENT["agent (LangGraph StateGraph + Tools)"]
            MEM["memory (Conversations + Preferences)"]
            TAILOR["tailoring (Skill Gap + Grounded Diff)"]
            EVAL["evaluation (IR Metrics + Agent Telemetry)"]
        end
        AI["AI Abstraction Layer (OpenAI / Gemini, SentenceTransformers, CrossEncoder, Langfuse)"]
    end

    TQ -->|HTTPS / REST + SSE| GW
    GW --> Modules
    Modules --> AI

    subgraph Workers["Async Processing"]
        CELERY["Celery Workers (Resume Parse, Job Ingestion, Embedding Indexing)"]
    end

    subgraph Infra["Stateful Infrastructure"]
        PG["PostgreSQL 16 + pgvector (Relational + FTS GIN + HNSW Vector + LangGraph Checkpoints)"]
        REDIS["Redis 7 (Cache + Celery Broker/Backend + Rate Limiting)"]
        MINIO["MinIO / S3 (Uploaded Resumes PDF/DOCX)"]
        LF["Langfuse (LLM Traces, Prompts, Token & Latency Analytics)"]
    end

    Modules --> PG
    Modules --> REDIS
    RES --> MINIO
    RES -->|Enqueue| REDIS
    ING -->|Enqueue| REDIS
    REDIS --> CELERY
    CELERY --> PG
    CELERY --> MINIO
    CELERY --> AI
    AI -->|Async Traces| LF
```

## 3. Component Responsibilities & Interaction Flows

### 3.1 Module Responsibilities

| Module | Owns | Key Dependencies |
| :--- | :--- | :--- |
| `auth` | User registration, login, Argon2 password hashing, JWT issuance & verification, `get_current_user` dependency | `core.security`, `users` table |
| `candidates` | Structured `CandidateProfile` CRUD, skill/experience/education/project editing | `auth`, `ai` (profile embedding) |
| `resumes` | Presigned/multipart upload to S3/MinIO, SHA-256 dedup, async PDF/DOCX extraction, LLM-assisted structured parsing into Pydantic schemas | `infrastructure.storage`, `celery`, `candidates` |
| `job_ingestion` | Connectors for permitted APIs (Greenhouse, Lever, Remotive, USAJobs) + CSV/JSON import, normalization, skill/salary/location extraction, deduplication | `jobs`, `celery`, `ai` (embeddings) |
| `jobs` | Normalized job catalog, saved jobs (`saved`, `applied`, `interviewing`, `archived`), job detail retrieval | `search` |
| `search` | PostgreSQL `tsvector` keyword search, `pgvector` cosine similarity search, Reciprocal Rank Fusion (RRF) hybrid retrieval | `jobs`, `ai.embeddings` |
| `recommendations` | Hard-constraint filter engine, deterministic multi-factor scorer (skill overlap, semantic score, experience fit, soft preference match), optional CrossEncoder reranker, structured explanations | `candidates`, `memory`, `search`, `ai.reranker` |
| `agent` | LangGraph `StateGraph` agent, tool registry (`search_jobs`, `get_job_details`, `update_preferences`, `get_candidate_profile`, `compare_jobs`, `save_job`, `tailor_resume`), PostgreSQL checkpointing, retry/error boundaries | `ai.llm`, `memory`, `search`, `recommendations`, `jobs`, `tailoring` |
| `memory` | Conversations, message history, structured `CandidatePreference` store (`hard_constraint` vs `soft_preference`, `explicit` vs `inferred`, `pending_confirmation` vs `active`), `PreferenceHistory` audit log | `candidates` |
| `tailoring` | Resume-to-JD skill-gap analysis, grounded diff generation (never fabricating metrics/experience), explicit user approval workflow | `resumes`, `candidates`, `jobs`, `ai.llm` |
| `evaluation` | Offline IR evaluation (`Precision@K`, `Recall@K`, `NDCG@K`, `MRR`), constraint violation rate, ablation runner (`keyword` vs `vector` vs `hybrid`), tool/latency/token telemetry aggregation | `search`, `recommendations`, `agent`, `langfuse` |

### 3.2 Key Interaction Flows

#### Flow A: Resume Upload & Profile Hydration
```mermaid
sequenceDiagram
    actor U as User
    participant FE as Next.js UI
    participant API as FastAPI (resumes)
    participant S3 as MinIO / S3
    participant Q as Redis / Celery
    participant AI as LLM Structured Output + Embeddings
    participant DB as PostgreSQL

    U->>FE: Upload PDF/DOCX resume
    FE->>API: POST /api/v1/resumes/upload
    API->>S3: Store raw object (SHA-256 keyed)
    API->>DB: Insert Resume (status=pending)
    API->>Q: Enqueue parse_resume_task(resume_id)
    API-->>FE: 202 Accepted (resume_id, status=pending)
    Q->>AI: Extract raw text (pypdf/python-docx) -> Structured CandidateProfile JSON
    Q->>AI: Generate 384-d profile embedding
    Q->>DB: Update Resume (completed) + Upsert CandidateProfile
    FE->>API: Poll GET /api/v1/resumes/{id}
    API-->>FE: Parsed profile ready for review & editing
```

#### Flow B: Hybrid Search & Deterministic Recommendation
```mermaid
sequenceDiagram
    participant C as Caller (UI or Agent Tool)
    participant REC as recommendations.service
    participant MEM as memory.service
    participant SRCH as search.service
    participant DB as PostgreSQL + pgvector
    participant RR as CrossEncoder Reranker

    C->>REC: recommend_jobs(user_id, query, top_k)
    REC->>MEM: Load active hard_constraints & soft_preferences
    REC->>SRCH: hybrid_search(profile_embedding + query, candidate_pool=100)
    SRCH->>DB: FTS tsvector rank + pgvector cosine + RRF fusion
    DB-->>SRCH: Top candidate jobs
    REC->>REC: Apply hard constraints (reject violations, record reasons)
    REC->>REC: Deterministic score = w_sem*semantic + w_skill*skill_overlap + w_exp*exp_fit + w_pref*soft_pref
    REC->>RR: Rerank top 25 candidates (optional/configurable)
    REC-->>C: Ranked recommendations + score breakdown + evidence explanations
```

#### Flow C: Stateful Agent & Preference Memory
```mermaid
sequenceDiagram
    actor U as User
    participant API as FastAPI (agent)
    participant LG as LangGraph StateGraph
    participant LLM as LLM Provider (Tool Calling)
    participant TOOLS as Validated App Services
    participant MEM as PostgreSQL (Memory + Checkpoints)

    U->>API: POST /api/v1/agent/conversations/{id}/messages
    API->>MEM: Load active preferences & candidate profile summary
    API->>LG: Invoke graph with thread_id + user_id context
    LG->>LLM: System prompt + conversation + tool schemas
    LLM-->>LG: Tool call(s) e.g. search_jobs / update_preferences
    LG->>TOOLS: Execute tool via domain service (user_id enforced)
    alt Uncertain inferred preference
        TOOLS->>MEM: Save with source=inferred, status=pending_confirmation
    else Explicit user constraint
        TOOLS->>MEM: Save with source=explicit, status=active + append PreferenceHistory
    end
    TOOLS-->>LG: Structured tool result
    LG->>LLM: Synthesize grounded response with job citations
    LG->>MEM: Persist checkpoint + assistant message + token/latency telemetry
    API-->>U: Response + tool audit metadata + pending preference confirmations
```
