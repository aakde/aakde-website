# AAKDE

Full-stack web application for **AAKDE**, covering quantitative analytics services, training programs, enquiries, and mock examinations.

## Structure

- `frontend/` — React (Vite), Tailwind CSS v4, GSAP ScrollTrigger, MathJax-aware test runner, and standardized service pages (`Paramarsh`, `Kaushalya`, `Sahyog`, `Sarav`).
- `backend/` — Node.js API, exam/test routes, Prisma/PostgreSQL data layer, and `/enquiries` handling.

## Local Setup

### 1. Environment variables
Copy the example templates and fill in local values (never commit `.env` files):

```bash
cp backend/.env.example backend/.env
# If using a frontend example file:
# cp frontend/.env.example frontend/.env