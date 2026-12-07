#!/usr/bin/env bash
# Sets up Duet on a fresh Ubuntu 24.04 (or newer) EC2 instance, with automatic HTTPS.
#
#   sudo bash deploy/ec2-setup.sh your-domain.example.com
#
# Safe to run again later to deploy a new version: it never overwrites /etc/duet/duet.env.
set -euo pipefail

DOMAIN="${1:-}"
APP_DIR=/opt/duet
ENV_DIR=/etc/duet
SRC_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

if [[ $EUID -ne 0 ]]; then echo "Please run with sudo."; exit 1; fi
if [[ -z "$DOMAIN" ]]; then echo "Usage: sudo bash deploy/ec2-setup.sh your-domain.example.com"; exit 1; fi
if [[ ! -f "$SRC_DIR/server.js" ]]; then echo "Run this from inside the duet-translator folder (server.js not found)."; exit 1; fi

export DEBIAN_FRONTEND=noninteractive

echo "==> 1/6 Installing Node.js 24 (LTS)"
if ! command -v node >/dev/null 2>&1 || [[ "$(node -v | sed 's/v//' | cut -d. -f1)" -lt 20 ]]; then
  apt-get update -y
  apt-get install -y ca-certificates curl gnupg
  curl -fsSL https://deb.nodesource.com/setup_24.x | bash -
  apt-get install -y nodejs
fi
node -v

echo "==> 2/6 Installing Caddy (web server with automatic HTTPS)"
if ! command -v caddy >/dev/null 2>&1; then
  apt-get install -y debian-keyring debian-archive-keyring apt-transport-https curl
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | gpg --dearmor --yes -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' | tee /etc/apt/sources.list.d/caddy-stable.list >/dev/null
  chmod o+r /usr/share/keyrings/caddy-stable-archive-keyring.gpg /etc/apt/sources.list.d/caddy-stable.list
  apt-get update -y
  apt-get install -y caddy
fi

echo "==> 3/6 Copying the app to $APP_DIR"
id duet >/dev/null 2>&1 || useradd --system --home-dir "$APP_DIR" --shell /usr/sbin/nologin duet
mkdir -p "$APP_DIR"
tar -C "$SRC_DIR" --exclude=.git --exclude=node_modules --exclude=.env --exclude='*.zip' -cf - . | tar -C "$APP_DIR" -xf -
chown -R root:root "$APP_DIR"
chmod -R go-w "$APP_DIR"
(cd "$APP_DIR" && node scripts/build.js)

echo "==> 4/6 Creating settings file (kept if it already exists)"
mkdir -p "$ENV_DIR"
if [[ ! -f "$ENV_DIR/duet.env" ]]; then
  cat > "$ENV_DIR/duet.env" <<ENVEOF
PORT=3000
HOST=127.0.0.1
TRUST_PROXY=1
TRANSLATE_PROVIDERS=gemini,mymemory
# Raises the free MyMemory limit. Use a real email you own.
MYMEMORY_EMAIL=
# Optional free key from https://aistudio.google.com/apikey for better quality.
GEMINI_API_KEY=
GEMINI_MODEL=gemini-flash-latest
ENVEOF
fi
chown root:duet "$ENV_DIR/duet.env"
chmod 640 "$ENV_DIR/duet.env"

echo "==> 5/6 Starting the Duet service"
install -m 644 "$SRC_DIR/deploy/duet.service" /etc/systemd/system/duet.service
systemctl daemon-reload
systemctl enable duet >/dev/null
systemctl restart duet

echo "==> 6/6 Configuring HTTPS for $DOMAIN"
sed "s/__DOMAIN__/$DOMAIN/g" "$SRC_DIR/deploy/Caddyfile" > /etc/caddy/Caddyfile
caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile
systemctl enable caddy >/dev/null
systemctl reload caddy || systemctl restart caddy

sleep 2
echo
echo "Health check:"
curl -fsS http://127.0.0.1:3000/api/health || echo "(health check failed: run 'sudo journalctl -u duet -n 50')"
echo
echo
echo "Done. Open https://$DOMAIN in Chrome or Edge."
echo "Edit settings:  sudo nano $ENV_DIR/duet.env   then   sudo systemctl restart duet"
echo "View logs:      sudo journalctl -u duet -f"
