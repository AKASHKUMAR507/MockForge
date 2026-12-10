# MockForge — Dummy REST & GraphQL API Sandbox Platform

MockForge lets frontend, mobile, and QA engineers spin up instant stateful **REST** (`/m/:slug/*`) and **GraphQL** (`/g/:slug/graphql`) endpoints with custom request body validation, chaos/latency simulation, and a real-time **SSE Live Request Inspector**.

---

## Project Structure

```text
MockForge/
├── backend/         # Fastify + TypeScript + graphql-yoga + @graphql-tools/mock (pg + in-memory fallback)
├── frontend/        # Next.js (App Router) + TypeScript + Tailwind CSS + Monaco Editor
├── docs/            # Product & architecture specifications
└── package.json     # Monorepo convenience scripts
```

---

## Quick Start (Runs Out-of-the-Box Without PostgreSQL)

When `DATABASE_URL` is omitted, the backend automatically starts with an in-memory store pre-seeded with the `demo` project (`GET /tasks`, `POST /tasks`, `PUT /tasks/:id`, `PATCH /tasks/:id`, `DELETE /tasks/:id`, `POST /webhooks/echo`, and a starter GraphQL schema).

### 1. Start the Backend (`http://localhost:4000`)

```bash
cd backend
npm install
npm run dev
```

*(Optional)* To persist data in PostgreSQL 15+, set `DATABASE_URL` before starting:

```bash
DATABASE_URL="postgres://postgres:postgres@localhost:5432/mockforge" npm run dev
```

Tables (`projects`, `mock_endpoints`, `sandbox_records`, `graphql_configs`, `request_logs`) are automatically created on startup.

### 2. Start the Frontend (`http://localhost:3000`)

In a second terminal:

```bash
cd frontend
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

---

## Running Tests & Production Builds

```bash
# Backend TypeScript check & integration tests
npm run build:backend
npm run test:backend

# Frontend Next.js production build
npm run build:frontend
```

---

## Quick Verification with `curl`

```bash
# List pre-seeded tasks
curl http://localhost:4000/m/demo/tasks

# Trigger validation error (missing required "title") -> returns 400
curl -X POST http://localhost:4000/m/demo/tasks \
  -H "Content-Type: application/json" \
  -d '{"completed": false}'

# Create a stateful task -> returns 201 and appears live in the Inspector
curl -X POST http://localhost:4000/m/demo/tasks \
  -H "Content-Type: application/json" \
  -d '{"title": "Test live inspector", "priority": "high"}'

# Query GraphQL endpoint
curl -X POST http://localhost:4000/g/demo/graphql \
  -H "Content-Type: application/json" \
  -d '{"query":"query { ping tasks { id title completed } }"}'
```
