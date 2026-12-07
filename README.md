# Secret Santa

## [Live app](https://draupadihere.github.io/secret-santa/)

React + FastAPI app for a Christmas Secret Santa draw.

## Modes

1. **Pass the phone** — one device, toss, then hand off so each friend peeks privately.
2. **Online room** — free anonymous lobby with room code + QR; friends join on their phones. No email/SMS.

## Run locally

### Backend

```bash
cd backend
python -m venv .venv
# Windows:
.venv\Scripts\activate
pip install -r requirements.txt
uvicorn app.main:app --reload --host 127.0.0.1 --port 8002
```

### Frontend

```bash
cd frontend
npm install
npm run dev
```

Open http://localhost:5173 — Vite proxies `/api` and `/ws` to the API.

## Flow

- **Home** → Create a room | Join a room
- **Create** → choose Pass the phone or Online room → party size + unique names
- **Online host** → share code/QR/link → live roster → toss when everyone has joined → guests unwrap privately
- **Join** → code → pick your roster name → wait → flip card after the draw

## Deploy (₹0)

| Component | Platform | Notes |
| --- | --- | --- |
| Frontend | GitHub Pages | `https://draupadihere.github.io/secret-santa/` |
| Backend | Render free | WebSockets OK; spins down after ~15 min idle |
| Database | None | Rooms are in-memory (lost on restart/spin-down) |

### 1. Backend on Render

1. Push this repo to GitHub (already: `draupadihere/secret-santa`).
2. In [Render](https://dashboard.render.com), **New → Blueprint** and select this repo (`render.yaml`), **or** create a **Web Service** manually:
   - Root directory: `backend`
   - Build: `pip install -r requirements.txt`
   - Start: `uvicorn app.main:app --host 0.0.0.0 --port $PORT`
   - Instance type: **Free**
3. After deploy, copy the service URL (e.g. `https://secret-santa-api.onrender.com`).
4. Hit `/api/health` o  nce to confirm it wakes up.

### 2. Frontend on GitHub Pages

1. Repo **Settings → Pages → Build and deployment**: Source = **GitHub Actions**.
2. Repo **Settings → Secrets and variables → Actions → Variables**:
   - Name: `VITE_API_BASE`
   - Value: your Render origin with **no trailing slash** (e.g. `https://secret-santa-api.onrender.com`)
3. Push to `main` (or run **Actions → Deploy frontend to GitHub Pages → Run workflow**).
4. Open `https://draupadihere.github.io/secret-santa/`.

Local frontend still uses the Vite proxy when `VITE_API_BASE` is unset. See `frontend/.env.example`.

### Free-tier caveats

- First request after idle can take ~1 minute (Render cold start).
- Online rooms live only in memory — they vanish on spin-down, redeploy, or restart.
- Keep the lobby active (WebSocket pings help) while friends are joining.
