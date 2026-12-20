# OWNLY — Intelligent Privacy & Data Governance Platform

**Your Data. Your Rights. Your Control.**

## Project Structure

```text
ownly/
  frontend/           # React + Vite + Tailwind CSS + React Router + Axios + Recharts + React Flow
  backend/            # Node.js + Express + PostgreSQL + centralised config & migrations
  detection-engine/   # Python anomaly & shadow detection engine
  docs/               # Architecture & phase documentation
  docker-compose.yml  # Local PostgreSQL service
```

## Quick Start

1. **Start PostgreSQL** (via Docker Compose or local PostgreSQL 16+):
   ```powershell
   docker compose up -d
   ```

2. **Configure & Run Backend**:
   ```powershell
   cd backend
   copy .env.example .env
   npm install
   npm run migrate
   npm run dev
   ```
   Health check: `GET http://localhost:4000/api/health`

3. **Run Frontend**:
   ```powershell
   cd frontend
   npm install
   npm run dev
   ```
   - Landing page: `http://localhost:5173/`
   - Governance console: `http://localhost:5173/console.html`
