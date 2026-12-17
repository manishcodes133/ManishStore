# ManishStore

An e-commerce store for consumer electronics, being rebuilt from a 2024 Vite prototype into a full-stack application.

| Folder | What it is | Status |
|---|---|---|
| [`frontend/`](frontend/) | Next.js 16 (App Router), TypeScript, Tailwind CSS v4, Framer Motion, Lucide | Phases 2–3 done |
| [`backend/`](backend/) | FastAPI, SQLAlchemy 2, Alembic, MySQL 8.4, Redis 7 | Phase 4 done: catalogue API |
| [`legacy/`](legacy/) | The original HTML/CSS/JS + Vite 5 site, kept unchanged | Still runs |
| [`docs/`](docs/) | [Architecture & plan](docs/ARCHITECTURE.md), [design system](docs/DESIGN-SYSTEM.md) | |

## Run the frontend

Requires Node.js 20.19 or later (needed by ESLint 10; Next.js itself needs 20.9 or later).

```bash
cd frontend
cp .env.example .env.local   # optional: the defaults work for local development
npm install
npm run dev                  # http://localhost:3000
npm run build && npm start   # production build
npm run lint
```

By default the catalogue is served from development seed data (`CATALOG_SOURCE=fixtures`), so the frontend runs without the backend. To read from FastAPI, put this in `frontend/.env.local`:

```bash
CATALOG_SOURCE=api
API_BASE_URL=http://127.0.0.1:8000/api/v1   # use your API_PORT
```

In API mode the backend must be running during `npm run build`, because product pages are prerendered from it.

Accounts, the cart and checkout always need the backend, whatever `CATALOG_SOURCE` says. The backend's `CORS_ORIGINS` must include the site's origin (for example `http://localhost:3000`).

## Run the backend (Docker)

Requires Docker with Compose v2.

```bash
cp .env.example .env          # then set real passwords; .env is git-ignored
docker compose up -d --build  # MySQL, Redis and the API; migrations run on start
docker compose exec backend python -m app.db.seed   # development data and coupons WELCOME10, FLAT500 (refuses in production)
docker compose exec backend python -m app.scripts.create_admin --email you@example.com   # optional: an admin account
```

`.env` must set `JWT_SECRET` (at least 32 characters; see `.env.example`).

- API docs: http://localhost:8000/api/v1/docs (Swagger UI) and `/api/v1/openapi.json`
- Health: `/api/v1/health/live` and `/api/v1/health/ready` (checks MySQL and Redis)
- If port 8000 or 3306 is taken, change `API_PORT` or `MYSQL_PORT` in `.env`.

## Backend development and tests

Requires Python 3.12 or later and the MySQL container from Compose (tests use a separate `manishstore_test` database that Compose creates).

```bash
cd backend
python -m venv .venv && . .venv/Scripts/activate   # macOS/Linux: . .venv/bin/activate
pip install -r requirements.txt -r requirements-dev.txt
alembic upgrade head
uvicorn app.main:app --reload --port 8000
pytest
ruff check . && ruff format --check .
```

## Run the legacy site

```bash
cd legacy && npm install && npm run dev   # http://localhost:5173
```
