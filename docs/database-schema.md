# CareerOS — Database ER Diagram & Schema Specification

All tables reside in PostgreSQL 16 with the `pgvector` extension enabled. Primary keys use `UUID` (`uuid_generate_v4()` / Python `uuid4`), and all user-owned entities enforce `user_id` scoping at the repository and service layers.

## 1. Entity-Relationship Diagram

```mermaid
erDiagram
    USERS ||--o| CANDIDATE_PROFILES : owns
    USERS ||--o{ RESUMES : uploads
    USERS ||--o{ CANDIDATE_PREFERENCES : sets
    USERS ||--o{ SAVED_JOBS : bookmarks
    USERS ||--o{ CONVERSATIONS : initiates
    USERS ||--o{ TAILORED_RESUMES : requests
    USERS ||--o{ RECOMMENDATION_LOGS : receives

    CANDIDATE_PROFILES ||--o{ RESUMES : source_for
    CANDIDATE_PREFERENCES ||--o{ PREFERENCE_HISTORY : audited_by

    JOBS ||--o{ SAVED_JOBS : referenced_in
    JOBS ||--o{ RECOMMENDATION_LOGS : scored_in
    JOBS ||--o{ TAILORED_RESUMES : targeted_by
    JOBS ||--o{ EVAL_JUDGMENTS : judged_in

    RESUMES ||--o{ TAILORED_RESUMES : base_for
    CONVERSATIONS ||--o{ MESSAGES : contains
    CONVERSATIONS ||--o{ CANDIDATE_PREFERENCES : inferred_from

    EVAL_QUERIES ||--o{ EVAL_JUDGMENTS : has
```

## 2. Core Tables & Indexing Strategy

### 2.1 Identity & Candidate Domain
- **`users`**: `id (PK)`, `email (UNIQUE, indexed)`, `hashed_password`, `full_name`, `is_active`, `created_at`, `updated_at`.
- **`candidate_profiles`**: `id (PK)`, `user_id (UNIQUE FK -> users.id)`, `headline`, `summary`, `location`, `years_experience (float)`, `current_title`, `desired_roles (JSONB)`, `skills (JSONB)`, `education (JSONB)`, `experience (JSONB)`, `projects (JSONB)`, `achievements (JSONB)`, `links (JSONB)`, `profile_embedding (vector(384))`, `created_at`, `updated_at`.
- **`resumes`**: `id (PK)`, `user_id (FK)`, `candidate_id (FK)`, `filename`, `content_type`, `storage_key`, `file_size_bytes`, `sha256_hash`, `raw_text`, `parsed_json (JSONB)`, `parse_status`, `parse_error`, `is_primary`, `created_at`, `updated_at`.

### 2.2 Preference & Conversational Memory Domain
- **`candidate_preferences`**:
  - `id (PK)`, `user_id (FK)`
  - `preference_type`: `'hard_constraint' | 'soft_preference'`
  - `source`: `'explicit' | 'inferred'`
  - `status`: `'active' | 'pending_confirmation' | 'rejected' | 'superseded'`
  - `category`: `'location' | 'remote_policy' | 'salary_min' | 'employment_type' | 'role' | 'industry' | 'company_size' | 'visa' | 'other'`
  - `key (text)`, `value (JSONB)`, `confidence (float)`, `reason (text)`
  - `conversation_id (nullable FK -> conversations.id)`
  - Partial unique/index on `(user_id, category, key)` where `status = 'active'`.
- **`preference_history`**: `id (PK)`, `preference_id (FK)`, `user_id (FK)`, `action`, `previous_value (JSONB)`, `new_value (JSONB)`, `actor ('user'|'agent')`, `reason`, `created_at`.
- **`conversations`**: `id (PK)`, `user_id (FK)`, `title`, `summary`, `langgraph_thread_id (UNIQUE)`, `created_at`, `updated_at`.
- **`messages`**: `id (PK)`, `conversation_id (FK)`, `user_id (FK)`, `role`, `content`, `tool_calls (JSONB)`, `tool_call_id`, `tool_name`, `token_usage (JSONB)`, `latency_ms`, `trace_id`, `created_at`.

### 2.3 Jobs, Search & Recommendations Domain
- **`jobs`**:
  - `id (PK)`, `source`, `external_id`, `content_hash`
  - `title`, `company`, `location`, `remote_type`, `employment_type`, `experience_level`
  - `min_years_experience (float)`, `max_years_experience (float)`
  - `salary_min (int)`, `salary_max (int)`, `salary_currency (varchar(8))`
  - `description_raw`, `description_clean`
  - `required_skills (JSONB)`, `preferred_skills (JSONB)`, `benefits (JSONB)`
  - `apply_url`, `posted_at`, `expires_at`, `is_active`
  - `search_vector (TSVECTOR)` — weighted A (`title`, `company`), B (`required_skills`), C (`description_clean`)
  - `embedding (vector(384))`
  - Constraints & Indexes: `UNIQUE (source, external_id)`, `GIN (search_vector)`, `HNSW (embedding vector_cosine_ops)`, `BTREE (is_active, remote_type, employment_type)`.
- **`job_ingestion_runs`**: `id (PK)`, `source`, `status`, `items_fetched`, `items_created`, `items_updated`, `items_skipped`, `error_message`, `started_at`, `finished_at`.
- **`saved_jobs`**: `id (PK)`, `user_id (FK)`, `job_id (FK)`, `status`, `notes`, `created_at`, `updated_at`, `UNIQUE (user_id, job_id)`.
- **`recommendation_logs`**: `id (PK)`, `user_id (FK)`, `job_id (FK)`, `query_context (JSONB)`, `total_score`, `score_breakdown (JSONB)`, `hard_constraints_passed (bool)`, `constraint_violations (JSONB)`, `explanation`, `created_at`.

### 2.4 Resume Tailoring & Evaluation Domain
- **`tailored_resumes`**: `id (PK)`, `user_id (FK)`, `resume_id (FK)`, `job_id (FK)`, `status ('draft'|'approved'|'rejected')`, `skill_gaps (JSONB)`, `matched_skills (JSONB)`, `sections_diff (JSONB)`, `tailored_summary`, `tailored_markdown`, `approval_notes`, `approved_at`, `created_at`, `updated_at`.
- **`eval_queries`**: `id (PK)`, `name`, `candidate_profile_snapshot (JSONB)`, `query_text`, `constraints (JSONB)`, `created_at`.
- **`eval_judgments`**: `id (PK)`, `eval_query_id (FK)`, `job_id (FK)`, `relevance_grade (int 0..3)`, `notes`.
- **`eval_runs`**: `id (PK)`, `run_name`, `retrieval_mode`, `k`, `metrics (JSONB)`, `agent_metrics (JSONB)`, `config (JSONB)`, `created_at`.

## 3. Migration Policy
- Schema changes are strictly managed through Alembic revisions (`backend/alembic/versions/`).
- Initial migration enables `pgvector` (`CREATE EXTENSION IF NOT EXISTS vector`) and creates baseline tables incrementally per phase.
