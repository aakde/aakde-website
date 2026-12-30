# Setup

## Requirements

- Node.js 22.12 or newer
- Docker (for the local PostgreSQL database)
- Git

## 1. Backend

```bash
cd backend
npm install
cp .env.example .env
```

Fill in every value listed in `.env`. For local work, set:

```text
FRONTEND_ORIGIN=http://localhost:5173
```

Without `FRONTEND_ORIGIN`, the browser's requests are blocked by CORS.

Start the database, prepare the tables and run the API:

```bash
docker compose up -d
npm run db:emit
npm run db:migrate
npm run db:seed
npm run dev
```

The API runs on port 4000 unless `PORT` is set. Check it at http://localhost:4000/api/health.

## 2. Frontend

In a second terminal:

```bash
cd frontend
npm install
npm run dev
```

The frontend reads the API address from `VITE_API_URL`. Set it in `frontend/.env`, in the format expected by `src/lib/api.js`.

Open http://localhost:5173.

## 3. Create an admin

Register an account first, then run `npm run make-admin` from `backend/`. Check `scripts/make-admin.js` for the arguments it needs.

## Scripts (backend)

| Command | What it does |
|---|---|
| `npm run dev` | Start the API and restart on changes |
| `npm start` | Start the API |
| `npm run db:emit` | Generate the Prisma contract |
| `npm run db:plan` | Plan a migration after a schema change |
| `npm run db:migrate` | Apply migrations |
| `npm run db:seed` | Load starting data |

## Deployment

Pushes to `main` deploy through GitHub Actions:

- `.github/workflows/deploy-frontend.yml` builds the frontend and uploads `dist/` to MilesWeb.
- `.github/workflows/deploy-backend.yml` deploys the backend.

Store credentials and URLs in GitHub repository secrets, never in the code.