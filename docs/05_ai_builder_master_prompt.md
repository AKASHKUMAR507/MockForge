# Master Prompt for AI Coding Assistant (Copy & Paste This to Build the Project)

> **Instructions for User:** Copy the prompt below and paste it into your AI coding tool (Cursor, Windsurf, Claude Code, Bolt, etc.) along with `01_PRD.md`, `02_ARCHITECTURE_AND_DB.md`, `03_API_SPECIFICATION.md`, and `04_UI_UX_SPEC.md`.

---

## Prompt to Copy:

```text
You are a senior full-stack engineer. Build the complete "MockForge" Dummy API & GraphQL Sandbox Platform following the attached specifications (`01_PRD.md`, `02_ARCHITECTURE_AND_DB.md`, `03_API_SPECIFICATION.md`, `04_UI_UX_SPEC.md`).

### Tech Stack & Structure
Create a clean monorepo (or single full-stack repository) with:
1. `backend/`: Node.js + Fastify + TypeScript + PostgreSQL (via Prisma or pg) + `graphql-yoga` + `@graphql-tools/schema` + `@graphql-tools/mock`. (Include an automatic in-memory fallback store if `DATABASE_URL` is not provided so it runs immediately out-of-the-box).
2. `frontend/`: Next.js (App Router) + TypeScript + Tailwind CSS + Lucide Icons + Monaco Editor (`@monaco-editor/react`).

### Build Order (Execute Step-by-Step)
- **Step 1 (Backend Core & Runtime):**
  - Implement project CRUD, REST endpoint CRUD, stateful virtual collections (`GET`, `POST`, `PUT`, `PATCH`, `DELETE` with `:param` matching), custom request body validation (`required` fields & `types` check returning `400` with details), latency/error simulation, and template variable interpolation (`{{$uuid}}`, `{{$timestamp}}`, `{{$body.*}}`).
  - Implement GraphQL dynamic endpoint (`/g/:slug/graphql`) supporting custom SDL, auto-mocked `Query`/`Mutation`, stateful mutations, and `Subscription` events.
  - Implement real-time Request Log capture and SSE streaming (`/api/projects/:slug/logs/stream`) + request replay endpoint.
- **Step 2 (Frontend 3-Pane Workbench):**
  - Build the Top Bar (project switcher, copyable REST & GraphQL URLs, Reset Sandbox button).
  - Build the Left Sidebar (REST endpoints list with method badges + GraphQL tab).
  - Build the Center Editor:
    - REST Endpoint Editor with visual `POST`/`PUT` Request Body Schema Builder, Response JSON editor, Stateful CRUD toggle, and Latency/Error sliders.
    - GraphQL SDL Editor + built-in interactive Query/Mutation test runner + Subscription trigger button.
  - Build the Right Live Request Log Inspector subscribed to the SSE stream, with live updates, filters, JSON viewers for Request/Response bodies, "Copy as cURL", and "Replay Request".
- **Step 3 (Seed Data & DX):**
  - Pre-seed a `"demo"` project with sample `GET /tasks`, `POST /tasks` (with required `title` validation), `PUT /tasks/:id`, `DELETE /tasks/:id`, and a starter GraphQL schema so the user can test everything immediately on first load.
  - Provide clear `README.md` instructions to run both backend and frontend locally.

Start by setting up the project folder structure and implementing Step 1 (Backend Core & Runtime) cleanly with full TypeScript types.
```