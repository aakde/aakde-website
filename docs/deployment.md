# Deployment

The app is hosted on MilesWeb. A push to `main` runs the matching GitHub Actions workflow. Each can also be run from the **Actions** tab.

## Frontend

Runs when `frontend/` or its workflow file changes. It builds with Node 20 and uploads `dist/` over FTPS.

## Backend

Runs when `backend/` or its workflow file changes. It uploads the source files over FTPS, leaving out `.env` files and `node_modules`.

The workflow only uploads files. It does **not** install packages, run migrations or restart the app. Do these on the server when needed:

- Install packages after `package.json` changes.
- Apply new migrations to the production database after a schema change.
- Restart the Node app so new code is loaded.

## GitHub secrets

| Secret | Used by |
|---|---|
| `FTP_SERVER` | Both |
| `FTP_USERNAME`, `FTP_PASSWORD`, `FTP_SERVER_DIR` | Frontend |
| `BACKEND_FTP_USERNAME`, `BACKEND_FTP_PASSWORD`, `BACKEND_FTP_SERVER_DIR` | Backend |
| `VITE_API_URL` | Frontend build |

The backend's `.env` file is kept on the server and is not uploaded by the workflow.

## After deploying

- Open `/api/health` on the API.
- Refresh a service page on the live site.
- Test login.