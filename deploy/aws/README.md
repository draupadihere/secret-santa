# Deploy Secret Santa on AWS (EC2)

One `t3.micro` instance serves the Vite frontend (nginx) and FastAPI (`/api`, `/ws`).

## Prerequisites

1. AWS account with free tier / credits
2. AWS CLI v2 (installed) + credentials:

```powershell
aws configure
# Access Key ID, Secret Access Key, region (e.g. us-east-1), output: json
```

3. OpenSSH client (`ssh` / `scp` — included on Windows 10+)
4. Node.js 22+ (to build the frontend)

## Deploy

From the repo root:

```powershell
.\deploy\aws\deploy.ps1
```

Redeploy code to an existing tagged instance:

```powershell
.\deploy\aws\deploy.ps1 -ReuseInstance
```

The script will:

- Build `frontend` with `VITE_BASE=/` (same-origin API)
- Create key pair `secret-santa` → `deploy/aws/secret-santa.pem` (gitignored)
- Create security group `secret-santa-sg` (ports 22, 80, 443)
- Launch Amazon Linux 2023 `t3.micro` tagged `Name=secret-santa`
- Upload app, install venv + nginx + systemd unit (preserves Certbot HTTPS config on `-ReuseInstance`)
- Live URL (via DuckDNS + Let's Encrypt): `https://my-secret-santa.duckdns.org/`

## Tear down (stop billing)

```powershell
$iid = aws ec2 describe-instances --filters "Name=tag:Name,Values=secret-santa" "Name=instance-state-name,Values=running" --query "Reservations[0].Instances[0].InstanceId" --output text
aws ec2 terminate-instances --instance-ids $iid
# optional: delete key + security group after terminate completes
```

## After cutover

- Disable GitHub Pages (repo Settings → Pages)
- Delete or disable `.github/workflows/deploy-pages.yml`
- Delete the Render web service
