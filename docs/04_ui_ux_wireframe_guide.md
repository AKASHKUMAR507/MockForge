# UI/UX Layout & Component Specification

## 1. Visual Theme & Layout
- **Theme:** Clean dark/light developer workbench (inspired by Postman, Hoppscotch, and Prisma Studio).
- **Layout:** 3-Pane Split Workspace:
  1. **Top Header (`56px`):**
     - Project Name & Slug selector dropdown + "+ New Project" button.
     - Copyable Base URL badges: `REST: /m/{slug}` and `GraphQL: /g/{slug}/graphql`.
     - Action buttons: **Reset Sandbox Data** (with confirmation), **Test Request** drawer toggle.
  2. **Left Sidebar (`260px`):**
     - **REST Endpoints Section:** List of routes with color-coded HTTP method badges (`GET` green, `POST` amber, `PUT` blue, `PATCH` purple, `DELETE` red) + `+ Add Endpoint` button.
     - **GraphQL Section:** `Schema & Explorer` tab.
  3. **Center Editor Pane (Flexible Width):**
     - **When a REST Endpoint is selected:**
       - Method dropdown + Path input (`/orders/:id`) + Save / Delete buttons.
       - Mode Toggle: `Stateful CRUD` (with Collection Name input) vs `Static / Template Response`.
       - **Sub-tabs:**
         - `Request Body Rules` (for `POST`/`PUT`/`PATCH`): Visual field builder (Field Name, Type dropdown, Required checkbox) + auto-generated Sample JSON Payload preview with "Copy cURL" button.
         - `Response Config`: Status Code selector (`200`, `201`, `400`, `401`, `404`, `500`) + Monaco JSON Editor.
         - `Simulation`: Latency slider (`0ms` – `5000ms`) + Error Rate slider (`0%` – `100%`).
     - **When GraphQL is selected:**
       - Split view: Left = Monaco SDL Editor (`type Query`, `type Mutation`, `type Subscription`) + Save Schema button; Right = Interactive Query/Mutation Runner + "Trigger Subscription Event" panel.
  4. **Right Panel (`420px` collapsible) — Live Request Log Inspector:**
     - Live indicator dot (`Connected via SSE`) + Clear Logs button + Filter pills (`ALL`, `POST`, `PUT`, `GET`, `DELETE`, `GRAPHQL`, `Errors`).
     - **Log Feed List:** Shows Method/Protocol badge, Path/Operation Name, Status pill (`201`, `400`, `500`), Duration (`24ms`), and relative time (`just now`).
     - **Selected Log Detail Drawer:**
       - Tabs: `Request Body`, `Response Body`, `Headers & Query`.
       - Quick Actions: **Replay Request**, **Copy as cURL**, **Use Body as Mock Template**.