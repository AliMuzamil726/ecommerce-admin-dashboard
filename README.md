# Ecommerce Admin Dashboard

[![CI](https://github.com/AliMuzamil726/ecommerce-admin-dashboard/actions/workflows/ci.yml/badge.svg)](https://github.com/AliMuzamil726/ecommerce-admin-dashboard/actions/workflows/ci.yml)

A clean, white, professional admin dashboard for an online store in Pakistan — products, orders, customers and sales statistics, with login-protected APIs. Prices are in PKR and the seed data uses Pakistani customer names and cities.

![Ecommerce Admin Dashboard](https://raw.githubusercontent.com/AliMuzamil726/portfolio/main/assets/ecommerce-admin-dashboard.png)

## Demo & proof

- **Try it locally:** double-click `START_ECOMMERCE_ADMIN_DASHBOARD.bat`
  (Windows) — it sets up the environment, starts backend + frontend and opens
  the app. Sign in with the seeded demo admin login below; products, orders
  and customers are seeded sample data (PKR), created automatically on
  first run.
- **Verified by CI:** the badge above runs on every push — backend
  `pytest` suite (9 API tests: auth, order stock decrement/cancel-restore,
  duplicate SKU, validation, pagination/search/sort, CSV export) plus a
  production frontend build.
- No hosted live demo yet; the screenshot above is the real dashboard from
  the seeded demo data. The repo is deploy-ready as one service:
  `render.yaml` (Render Blueprint) builds the frontend and FastAPI serves
  it together with `/api` — Render → New → Blueprint → select this repo.
  SQLite on an ephemeral disk resets on restart, so that setup is a
  seeded demo, not production storage.

## Architecture

```mermaid
flowchart LR
    UI[React + Vite + Tailwind UI<br/>Dashboard / Products<br/>Customers / Orders] -->|REST /api + JWT Bearer| API[FastAPI backend<br/>Pydantic validation]
    API --> AUTH[Auth<br/>PBKDF2 hashing, HS256 JWT]
    API --> DB[(SQLite<br/>auto-created + seeded, PKR data)]
    API --> STOCK[Order flow<br/>create decrements stock<br/>delete restores unless cancelled]
    API --> CSV[CSV export<br/>GET /api/orders/export.csv]
    API -->|stats, charts, top products| UI
```

Every API route except `/api/health` and `/api/auth/login` requires a JWT
Bearer token. Duplicate product SKU/name and customer email return `409`,
and products/customers used by orders cannot be deleted (`409`).

## Login

- Username: `admin`
- Password: `admin123`

The seeded admin is created automatically on first run. For real deployment copy `.env.example` to `.env` and set a long random `JWT_SECRET` (tokens are HS256 JWTs, default expiry 480 minutes via `JWT_EXPIRE_MINUTES`).

## Features

- **Authentication** — login page, JWT bearer tokens stored in `localStorage`, route guard, logout; every `/api` route except `/api/health` and `/api/auth/login` returns 401 without a valid token. Passwords are hashed with salted PBKDF2-HMAC-SHA256.
- **Dashboard** — total revenue, order/product/customer counts, pending orders, low-stock count, orders-by-status and products-by-category bar charts, recent orders, top-selling products (all computed live from the database).
- **Products** — paginated list with search, add, edit, delete; SKU, category, price, stock (low stock highlighted) and Active/Inactive status. Duplicate SKU or product name returns 409.
- **Customers** — paginated list with search, add, edit, delete; name, email (format validated, unique), phone, city.
- **Orders** — paginated/searchable/sortable list with status filter and **CSV export**; create an order for a customer with multiple items — stock is checked and automatically decremented, and restored if the order is cancelled or deleted. Order status flow: Pending → Processing → Shipped → Delivered / Cancelled.
- **Validation & integrity** — Pydantic validation on all inputs (required fields, price/stock >= 0, email format, status enums) with clear 400/404/409 errors; SQLite foreign keys are enforced (`PRAGMA foreign_keys=ON`) and referenced ids are checked.
- **UI** — white professional theme, loading and empty states, delete confirmations, toast messages and inline form validation.
- SQLite database auto-creates and seeds realistic sample data on first run.

## Tech Stack

- Frontend: React + Vite + JavaScript + Tailwind CSS (single-page app, sidebar navigation)
- Backend: Python FastAPI with REST APIs, PyJWT, `sqlite3` standard library, CORS enabled
- Database: SQLite (`backend/app.db`, created automatically; override with `APP_DB_PATH`)

## Quick Start (Windows)

Double-click **`START_ECOMMERCE_ADMIN_DASHBOARD.bat`**. It checks Python/Node, creates the backend virtual environment, installs libraries when needed, starts the backend (port 8000) and frontend (port 5173) in separate windows, and opens http://127.0.0.1:5173. Then sign in with `admin` / `admin123`.

## Manual Setup

Backend:

```bash
cd backend
python -m venv .venv
.venv\Scripts\activate        # Windows  (Linux/macOS: source .venv/bin/activate)
pip install -r requirements.txt
uvicorn main:app --host 127.0.0.1 --port 8000
```

Frontend (in a second terminal):

```bash
cd frontend
npm install
npm run dev
```

Open http://127.0.0.1:5173 — Vite proxies `/api` requests to the backend on port 8000.

## Tests

```bash
cd backend
pip install -r requirements-dev.txt
python -m pytest tests -q
```

Tests use a temporary database and cover health, login (ok/wrong), 401/200 protection, the order stock decrement/cancel-restore workflow, validation errors, duplicate SKU conflicts, pagination/search/sort and CSV export.

## API Endpoints

All endpoints except health and login require `Authorization: Bearer <token>`.
List endpoints accept `page`, `page_size`, `search` (alias `q`), `sort_by`, `sort_dir` (`asc`/`desc`) and return `{items, total, page, page_size}`.

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/health` | Health check (public) |
| POST | `/api/auth/login` | Login `{username, password}` → JWT (public) |
| GET | `/api/auth/me` | Current user |
| GET | `/api/dashboard` | Stats, recent orders, charts data, top products |
| GET | `/api/products` | Paginated/searchable/sortable products |
| POST | `/api/products` | Create product (409 on duplicate SKU/name) |
| PUT | `/api/products/{id}` | Update product |
| DELETE | `/api/products/{id}` | Delete product (409 if used in orders) |
| GET | `/api/customers` | Paginated/searchable/sortable customers |
| POST | `/api/customers` | Create customer (409 on duplicate email) |
| PUT | `/api/customers/{id}` | Update customer |
| DELETE | `/api/customers/{id}` | Delete customer (409 if they have orders) |
| GET | `/api/orders?status=` | Paginated/searchable/sortable orders with items |
| GET | `/api/orders/export.csv` | Download orders as CSV (supports `search`, `status`) |
| POST | `/api/orders` | Create order `{customer_id, items:[{product_id, qty}]}` — decrements stock |
| PATCH | `/api/orders/{id}/status` | Change order status (cancelling restores stock) |
| DELETE | `/api/orders/{id}` | Delete order (restores stock unless cancelled) |

Interactive API docs: http://127.0.0.1:8000/docs

## Project Structure

```
ecommerce-admin-dashboard/
  START_ECOMMERCE_ADMIN_DASHBOARD.bat
  .env.example
  backend/   main.py, requirements.txt, requirements-dev.txt, tests/  (app.db auto-created)
  frontend/  Vite + React + Tailwind app (src/App.jsx)
```

