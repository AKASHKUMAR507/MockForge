# System Architecture & Database Schema

## 1. Tech Stack Recommendation (Optimized for AI Code Generation & Fast Deployment)
- **Monorepo Structure:**
  - `/apps/web`: Next.js (App Router) + TypeScript + Tailwind CSS + Monaco Editor (for JSON & GraphQL SDL).
  - `/apps/api`: Node.js + Fastify + TypeScript + `graphql-yoga` + `@graphql-tools/schema` + `@graphql-tools/mock`.
- **Database:** PostgreSQL 15+ (using `JSONB` for flexible schemas, stateful records, and request logs).
- **ORM:** Prisma or Drizzle ORM.
- **Realtime Transport:** Server-Sent Events (SSE) backed by in-memory `EventEmitter` (single node) or Redis Pub/Sub (multi-node).

---

## 2. High-Level Request Flow

```
Client App / Postman / cURL
        │
        ├──► REST:    ANY /m/:slug/*
        └──► GraphQL: POST/GET /g/:slug/graphql
                │
                ▼
     [ Gateway Middleware ]
     (Rate Limit, Auth Check, Timer Start)
                │
                ▼
     [ Route / Schema Resolver ]
     ├── Validate POST/PUT/PATCH Body against request_schema
     ├── Apply delay_ms & error_rate simulation
     └── Execute Stateful CRUD (sandbox_records) OR Mock Template
                │
                ▼
     [ Async Log & Broadcast ]
     ├── Insert into `request_logs`
     └── Publish event to SSE stream `/api/projects/:slug/logs/stream`
                │
                ▼
     [ Web Dashboard Live Inspector ]
```

---

## 3. PostgreSQL Database Schema

```sql
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Projects / Workspaces
CREATE TABLE projects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug VARCHAR(80) UNIQUE NOT NULL,
  name VARCHAR(120) NOT NULL,
  auth_required BOOLEAN NOT NULL DEFAULT FALSE,
  api_key VARCHAR(128),
  expires_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- REST Mock Endpoints
CREATE TABLE mock_endpoints (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  method VARCHAR(10) NOT NULL CHECK (method IN ('GET', 'POST', 'PUT', 'PATCH', 'DELETE')),
  path_pattern VARCHAR(255) NOT NULL,
  collection_name VARCHAR(100),
  is_stateful BOOLEAN NOT NULL DEFAULT FALSE,
  request_schema JSONB,
  response_status INT NOT NULL DEFAULT 200,
  response_body JSONB NOT NULL DEFAULT '{}'::jsonb,
  delay_ms INT NOT NULL DEFAULT 0 CHECK (delay_ms >= 0 AND delay_ms <= 15000),
  error_rate REAL NOT NULL DEFAULT 0 CHECK (error_rate >= 0 AND error_rate <= 1),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (project_id, method, path_pattern)
);

-- Stateful Virtual Records
CREATE TABLE sandbox_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  collection_name VARCHAR(100) NOT NULL,
  data JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_sandbox_records_lookup ON sandbox_records (project_id, collection_name);

-- GraphQL Schema & Mock Rules
CREATE TABLE graphql_configs (
  project_id UUID PRIMARY KEY REFERENCES projects(id) ON DELETE CASCADE,
  sdl_text TEXT NOT NULL,
  mock_overrides JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Incoming Request Logs
CREATE TABLE request_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  protocol VARCHAR(10) NOT NULL CHECK (protocol IN ('REST', 'GRAPHQL')),
  method VARCHAR(10) NOT NULL,
  path TEXT NOT NULL,
  operation_name VARCHAR(120),
  headers JSONB NOT NULL DEFAULT '{}'::jsonb,
  query_params JSONB NOT NULL DEFAULT '{}'::jsonb,
  request_body JSONB,
  response_status INT NOT NULL,
  response_body JSONB,
  duration_ms INT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_request_logs_project_time ON request_logs (project_id, created_at DESC);
```