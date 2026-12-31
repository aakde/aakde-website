# Architecture

```mermaid
flowchart LR
  Browser[Browser: React app] -->|HTTPS, session cookie| API[Express API]
  API --> DB[(PostgreSQL via Prisma)]
  API --> Mail[Email via Nodemailer]
  Browser -->|iframe| Book[E-book on GitHub Pages]
```

## Frontend (`frontend/src`)

| Folder or file | Holds |
|---|---|
| `App.jsx` | Routes, and the session check on page load |
| `features/` | Sarav and Kaushalya |
| `pages/` | Other screens, including admin |
| `components/guards/` | `RequireLogin` and `RequireStaff` |
| `components/service/` | Shared layout for the four service pages |
| `lib/`, `hooks/` | API calls, login state and shared logic |

## Backend (`backend`)

A request passes through security headers, CORS, rate limiting and `loadUser`, then reaches a file in `routes/`.

## Login

1. The user asks for a code with their email.
2. The API emails a 6-digit code and stores only its hash.
3. After verification, the API creates a session and sets a cookie.
4. The frontend confirms the session with `GET /api/auth/me`.

## Mock tests

1. Starting a test creates an attempt and copies its questions.
2. Submitting is graded on the server.
3. The student can then rate the test.