# Command Dashboard

Personal task management dashboard for 6 companies: Unified Paygate, Thangapanam Gold, Iraivi, Digitus360, Infinex, Personal.

## Tech Stack

| Layer    | Technology                                                        |
|----------|-------------------------------------------------------------------|
| Frontend | React 19 + Vite 6 PWA                                             |
| Styling  | Tailwind CSS v3                                                   |
| Backend  | Node.js + Express (ES modules)                                    |
| Database | Supabase (Postgres) with real-time subscriptions                  |
| AI       | Groq API (`llama-3.1-8b-instant`) for auto-tagging tasks          |
| WhatsApp | Whapi.Cloud (HTTP REST, QR-linked number): briefs, reminders, commands |
| Scheduler| node-cron (morning brief 8 AM IST, evening summary 8 PM IST, due reminders) |
| Deploy   | Hostinger VPS (Ubuntu 24.04): Docker + Traefik, nginx for the frontend |

## Features

- **Dashboard**: Eisenhower quadrant board, drag-and-drop, real-time updates, company filter, metrics bar, hours chart
- **Quick add**: bottom sheet with AI suggestion (category, priority, company, estimated hours)
- **Task detail panel**: full edit form, subtasks, time logs, history
- **Backlog** (`/backlog`): sortable and filterable table with bulk actions
- **Open tasks matrix** (`/matrix`): see below
- **People** (`/people`): add/edit/deactivate people, assign tasks
- **WhatsApp**: morning brief, evening summary, due-date reminders, and incoming commands (`done`, `add`, `snooze`, `status`)
- **Mobile**: bottom nav, PWA install banner
- **Keyboard shortcuts**: `n` quick add, `/` search (Backlog), `Esc` close panels

### Open tasks matrix

A grid of every task that is not **Done** (rows) against the days of a month (columns).

- An **X** means work was done on that task on that date.
- **Hover** an X to see the note describing the work done.
- **Click** any cell to add, edit or remove the entry and its note.
- Use the arrows to move between months; today's column is highlighted.

Data lives in the `task_work_logs` table (one row per task per date), added by migration `002`.

## Project Structure

```
/
├── client/          React Vite PWA
│   └── src/
│       ├── components/   dashboard, layout, tasks, ui
│       ├── pages/        Dashboard, Backlog, Matrix, People, Company, Tasks
│       ├── hooks/
│       └── lib/          api, supabase, constants
├── server/          Express API
│   ├── routes/      tasks, people, companies, time-logs, work-logs, ai, whatsapp
│   ├── jobs/        morning brief, evening summary, due reminder, scheduler
│   ├── lib/         groq, supabase, whatsapp clients
│   └── db/migrations/
├── shared/          Shared constants & types
└── deploy/          VPS setup and redeploy scripts, Docker config
```

## Setup

### 1. Database

Run the migrations in order in your Supabase SQL Editor:

1. `server/db/migrations/001_initial_schema.sql`: tables, indexes, RLS policies, seeds the 6 companies
2. `server/db/migrations/002_task_work_logs.sql`: daily work log for the Open tasks matrix

### 2. Environment Variables

```bash
# Server
cp server/.env.example server/.env
# Fill in: SUPABASE_URL, SUPABASE_SERVICE_KEY, GROQ_API_KEY,
#          WHAPI_TOKEN, WHAPI_API_URL, BABAJI_WHATSAPP_NUMBER, CLIENT_URL, PORT

# Client
cp client/.env.example client/.env
# Fill in: VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY
```

### 3. Install & Run

```bash
npm install            # installs all workspaces
npm run dev:server     # Express on http://localhost:3001
npm run dev:client     # Vite on http://localhost:5173 (proxies /api to :3001)
# or run both together:
npm run dev
```

### 4. Verify

- Health check: `GET http://localhost:3001/health`
- Client: `http://localhost:5173`

## API Endpoints

All routes except `/health` are under `/api`.

| Method | Path                          | Description |
|--------|-------------------------------|-------------|
| GET    | /health                       | Health check (reports Groq / WhatsApp config) |
| GET    | /api/tasks                    | List tasks (filter by company_id, status, priority_quadrant, assigned_to) |
| POST   | /api/tasks                    | Create task |
| PATCH  | /api/tasks/bulk               | Bulk update tasks |
| GET    | /api/tasks/:id                | Get task |
| GET    | /api/tasks/:id/subtasks       | List subtasks |
| GET    | /api/tasks/:id/history        | Task change history |
| PATCH  | /api/tasks/:id                | Update task |
| DELETE | /api/tasks/:id                | Delete task |
| GET    | /api/companies                | List companies |
| GET    | /api/companies/:id            | Company + tasks |
| GET    | /api/people                   | List people |
| POST   | /api/people                   | Create person |
| PATCH  | /api/people/:id               | Update person |
| POST   | /api/ai/suggest               | AI category/priority/company suggestion for a title |
| GET    | /api/time-logs                | List time logs (`task_id`) |
| GET    | /api/time-logs/summary        | Hours by person (`period`: daily, weekly, monthly) |
| POST   | /api/time-logs                | Start timer |
| PATCH  | /api/time-logs/:id/stop       | Stop timer |
| POST   | /api/companies                | Add a company (`name`, `color`) |
| GET    | /api/work-logs/matrix         | Unfinished tasks + work logs for `from`/`to` dates |
| PUT    | /api/work-logs                | Create/update a day's entry (`task_id`, `work_date`, `note`) |
| DELETE | /api/work-logs                | Remove a day's entry (`task_id`, `work_date`) |
| POST   | /api/whatsapp/incoming        | Whapi webhook for incoming messages |

## Priority Quadrants (Eisenhower Matrix)

| Q  | Label                    | Action    |
|----|--------------------------|-----------|
| 1  | Urgent + Important       | Do Now    |
| 2  | Important, Not Urgent    | Schedule  |
| 3  | Urgent, Not Important    | Delegate  |
| 4  | Low Priority             | Eliminate |

`assigned_to = null` means the task belongs to the owner.

## Deployment

Hosted on a Hostinger VPS at `pdb.infinexcorp.io` with two containers on the `n8n_default` network:

- `dashboard-frontend`: nginx:alpine serving the React build and proxying `/api/` to the server
- `dashboard-server`: node:20-alpine on port 3001

Traefik handles SSL and routing.

```bash
git push origin main
ssh root@<vps-ip>
cd /var/www/personal_dashboard && git pull origin main
cd Projects/To-Do/client && npm install --no-workspaces && npm run build
docker compose -f /docker/command-dashboard/docker-compose.yml restart dashboard-frontend
# If server code changed:
docker compose -f /docker/command-dashboard/docker-compose.yml restart dashboard-server
```

Notes:

- On the VPS, `npm install` in `client/` or `server/` needs `--no-workspaces`.
- `client/.env.production` must exist before `npm run build` (the Supabase anon key is baked into the bundle).
- Run any new SQL migration in Supabase before deploying code that depends on it.
- Helper scripts live in `deploy/` (`setup-vps.sh`, `redeploy.sh`, `push-docker-config.sh`).
