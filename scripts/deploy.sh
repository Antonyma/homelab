#!/usr/bin/env bash
# Despliegue en la Raspberry Pi: actualiza el código, dependencias y el
# export estático, reinicia el servicio y comprueba que responde.
# Uso (como el usuario del panel, desde cualquier sitio):
#   scripts/deploy.sh                 # git pull + build en la Pi
#   scripts/deploy.sh --no-pull       # despliega lo que ya hay en disco
#   SKIP_FRONTEND_BUILD=1 scripts/deploy.sh   # si subes frontend/out ya compilado
set -euo pipefail

REPO_DIR="$(cd "$(dirname "$(readlink -f "$0")")/.." && pwd)"
SERVICE="${DECK_SERVICE:-homelabdeck.service}"
PORT="${DECK_PORT:-8000}"
cd "$REPO_DIR"

step() { printf '\n\033[1;36m▶ %s\033[0m\n' "$*"; }

if [[ ! -f backend/.env ]]; then
  echo "Falta backend/.env. Copia backend/.env.example y define DECK_TOKEN." >&2
  exit 1
fi

if [[ "${1:-}" != "--no-pull" ]]; then
  step "Actualizando código"
  git pull --ff-only
fi

step "Dependencias de Python"
[[ -x .venv/bin/python ]] || python3 -m venv .venv
.venv/bin/pip install --quiet -r backend/requirements-dev.txt

step "Tests del backend"
DECK_TOKEN=deploy-check-0123456789abcdef .venv/bin/python -m pytest backend -q

if [[ "${SKIP_FRONTEND_BUILD:-0}" != "1" ]]; then
  step "Compilando el panel (Next.js export)"
  (cd frontend && npm ci --no-audit --no-fund && npm run build)
fi
[[ -f frontend/out/index.html ]] || { echo "No existe frontend/out/index.html" >&2; exit 1; }

step "Reiniciando $SERVICE"
systemctl --user daemon-reload
systemctl --user restart "$SERVICE"

step "Comprobando /api/health"
for _ in $(seq 1 20); do
  if curl -fsS "http://127.0.0.1:${PORT}/api/health" >/dev/null 2>&1; then
    echo "OK · Homelab Deck responde en 127.0.0.1:${PORT}"
    exit 0
  fi
  sleep 1
done
echo "El servicio no responde. Revisa: journalctl --user -u $SERVICE -n 50" >&2
exit 1
