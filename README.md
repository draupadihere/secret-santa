# Secret Santa

## [Live app](https://my-secret-santa.duckdns.org/)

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

## Deploy (AWS EC2)

Single EC2 host: nginx serves the frontend and proxies `/api` + `/ws` to FastAPI.

```powershell
aws configure   # once: access key, secret, region (e.g. us-east-1)
.\deploy\aws\deploy.ps1
```

Details: [deploy/aws/README.md](deploy/aws/README.md).

Rooms stay in memory (lost on instance reboot). No separate database.

### Legacy hosts

GitHub Pages + Render were the previous free stack; disable Pages and delete the Render service after the EC2 URL works.
