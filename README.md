# Secret Santa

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
uvicorn app.main:app --reload --host 127.0.0.1 --port 8001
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
