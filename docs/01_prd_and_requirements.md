# Product Requirements Document (PRD): MockForge (REST + GraphQL Sandbox Platform)

## 1. Product Vision
A developer-first Dummy API & Sandbox Platform that allows frontend, mobile, and QA engineers to spin up instant **REST** (`GET`, `POST`, `PUT`, `PATCH`, `DELETE`) and **GraphQL** (`Query`, `Mutation`, `Subscription`) endpoints with **custom request body validation**, **stateful virtual collections**, and a **real-time live request/response inspector** inside the web dashboard.

---

## 2. Target Users & Core Problems Solved
- **Frontend & Mobile Developers:** Unblock UI development before backend APIs are deployed.
- **QA & Automation Engineers:** Simulate edge cases (`400`, `401`, `500`, slow network latency) and inspect exact request payloads sent by client apps.
- **Webhook & Integration Testers:** Send `POST`/`PUT` payloads to a live endpoint and inspect headers, query params, and bodies in real time.

---

## 3. Core Functional Requirements

### 3.1 Workspace / Project Management
- Instant sandbox creation (with auto-generated slug, e.g., `shop-demo-8f2a`).
- Optional API Key protection (`x-api-key` header) or public mode.
- One-click **Reset Sandbox Data** (clears stateful records without deleting route definitions).
- Auto-expiry TTL for anonymous/guest projects (e.g., 72 hours).

### 3.2 REST Mock Engine (`/m/:projectSlug/*`)
- Support all standard HTTP methods: `GET`, `POST`, `PUT`, `PATCH`, `DELETE`.
- Path parameter matching (e.g., `/users`, `/users/:id`, `/orders/:orderId/items`).
- **Custom Request Body Builder (`POST`, `PUT`, `PATCH`):**
  - Users can define required fields, expected field types (`string`, `number`, `boolean`, `object`, `array`), or a JSON Schema.
  - Automatic `400 Bad Request` response with structured field error messages when incoming payloads violate the schema.
- **Two Execution Modes per Route:**
  1. **Template / Static Mode:** Returns custom status code + JSON response body with dynamic placeholders (`{{$uuid}}`, `{{$timestamp}}`, `{{$body.fieldName}}`, `{{$params.id}}`).
  2. **Stateful CRUD Mode:** Connects routes to a virtual collection (e.g., `users`). `POST` inserts a record with generated `id`; `GET` returns list or single item by `:id`; `PUT`/`PATCH` updates item; `DELETE` removes item.
- **Chaos & Network Simulation:** Configurable artificial latency (`delayMs`: `0–15000ms`) and random failure injection (`errorRate`: `0.0–1.0`).

### 3.3 GraphQL Sandbox Engine (`/g/:projectSlug/graphql`)
- Custom SDL (Schema Definition Language) editor per project.
- Automatic mock data generation for all user-defined types, `Query`, and `Mutation` fields.
- Stateful persistence option for GraphQL mutations + `Subscription` event trigger (via SSE / `graphql-ws` + manual "Emit Event" trigger button in UI).
- Built-in interactive GraphQL Explorer (GraphiQL / custom query runner).

### 3.4 Real-Time Request Log Inspector (In-App Live Feed)
- Every `REST` and `GraphQL` request hitting the sandbox must appear **live** in the dashboard within `< 500ms` via Server-Sent Events (SSE) or WebSockets.
- **Captured Details:** Protocol (`REST`/`GRAPHQL`), Method, Path, GraphQL Operation Name, Timestamp, Duration (`ms`), Response Status, Request Headers, Query Params, Request Body, and Response Body.
- **Inspector Actions:**
  - Filter by method (`GET`, `POST`, `PUT`, `DELETE`, `GRAPHQL`) and status (`2xx`, `4xx`, `5xx`).
  - **Copy as cURL** button.
  - **Replay Request** button (re-fires the exact captured request against the sandbox).
  - **Save Payload as Example** button.

---

## 4. Non-Functional Requirements & Guardrails
- **Payload Size Limit:** Max `256 KB` per incoming request body.
- **Rate Limiting:** `120 requests/minute` per project slug to prevent abuse.
- **Log Retention:** Keep the latest `250` logs per project (FIFO cleanup).
- **Security:** Mask sensitive headers (`Authorization`, `Cookie`) by default in UI with a toggle to reveal.