# AI-Powered Feedback Analysis System

A full-stack college feedback platform for collecting student feedback, analyzing sentiment with Google Gemini AI (with deterministic fallback), answering admin questions with a TF-IDF + Cosine Similarity RAG pipeline, caching dashboard analytics with Redis, and testing with Jest, Supertest, and React Testing Library.

## Tech Stack

- **Frontend:** React.js, Vite, React Router, Axios, Chart.js (`react-chartjs-2`)
- **Backend:** Node.js, Express.js, JWT Authentication (`bcryptjs`, `jsonwebtoken`)
- **Database & Cache:** MongoDB (Mongoose) + Redis (`redis`)
- **AI & RAG:** Google Gemini API (`@google/genai`) + TF-IDF & Cosine Similarity
- **Testing & CI/CD:** Jest, Supertest, React Testing Library, GitHub Actions, Render (Backend), Vercel (Frontend)

## Project Structure

- `frontend/` — React + Vite client application, components, pages, and RTL tests
- `backend/` — Express REST API, Mongoose models, Gemini/RAG/Redis services, seed script, and Jest tests
- `.github/workflows/ci.yml` — GitHub Actions CI pipeline for backend and frontend tests/build
- `render.yaml` & `frontend/vercel.json` — Deployment configurations for Render and Vercel

## Local Setup

1. **Backend setup:**
   ```bash
   cd backend
   npm install
   cp .env.example .env
   ```
   Configure `MONGODB_URI` and `JWT_SECRET` in `backend/.env` (and optionally `GEMINI_API_KEY` and `REDIS_URL`).
   ```bash
   npm run seed   # Optional: creates demo admin/student accounts and sample feedback
   npm run dev
   ```

2. **Frontend setup:**
   ```bash
   cd frontend
   npm install
   cp .env.example .env
   npm run dev
   ```
   Open `http://localhost:5173`.

## REST API Endpoints

### Public & Health
- `GET /api` — API metadata
- `GET /api/health` — Database and Redis cache status
- `GET /api/categories` — Supported feedback categories

### Authentication (`/api/auth`)
- `POST /api/auth/register` — Register a student account
- `POST /api/auth/register-admin` — Register an admin account
- `POST /api/auth/login` — Authenticate and receive JWT
- `GET /api/auth/me` — Fetch current user profile (Bearer token required)
- `POST /api/auth/logout` — Logout acknowledgement

### Feedback (`/api/feedback`, Bearer token required)
- `POST /api/feedback` — Submit feedback, run AI/fallback analysis, and invalidate admin cache
- `GET /api/feedback/my` — List authenticated student's feedback submissions
- `GET /api/feedback` *(Admin)* — Filter/search all feedback (`category`, `sentiment`, `search`)
- `POST /api/feedback/:id/analyze` *(Admin)* — Analyze or re-analyze (`?force=true`) an entry
- `GET /api/feedback/:id` — View a feedback entry (owner or admin)
- `DELETE /api/feedback/:id` — Delete a feedback entry and invalidate admin cache

### Admin Analytics & RAG (`/api/admin`, Admin role required)
- `GET /api/admin/dashboard` — Aggregate stats, AI summary, and Redis caching (`?refresh=true` to bypass)
- `GET /api/admin/category-report?category=...` — Cached per-category analytics (`?refresh=true` to bypass)
- `POST /api/admin/ask` — TF-IDF + Cosine Similarity RAG Q&A (`{ question, category?, topK? }`)

## Running Tests

- **Backend:**
  ```bash
  cd backend
  npm test
  ```
- **Frontend:**
  ```bash
  cd frontend
  npm test
  npm run build
  ```

## Deployment

- **Backend (Render):** Connect the repository to Render using `render.yaml` (`rootDir: backend`) and set `MONGODB_URI`, `JWT_SECRET`, `GEMINI_API_KEY`, `REDIS_URL`, and `FRONTEND_URL`.
- **Frontend (Vercel):** Import the `frontend/` directory into Vercel (includes `frontend/vercel.json` for SPA routing) and set `VITE_API_URL` to your deployed backend `/api` URL.
