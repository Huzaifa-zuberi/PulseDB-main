# PulseDB — Music Streaming Platform

[![CI](https://github.com/Huzaifa-zuberi/PulseDB/actions/workflows/ci.yml/badge.svg)](https://github.com/Huzaifa-zuberi/PulseDB/actions/workflows/ci.yml)
[![Python](https://img.shields.io/badge/Python-3.8%2B-blue?logo=python)](https://python.org)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-14%2B-336791?logo=postgresql)](https://www.postgresql.org)
[![License](https://img.shields.io/badge/License-MIT-success)](LICENSE)
![Last Commit](https://img.shields.io/github/last-commit/Huzaifa-zuberi/PulseDB)
![Stars](https://img.shields.io/github/stars/Huzaifa-zuberi/PulseDB?style=social)

**Repo:** [Huzaifa-zuberi/PulseDB](https://github.com/Huzaifa-zuberi/PulseDB)

## Screenshots

*(Add a screenshot of the dashboard here)*

Full-stack web application: **PostgreSQL** database + **Python Flask REST API** + **browser dashboard**.

## Project Structure

```
PulseDB/
├── backend/
│   ├── app.py              # Flask REST API + serves the web frontend
│   ├── db.py               # psycopg connection helper (PostgreSQL)
│   └── requirements.txt    # Python dependencies
├── database/
│   ├── create_database.sql # Creates the "pulsedb" database
│   └── project.sql         # PostgreSQL schema, data, queries & views
├── frontend/
│   ├── templates/
│   │   └── index.html      # Jinja template for the dashboard
│   └── static/
│       ├── css/style.css   # Dashboard stylesheet
│       └── js/app.js       # Dashboard behaviour (fetch → REST API)
├── docker-compose.yml      # One-command PostgreSQL instance
└── README.md
```

---

## Setup

### 1. Database (PostgreSQL 14+)

**Option A — Docker (recommended, nothing to install locally):**

```bash
docker compose up -d
```

This starts PostgreSQL 16 on `localhost:5432`, creates the `pulsedb` database and
auto-loads `database/project.sql` on first boot.

**Option B — local PostgreSQL:**

```bash
# create the database (skip if it already exists)
psql -U postgres -d postgres -f database/create_database.sql

# load schema + data + queries + views
psql -U postgres -d pulsedb -f database/project.sql
```

The script is idempotent — it drops and recreates every object, so it can be
re-run safely. pgAdmin 4 works too: create a `pulsedb` database, then open
`database/project.sql` in the Query Tool.

> Windows: the PostgreSQL 16 installer does not put `psql` on `PATH` and no
> longer bundles pgAdmin. Use the full path, e.g.
> `& "C:\Program Files\PostgreSQL\16\bin\psql.exe" -U postgres -d pulsedb -f database\project.sql`,
> or install pgAdmin 4 separately from https://www.pgadmin.org/download/.

### 2. Backend API

```bash
cd PulseDB/backend
pip install -r requirements.txt
python app.py
```

The API and the web dashboard start at **http://localhost:5000**.

Connection settings are read from the environment (libpq standard variables):

| Variable      | Default     | Description                     |
|---------------|-------------|---------------------------------|
| `DATABASE_URL`| –           | Full connection URI (overrides everything below) |
| `PGHOST`      | `localhost` | PostgreSQL host                 |
| `PGPORT`      | `5432`      | PostgreSQL port                 |
| `PGUSER`      | `postgres`  | PostgreSQL user                 |
| `PGPASSWORD`  | `huzaifa`   | PostgreSQL password             |
| `PGDATABASE`  | `pulsedb`   | Database name                   |

Example (Windows PowerShell):

```powershell
$env:DATABASE_URL = "postgresql://postgres:huzaifa@localhost:5432/pulsedb"
python app.py
```

### 3. Frontend

The frontend is served by Flask itself — open **http://localhost:5000** in any
browser. There is no `file://` usage and no separate build step; the page
loads `frontend/static/css/style.css` and `frontend/static/js/app.js` over HTTP
and talks to the REST API on the same origin.

---

## API Endpoints

| Method | Path | Description | SQL Ref |
|--------|------|-------------|---------|
| GET | `/api/health` | Database connectivity probe | — |
| GET | `/api/songs` | All songs with artist & genre | Q1 |
| GET | `/api/trending` | Top 5 most-streamed songs | Q2 |
| GET | `/api/fans` | Users with 3+ streams | Q3 |
| GET | `/api/users` | User list for dropdown | — |
| GET | `/api/songs/list` | Song list for dropdown | — |
| POST | `/api/stream` | Record a new stream | INSERT |
| GET/POST | `/api/users` | List / create users | CRUD |
| PUT/DELETE | `/api/users/<id>` | Update / delete a user | CRUD |
| GET/POST | `/api/artists` | List / create artists | CRUD |
| PUT/DELETE | `/api/artists/<id>` | Update / delete an artist | CRUD |

---

## Dashboard Tabs

| Tab | Description |
|-----|-------------|
| **Browse Library** | Table of all songs loaded from PostgreSQL, with live search |
| **Trending & Analytics** | Top 5 songs + power users with live counts |
| **User Activity Simulator** | Record a stream via the API and watch rankings update in real time |
| **Manage Users** | Full CRUD over the `users` table |
| **Manage Artists** | Full CRUD over the `artists` table |

---

## Database Schema

| Table | Purpose |
|-------|---------|
| `users` | Subscriber profiles, subscription tier, geography |
| `artists` | Creators, genre, monthly listener metrics |
| `songs` | Track metadata, FK to `artists` |
| `playlists` | User playlists, public/private flag |
| `stream_history` | High-volume play log (FK to `users` + `songs`) |

Reusable views: `vw_trending_songs`, `vw_artist_dashboard`, `vw_public_playlists`.

---

## Tests

```bash
pip install pytest
pytest -q
```

Tests that need a database are skipped automatically when PostgreSQL is not
reachable.

---

## Architecture

```
Browser (HTML/CSS/JS)
        │  HTTP  /api/...
        ▼
Flask REST API  (backend/app.py)
        │  psycopg 3  —  parameterised SQL
        ▼
PostgreSQL 16  (database/project.sql)
```

---

## License

MIT
