#Requires -Version 5.1
<#
.SYNOPSIS
  Launch (or reuse) an EC2 instance and deploy Secret Santa (frontend + API).

.EXAMPLE
  .\deploy\aws\deploy.ps1
  .\deploy\aws\deploy.ps1 -ReuseInstance
#>
param(
  [string]$Region = "",
  [string]$KeyName = "secret-santa",
  [string]$SgName = "secret-santa-sg",
  [string]$InstanceType = "t3.micro",
  [string]$TagName = "secret-santa",
  [switch]$ReuseInstance
)

$ErrorActionPreference = "Stop"
# Don't treat AWS CLI stderr as terminating errors (PowerShell 7+)
if (Get-Variable PSNativeCommandUseErrorActionPreference -ErrorAction SilentlyContinue) {
  $PSNativeCommandUseErrorActionPreference = $false
}
$Root = Resolve-Path (Join-Path $PSScriptRoot "..\..")
$KeyPath = Join-Path $Root "deploy\aws\$KeyName.pem"
$Bundle = Join-Path $env:TEMP "secret-santa-bundle.tgz"

function Invoke-Aws {
  param([Parameter(ValueFromRemainingArguments = $true)][string[]]$AwsArgs)
  & aws @AwsArgs
  if ($LASTEXITCODE -ne 0) { throw "aws $($AwsArgs -join ' ') failed ($LASTEXITCODE)" }
}

Write-Host "==> Checking AWS CLI / identity"
$identity = Invoke-Aws sts get-caller-identity --output json | ConvertFrom-Json
Write-Host "    Account: $($identity.Account)  Arn: $($identity.Arn)"

if (-not $Region) {
  $Region = (aws configure get region).Trim()
  if (-not $Region) { $Region = "us-east-1" }
}
$env:AWS_DEFAULT_REGION = $Region
Write-Host "    Region: $Region"

Write-Host "==> Building frontend (VITE_BASE=/ , same-origin API)"
Push-Location (Join-Path $Root "frontend")
try {
  $env:VITE_BASE = "/"
  Remove-Item Env:VITE_API_BASE -ErrorAction SilentlyContinue
  if (-not (Test-Path "node_modules")) { npm ci }
  npm run build
} finally {
  Pop-Location
}

Write-Host "==> Ensuring key pair"
if (-not (Test-Path $KeyPath)) {
  $pem = Invoke-Aws ec2 create-key-pair --key-name $KeyName --query KeyMaterial --output text
  $pemText = (($pem -join "`n").TrimEnd()) + "`n"
  [IO.File]::WriteAllText($KeyPath, $pemText, (New-Object System.Text.UTF8Encoding $false))
  # OpenSSH on Windows needs restricted ACL for private keys
  $me = (whoami).Trim()
  icacls $KeyPath /reset | Out-Null
  icacls $KeyPath /inheritance:r /grant:r "${me}:(R)" | Out-Null
  Write-Host "    Wrote $KeyPath"
} else {
  Write-Host "    Using existing $KeyPath"
  # ensure key exists in region
  $exists = aws ec2 describe-key-pairs --key-names $KeyName 2>$null
  if ($LASTEXITCODE -ne 0) {
    throw "Local key $KeyPath exists but key pair '$KeyName' is missing in $Region. Delete the pem or import/create the key."
  }
}

Write-Host "==> Ensuring security group"
$sgId = aws ec2 describe-security-groups --filters "Name=group-name,Values=$SgName" --query "SecurityGroups[0].GroupId" --output text
if ($LASTEXITCODE -ne 0 -or $sgId -eq "None" -or [string]::IsNullOrWhiteSpace($sgId)) {
  $sgId = Invoke-Aws ec2 create-security-group --group-name $SgName --description "Secret Santa HTTP/SSH" --query GroupId --output text
  Invoke-Aws ec2 authorize-security-group-ingress --group-id $sgId --protocol tcp --port 22 --cidr 0.0.0.0/0 | Out-Null
  Invoke-Aws ec2 authorize-security-group-ingress --group-id $sgId --protocol tcp --port 80 --cidr 0.0.0.0/0 | Out-Null
  Invoke-Aws ec2 authorize-security-group-ingress --group-id $sgId --protocol tcp --port 443 --cidr 0.0.0.0/0 | Out-Null
  Write-Host "    Created $sgId"
} else {
  Write-Host "    Using $sgId"
}

$instanceId = $null
$publicIp = $null

if ($ReuseInstance) {
  Write-Host "==> Looking for existing tagged instance"
  $json = Invoke-Aws ec2 describe-instances `
    --filters "Name=tag:Name,Values=$TagName" "Name=instance-state-name,Values=pending,running" `
    --query "Reservations[0].Instances[0].[InstanceId,PublicIpAddress]" --output json | ConvertFrom-Json
  if ($json -and $json[0] -and $json[0] -ne "None") {
    $instanceId = $json[0]
    $publicIp = $json[1]
    Write-Host "    Reusing $instanceId ($publicIp)"
  } else {
    Write-Host "    None found; will launch new"
  }
}

if (-not $instanceId) {
  Write-Host "==> Resolving Amazon Linux 2023 AMI"
  $ami = Invoke-Aws ssm get-parameters `
    --names /aws/service/ami-amazon-linux-latest/al2023-ami-kernel-default-x86_64 `
    --query "Parameters[0].Value" --output text

  $userDataPath = (Join-Path $PSScriptRoot "user-data.sh") -replace '\\', '/'

  Write-Host "==> Launching $InstanceType ($ami)"
  $instanceId = Invoke-Aws ec2 run-instances `
    --image-id $ami `
    --instance-type $InstanceType `
    --key-name $KeyName `
    --security-group-ids $sgId `
    --user-data "fileb://$userDataPath" `
    --tag-specifications "ResourceType=instance,Tags=[{Key=Name,Value=$TagName}]" `
    --query "Instances[0].InstanceId" --output text

  Write-Host "    Waiting for instance $instanceId …"
  Invoke-Aws ec2 wait instance-running --instance-ids $instanceId | Out-Null
  Invoke-Aws ec2 wait instance-status-ok --instance-ids $instanceId | Out-Null
}

$publicIp = Invoke-Aws ec2 describe-instances `
  --instance-ids $instanceId `
  --query "Reservations[0].Instances[0].PublicIpAddress" --output text
Write-Host "    Public IP: $publicIp"

Write-Host "==> Bundling app"
if (Test-Path $Bundle) { Remove-Item $Bundle -Force }
Push-Location $Root
try {
  tar -czf $Bundle `
    --exclude=frontend/node_modules `
    --exclude=backend/.venv `
    --exclude=.git `
    frontend/dist backend deploy/aws/nginx-secret-santa.conf deploy/aws/secret-santa-api.service
} finally {
  Pop-Location
}

Write-Host "==> Waiting for SSH"
$sshBase = @(
  "-i", $KeyPath,
  "-o", "StrictHostKeyChecking=accept-new",
  "-o", "UserKnownHostsFile=$env:USERPROFILE\.ssh\known_hosts",
  "-o", "LogLevel=ERROR",
  "-o", "ConnectTimeout=20",
  "ec2-user@$publicIp"
)
$ready = $false
$prevEap = $ErrorActionPreference
$ErrorActionPreference = "Continue"
for ($i = 0; $i -lt 30; $i++) {
  & ssh @sshBase "echo ok" 1>$null 2>$null
  if ($LASTEXITCODE -eq 0) { $ready = $true; break }
  Start-Sleep -Seconds 5
}
$ErrorActionPreference = $prevEap
if (-not $ready) { throw "SSH not ready on $publicIp" }

Write-Host "==> Uploading bundle"
$ErrorActionPreference = "Continue"
& scp -i $KeyPath -o StrictHostKeyChecking=accept-new -o LogLevel=ERROR $Bundle "ec2-user@${publicIp}:/tmp/secret-santa-bundle.tgz"
$scpExit = $LASTEXITCODE
$ErrorActionPreference = $prevEap
if ($scpExit -ne 0) { throw "scp failed" }

Write-Host "==> Installing on instance"
$remote = @'
set -euo pipefail
# Wait for cloud-init / package installs from user-data if still running
if command -v cloud-init >/dev/null 2>&1; then
  sudo cloud-init status --wait || true
fi
if ! command -v nginx >/dev/null 2>&1; then
  sudo dnf install -y nginx python3 python3-pip tar
  sudo dnf install -y python3.11 python3.11-pip || true
fi
sudo mkdir -p /opt/secret-santa /var/www/secret-santa
sudo tar -xzf /tmp/secret-santa-bundle.tgz -C /opt/secret-santa
sudo rm -rf /var/www/secret-santa/*
sudo cp -a /opt/secret-santa/frontend/dist/. /var/www/secret-santa/
if [ ! -f /etc/letsencrypt/live/my-secret-santa.duckdns.org/fullchain.pem ]; then
  sudo cp /opt/secret-santa/deploy/aws/nginx-secret-santa.conf /etc/nginx/conf.d/secret-santa.conf
fi
# Amazon Linux ships a default server in nginx.conf — replace with clean config that includes conf.d
sudo tee /etc/nginx/nginx.conf >/dev/null <<'EOF'
user nginx;
worker_processes auto;
error_log /var/log/nginx/error.log notice;
pid /run/nginx.pid;

include /usr/share/nginx/modules/*.conf;

events {
    worker_connections 1024;
}

http {
    log_format  main  '$remote_addr - $remote_user [$time_local] "$request" '
                      '$status $body_bytes_sent "$http_referer" '
                      '"$http_user_agent" "$http_x_forwarded_for"';
    access_log  /var/log/nginx/access.log  main;

    sendfile            on;
    tcp_nopush          on;
    keepalive_timeout   65;
    types_hash_max_size 4096;

    include             /etc/nginx/mime.types;
    default_type        application/octet-stream;

    include /etc/nginx/conf.d/*.conf;
}
EOF
sudo rm -f /etc/nginx/conf.d/default.conf
PY=python3.11
command -v "$PY" >/dev/null 2>&1 || PY=python3
cd /opt/secret-santa/backend
"$PY" -m venv .venv
.venv/bin/pip install -q -U pip
.venv/bin/pip install -q -r requirements.txt
sudo cp /opt/secret-santa/deploy/aws/secret-santa-api.service /etc/systemd/system/secret-santa-api.service
sudo chown -R ec2-user:ec2-user /opt/secret-santa /var/www/secret-santa
sudo systemctl daemon-reload
sudo systemctl enable --now secret-santa-api
sudo systemctl restart secret-santa-api
sudo nginx -t
sudo systemctl enable nginx
sudo systemctl restart nginx
curl -sf http://127.0.0.1:8002/api/health
'@

$remote = $remote -replace "`r`n", "`n"
$ErrorActionPreference = "Continue"
$remote | & ssh @sshBase "bash -s"
$sshExit = $LASTEXITCODE
$ErrorActionPreference = $prevEap
if ($sshExit -ne 0) { throw "remote install failed" }

Write-Host ""
Write-Host "Deployed: http://$publicIp/"
Write-Host "Health:   http://$publicIp/api/health"
Write-Host "Instance: $instanceId"
Write-Host "SSH:      ssh -i `"$KeyPath`" ec2-user@$publicIp"
