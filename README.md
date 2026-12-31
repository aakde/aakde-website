# AAKDE

Full-stack web application for **AAKDE**: analytics services, training programs, enquiries and mock examinations.

Live site: https://aakde.com

All mock tests are currently free. Paid access is planned.

## Services

| Service | What it offers | Route |
|---|---|---|
| SARAV (सराव) | Exam guides and timed mock tests | `/services/sarav` |
| KAUSHALYA (कौशल्य) | Training programs, brochure download and e-book | `/services/kaushalya` |
| PARAMARSH (परामर्श) | Credit risk and analytics consulting | `/services/paramarsh` |
| SAHYOG (सहयोग) | Project support and talent solutions | `/services/sahyog` |

## Features

**Visitors and students**
- Registration and login with an email one-time code
- Mock tests with timing, scoring and answer review, including math rendering
- Profile page with attempt history and progress
- Enquiry form (login required)
- Feedback (NPS) prompt
- E-book reader (login required)

**Staff and admins** (`/admin`)
- View and manage enquiries
- Create, edit and delete questions, linked to exams and papers

**Admins only**
- View student growth
- View NPS responses

## Tech stack

| Layer | Tools |
|---|---|
| Frontend | React 19, Vite 8, React Router 7, Tailwind CSS 4, GSAP |
| Backend | Node.js, Express 5 |
| Database | PostgreSQL with Prisma |
| Security | Cookie sessions, Helmet, CORS, rate limiting |
| Email | Nodemailer |
| Deployment | GitHub Actions to MilesWeb over FTPS |

## Project structure

```text
backend/
  server.js        App entry point
  routes/          API endpoints
  middleware/      Authentication and role checks
  lib/             Sessions, OTP, mail and helpers
  services/        Student growth logic
  prisma/          Database schema
  migrations/      Database migrations
  scripts/         Seed, admin and backfill scripts
frontend/src/
  App.jsx          Routes
  features/        Sarav and Kaushalya
  pages/           Route screens, including admin
  components/      Shared, home, service and guard components
  hooks/, lib/     Shared logic
```

## Getting started

See [docs/setup.md](docs/setup.md).
API reference: [docs/api.md](docs/api.md).
Database: [docs/database.md](docs/database.md).
Architecture: [docs/architecture.md](docs/architecture.md).
Deployment: [docs/deployment.md](docs/deployment.md).