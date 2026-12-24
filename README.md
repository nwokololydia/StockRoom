# StockRoom

StockRoom Phase 1 provides a minimal inventory-core vertical slice for Kovai Build
Mart: PostgreSQL-backed inventory summary data, staff authentication, and a
React staging screen.

## Local development

Backend:

```powershell
cd backend
npm install
npm run prisma:generate
npm run prisma:migrate:deploy
npm run prisma:seed
npm run dev
```

Frontend:

```powershell
cd frontend
npm install
npm run dev
```

Copy `backend/.env.example` to `backend/.env` and `frontend/.env.example` to
`frontend/.env`. Set `DATABASE_URL` to a PostgreSQL database and
`JWT_SECRET` to a long random value.

## Docker Desktop

Start the full local stack with:

```powershell
docker compose up -d --build postgres redis backend frontend
```

The frontend is available at `http://localhost:5173`, the backend at
`http://localhost:4000`, PostgreSQL at `localhost:5432`, and Redis at
`localhost:6379`. The frontend image is built with
`VITE_API_URL=http://localhost:4000`, so the browser calls the backend through
the host port `4000`.

Check the containers with:

```powershell
docker compose ps postgres redis backend frontend
docker compose exec redis redis-cli ping
curl.exe http://localhost:4000/health
```

## Staging on Render

The root [`render.yaml`](render.yaml) Blueprint creates:

- `stockroom-db`: managed PostgreSQL
- `stockroom-backend`: Node Web Service from `backend/`
- `stockroom-frontend`: Static Site from `frontend/`

Before pushing, create the Blueprint and paste these environment variables in
the Render dashboard. The Blueprint already supplies `DATABASE_URL` from the
managed database.

### Exact backend values

| Variable | Value |
| --- | --- |
| `DATABASE_URL` | Select **From database** -> `stockroom-db` -> `connectionString` |
| `JWT_SECRET` | A new random secret of at least 32 characters |
| `FRONTEND_URL` | `https://stockroom-frontend.onrender.com` |
| `ALLOWED_ORIGINS` | `http://localhost:5173,https://stockroom-frontend.onrender.com` |
| `NODE_ENV` | `production` |

Optional seed overrides:

| Variable | Default |
| --- | --- |
| `SEED_STAFF_EMAIL` | `staff@kovaibuildmart.com` |
| `SEED_STAFF_PASSWORD` | `StockRoom123!` |

### Exact frontend value

| Variable | Value |
| --- | --- |
| `VITE_API_URL` | `https://stockroom-backend.onrender.com` |

The Blueprint build command runs `prisma migrate deploy`, then the idempotent
seed script, before compiling the backend. If you use dashboard-created
services instead of the Blueprint, run these commands in the backend Render
Shell after the first deploy:

```powershell
npm run prisma:migrate:deploy
npm run prisma:seed
```

The staging credentials are:

- Email: `staff@kovaibuildmart.com`
- Password: `StockRoom123!`

The seed creates Kovai Build Mart, a Main Yard site, the staff account, and
three sample inventory items. Re-running the seed updates the demo account and
items without creating duplicates.
