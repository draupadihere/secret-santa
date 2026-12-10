#!/bin/bash
set -euo pipefail

dnf update -y
dnf install -y nginx python3 python3-pip git tar
# Prefer 3.11 when available (Amazon Linux 2023 extras)
dnf install -y python3.11 python3.11-pip || true

mkdir -p /opt/secret-santa /var/www/secret-santa
chown -R ec2-user:ec2-user /opt/secret-santa /var/www/secret-santa

systemctl enable nginx
systemctl start nginx

# App files are synced after first boot by deploy.ps1.
echo '<!doctype html><title>Secret Santa</title><p>Deploying…</p>' > /var/www/secret-santa/index.html
