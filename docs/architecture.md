# Architecture

## Overview

The app is a small monorepo with a browser frontend, a local API, and a shared contracts package:

```text
.
├── apps
│   ├── api
│   │   ├── data
│   │   │   └── gtd.sqlite
│   │   ├── drizzle
│   │   │   └── 0000_init.sql
│   │   └── src
│   │       ├── db
│   │       ├── repositories
│   │       ├── routes
│   │       └── server.ts
│   └── web
│       └── src
│           ├── app
│           ├── features
│           └── routes
├── docs
├── docker
│   ├── api.Dockerfile
│   ├── web.Dockerfile
│   └── web
│       └── nginx.conf
├── docker-compose.yml
├── packages
│   └── contracts
└── e2e
```

## Tooling

### Frontend

- React
- TypeScript
- ESLint
- Vite
- React Router
- TanStack Query
- dnd-kit
- React Hook Form

### Backend

- Node.js
- Fastify
- TypeScript
- ESLint
- SQLite via `better-sqlite3`
- Drizzle schema/bootstrap files
- Zod

### Testing

- Vitest for unit tests across the workspace
- `happy-dom` for frontend tests
- disposable SQLite databases for backend repository tests
- Fastify route tests via `app.inject()`
- Playwright for browser smoke tests

### Container Runtime

- Docker Compose runs the API and web app as separate services.
- `docker/api.Dockerfile` runs the Fastify API with the Node.js LTS version pinned in `.nvmrc`.
- `docker/web.Dockerfile` builds the Vite app and serves static assets from Nginx.
- `docker/web/nginx.conf` proxies `/api` from the web container to the API service on the internal Compose network.
- Nginx basic auth protects both the React app and proxied `/api` routes.
- Compose reads `.env` by default for host port and data-root settings.

## Core Domain Model

### Ticket

- global across the whole app
- has a global `statusKey`
- has a single global `uiOrder`
- has many labels
- can be archived

Statuses are global rather than board-scoped. The seeded defaults are `todo`, `in_progress`, and `done`, but boards can also introduce additional statuses.

### Label

- global across the whole app
- unique by normalized name
- can be attached to tickets
- can also be used in board filters

### Board

- a saved view over global tickets
- has metadata: name, description, slug, `isDefault`, `isPinned`, `showPriorityColors`, `collapseMenusByDefault`, `swimlaneLayout`, `swimlaneLabelOrder`, `isSystem`
- exactly one board is the default board
- pinned boards appear as shortcuts under the primary header navigation
- boards can opt in or out of priority colour stripes on ticket cards
- boards can default the header and search panels to collapsed
- boards can default to no swimlanes or label swimlanes
- boards store custom label swimlane ordering
- regular boards own columns
- regular boards can optionally filter visible tickets by one or more labels
- regular boards can optionally define one default label for newly created tickets; this is separate from the visibility filter
- one built-in system board always exists

System board behavior:

- the system board is a special cross-ticket view rather than a normal configurable board
- it always shows exactly two columns: `Active` and `Done`
- `Active` groups all non-completed tickets
- `Done` groups all completed tickets
- its column configuration, label filter, and default label are not editable in the board settings UI

### Column

- regular columns belong to one board
- has a display name and position
- maps to exactly one `statusKey`
- determines how tickets are grouped on that board

## Persistence Model

The SQLite schema currently stores:

- `boards`
- `columns`
- `labels`
- `board_label_filters`
- `statuses`
- `tickets`
- `ticket_labels`

Important implementation detail:

- old single-board data is migrated forward in `apps/api/src/db/client.ts`
- legacy `tickets.board_id` / `tickets.column_id` data is converted into global `tickets.status_key`
- legacy board-scoped labels are merged into global labels by normalized name
- legacy boards with exactly one label filter use that label as their default label after migration
- older databases are backfilled with board defaults such as `isDefault`, pinned/default system-board flags, priority-colour settings, collapsed-menu settings, swimlane settings, and status metadata

Runtime database locations:

- local dev default: `apps/api/data/gtd.sqlite`
- Playwright default: `apps/api/data/gtd.e2e.sqlite`
- Docker default: `/opt/docker/gtd/api/data/gtd.sqlite` mounted into the API container at `/data/gtd.sqlite`

## API Shape

### Boards

- `GET /api/boards`
- `POST /api/boards`
- `GET /api/boards/:boardId`
- `PATCH /api/boards/:boardId`
- `PATCH /api/boards/:boardId/swimlane-order`
- `DELETE /api/boards/:boardId`
- `GET /api/boards/:boardId/tickets`
- `GET /api/boards/slug/:boardSlug`
- `GET /api/boards/slug/:boardSlug/tickets`
- `POST /api/boards/:boardId/tickets`
- `POST /api/boards/:boardId/archive-done`

### Labels

- `GET /api/labels`
- `PATCH /api/labels/:labelId`
- `DELETE /api/labels/:labelId`

### Statuses

- `GET /api/statuses`
- `POST /api/statuses`

### Insights

- `GET /api/insights`

### Tickets

- `PATCH /api/tickets/:ticketId`
- `DELETE /api/tickets/:ticketId`
- `POST /api/tickets/:ticketId/reposition`

### Test-only

When `GTD_ENABLE_TEST_ROUTES=true`:

- `POST /api/test/reset`

## Ordering Strategy

`uiOrder` is global to all tickets.

Current behavior:

- drag/drop within filtered results reorders against the visible subset only
- moving between columns updates both `statusKey` and `uiOrder`
- new tickets append at the end of the global order

Current implementation strategy:

- large integer gaps starting at `1_000_000`
- midpoint insertion between neighbors
- full rebalance when no numeric gap remains

## Frontend Structure

### Routes

- `BoardPage.tsx`: board view, filters, ticket modal state, drag/drop
- `HomePage.tsx`: board finder and page shortcuts
- `BoardsPage.tsx`: board list
- `BoardEditPage.tsx`: board create/edit form
- `LabelsPage.tsx`: global label management
- `InsightsPage.tsx`: completion metrics dashboard
- `HelpPage.tsx`: keyboard shortcuts and board interaction notes

### Feature Areas

- `features/board`: API client, DnD helpers, board finder, keyboard helpers, swimlane helpers, board column rendering
- `features/filters`: collapsible search/filter panel
- `features/layout`: shared header/navigation/theme picker
- `features/tickets`: ticket card, sortable wrapper, modal form

Notable board-view behaviors:

- board-configured swimlanes can group tickets by first non-implicit label
- swimlane label order is stored per board; lanes without explicit order sort by name, and `Unlabeled` renders last
- swimlane order can be adjusted from the board view and is persisted through `PATCH /api/boards/:boardId/swimlane-order`
- column collapse preferences are saved in browser local storage by board ID and column status key
- tabs open to the same app address and board update when another tab changes column visibility
- priority stripe visibility starts from the board setting, and Shift+P saves an override in browser local storage by board ID and syncs it across tabs
- compact cards can be expanded individually
- compact and full ticket views can be toggled globally per board session
- board shortcuts support arrow-key selection, Vim-style title cursor movement, tagging, quick moves, quick priority changes, quick ticket creation, inline title editing, and modal editing
- tickets created with keyboard shortcuts start at Medium priority
- hashtags in ticket titles are converted to labels on create/edit while the saved title is stripped of the hashtags
- the system board maps its `Active` / `Done` UI back to real ticket statuses when creating, editing, or dragging tickets

## Current Runtime Notes

- default API URL: `http://127.0.0.1:3001`
- default frontend URL: `http://localhost:3000`
- dev scripts keep those ports stable by stopping existing listeners first
- Playwright uses `apps/api/data/gtd.e2e.sqlite` so local dev data is not touched
- Docker Compose defaults to web port `3000`, API port `3001`, and data root `/opt/docker/gtd`
- Docker host ports and data root can be overridden with `GTD_WEB_PORT`, `GTD_API_PORT`, and `GTD_DOCKER_ROOT`
