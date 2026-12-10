# Control Plane & Runtime API Specification

## 1. Control Plane APIs (Dashboard Backend)

### 1.1 Projects
- `POST /api/projects`
  - **Request:** `{ "name": "My App API", "ttlHours": 72 }`
  - **Response (`201`):**
    ```json
    {
      "id": "uuid",
      "slug": "my-app-api-9x2k",
      "name": "My App API",
      "restBaseUrl": "http://localhost:4000/m/my-app-api-9x2k",
      "graphqlUrl": "http://localhost:4000/g/my-app-api-9x2k/graphql"
    }
    ```
- `GET /api/projects/:slug` — Fetch project details, all REST endpoints, and GraphQL config.
- `POST /api/projects/:slug/reset` — Delete all rows in `sandbox_records` for this project.

### 1.2 REST Endpoint Configuration
- `POST /api/projects/:slug/endpoints` — Create or upsert a REST mock route.
  - **Request:**
    ```json
    {
      "method": "POST",
      "pathPattern": "/users",
      "collectionName": "users",
      "isStateful": true,
      "requestSchema": {
        "required": ["name", "email"],
        "types": {
          "name": "string",
          "email": "string",
          "age": "number"
        }
      },
      "responseStatus": 201,
      "responseBody": { "message": "User created" },
      "delayMs": 0,
      "errorRate": 0
    }
    ```
- `DELETE /api/projects/:slug/endpoints/:endpointId` — Remove an endpoint.

### 1.3 GraphQL Configuration & Subscription Trigger
- `PUT /api/projects/:slug/graphql`
  - **Request:** `{ "sdlText": "type Query { ping: String! }", "mockOverrides": {} }`
- `POST /api/projects/:slug/graphql/trigger` — Manually publish a mock subscription event for testing.
  - **Request:** `{ "topic": "ITEM_CREATED", "payload": { "id": "101", "title": "Live Event" } }`

### 1.4 Live Request Logs & Replay
- `GET /api/projects/:slug/logs?limit=100&protocol=ALL&method=ALL`
- `GET /api/projects/:slug/logs/stream` — `Content-Type: text/event-stream` emitting `event: log` with JSON payload of `RequestLog`.
- `POST /api/projects/:slug/logs/:logId/replay` — Re-executes the stored request against `/m/:slug/*` or `/g/:slug/graphql` and returns the new response.

---

## 2. Dynamic Runtime Endpoints

### 2.1 REST Runtime: `ALL /m/:slug/*`
1. Extract `method` and `subPath` (everything after `/m/:slug`).
2. Find matching `mock_endpoint` using parameterized route matcher (`/users/:id` matches `/users/42`).
3. If no route matches -> return `404` and log the request.
4. Apply `delayMs` sleep and `errorRate` probabilistic `500` error.
5. For `POST`, `PUT`, `PATCH`: validate `req.body` against `requestSchema`. On failure -> return `400` with `{ "error": "Validation failed", "details": [...] }` and log it.
6. If `isStateful === true`:
   - `GET` (no `:id`): return array of records in `collectionName`.
   - `GET` (with `:id`): return matching record or `404`.
   - `POST`: create new record with `id`, merge `req.body`, return `201`.
   - `PUT` / `PATCH` (with `:id`): update record, return `200` or `404`.
   - `DELETE` (with `:id`): delete record, return `200` `{ "deleted": true, "id": "..." }`.
7. If `isStateful === false`: interpolate template variables (`{{$uuid}}`, `{{$timestamp}}`, `{{$body.x}}`, `{{$params.id}}`) in `responseBody` and return `responseStatus`.
8. Persist `RequestLog` and push to SSE stream.

### 2.2 GraphQL Runtime: `ALL /g/:slug/graphql`
1. Load `sdl_text` for `:slug` (fallback to starter SDL if not yet customized).
2. Build executable schema using `makeExecutableSchema` + `addMocksToSchema` (preserving custom resolvers and stateful mutations).
3. Execute via `graphql-yoga`.
4. Extract `operationName`, `query`, and `variables` from POST body; save `RequestLog` (`protocol: 'GRAPHQL'`) and push to SSE stream.