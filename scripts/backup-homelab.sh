#!/usr/bin/env bash
# Copia diaria del homelab: /opt/docker, configuración del panel y volcados SQLite.
# Destino principal: HDD USB; si no está montado o no es escribible, SD local.
#
# Configuración en /etc/default/homelabdeck (o como variables de entorno):
#   BACKUP_DIR            destino principal (obligatorio), p. ej. /media/usuario/HDD/05_Docker_Backups
#   BACKUP_MOUNT          punto de montaje que debe estar activo para usar BACKUP_DIR (opcional)
#   BACKUP_FALLBACK_DIR   destino alternativo (por defecto /opt/docker_backups_local)
#   DECK_DIR              repositorio del panel (por defecto, el que contiene este script)
#   DECK_USER             usuario del servicio (por defecto, el dueño de DECK_DIR)
#   BACKUP_RETENTION_DAYS días que se conservan (por defecto 7)
#   SKIP_PRUNE=1          no borrar copias antiguas
# Uso: backup-homelab.sh [--dry-run]
set -euo pipefail
# La copia incluye bases de datos y .env: solo legible por el propietario.
umask 077

[[ -f /etc/default/homelabdeck ]] && source /etc/default/homelabdeck

SCRIPT_PATH="$(readlink -f "$0")"
REPO_DIR="$(cd "$(dirname "$SCRIPT_PATH")/.." && pwd)"
DECK_DIR="${DECK_DIR:-$REPO_DIR}"
DECK_USER="${DECK_USER:-$(stat -c %U "$DECK_DIR")}"
DECK_HOME="$(getent passwd "$DECK_USER" | cut -d: -f6)"
: "${BACKUP_DIR:?Define BACKUP_DIR en /etc/default/homelabdeck}"
FALLBACK="${BACKUP_FALLBACK_DIR:-/opt/docker_backups_local}"
RETENTION="${BACKUP_RETENTION_DAYS:-7}"
LOG="${BACKUP_LOG:-/var/log/backup-homelab.log}"
STAMP="$(date +%Y%m%d_%H%M%S)"
TARGET="docker_opt_${STAMP}.tar.gz"

log() { printf '%s %s\n' "$(date '+%Y-%m-%d %H:%M:%S')" "$*" >> "$LOG"; }

primary_ready() {
  if [[ -n "${BACKUP_MOUNT:-}" ]] && ! mountpoint -q "$BACKUP_MOUNT"; then
    return 1
  fi
  [[ -d "$BACKUP_DIR" && -w "$BACKUP_DIR" ]]
}

if primary_ready; then
  DEST="$BACKUP_DIR"; DESTINO="HDD"
else
  DEST="$FALLBACK"; DESTINO="SD (HDD no disponible)"
fi

# Rutas a copiar (relativas a /). Las que no existan se omiten en lugar de abortar tar.
CANDIDATES=(
  /opt/docker
  "$DECK_DIR"
  "$DECK_HOME/.config/systemd/user/homelabdeck.service"
  /etc/default/homelabdeck
  /etc/fstab /etc/hosts /etc/hostname /etc/crontab
  /var/spool/cron/crontabs/root
  "$SCRIPT_PATH"
)
SOURCES=()
for path in "${CANDIDATES[@]}"; do
  [[ -e "$path" ]] && SOURCES+=("${path#/}")
done

if [[ "${1:-}" == "--dry-run" ]]; then
  echo "destino=$DEST/$TARGET"
  printf 'fuente=/%s\n' "${SOURCES[@]}"
  exit 0
fi

TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
trap 'log "ERROR: falló la copia (salida $?)"' ERR

log "Iniciando copia $TARGET en $DESTINO"
mkdir -p "$DEST"

# Volcados lógicos con la API de SQLite (seguros con WAL activo).
python3 - "$TMP/dumps" <<'PY'
import os
import sqlite3
import sys

out = sys.argv[1]
os.makedirs(out, exist_ok=True)
sources = {
    "/opt/docker/facturacion-v2/data/facturas.db": "facturas.db",
    "/opt/docker/npm/data/database.sqlite": "npm.sqlite",
    "/opt/docker/uptime-kuma/kuma.db": "uptime-kuma.db",
    "/opt/docker/vaultwarden/data/db.sqlite3": "vaultwarden.sqlite3",
    "/opt/docker/homeassistant/config/home-assistant_v2.db": "home-assistant.db",
    "/opt/docker/homeassistant/config/zigbee.db": "zigbee.db",
}
for src, name in sources.items():
    if not os.path.exists(src):
        continue
    try:
        read = sqlite3.connect(f"file:{src}?mode=ro", uri=True)
        write = sqlite3.connect(os.path.join(out, name))
        read.backup(write)
        write.close()
        read.close()
    except Exception as exc:
        print(f"aviso: no se pudo volcar {src}: {exc}", file=sys.stderr)
PY

# Se escribe en .partial y solo se renombra si el archivo es legible: una copia
# truncada nunca cuenta como "última copia" en el panel.
PARTIAL="${DEST}/${TARGET}.partial"
trap 'rm -f "$PARTIAL"; rm -rf "$TMP"' EXIT
tar --exclude='*.sock' \
    --exclude='*.log' \
    --exclude='.venv' \
    --exclude='node_modules' \
    --exclude='.next' \
    --exclude='__pycache__' \
    -czf "$PARTIAL" \
    -C / "${SOURCES[@]}" \
    -C "$TMP" dumps

tar -tzf "$PARTIAL" >/dev/null
mv "$PARTIAL" "${DEST}/${TARGET}"

if [[ "${SKIP_PRUNE:-0}" != "1" ]]; then
  find "$DEST" -maxdepth 1 -type f -name 'docker_opt_*.tar.gz' -mtime "+${RETENTION}" -delete
fi

size="$(du -h "${DEST}/${TARGET}" | cut -f1)"
log "OK · ${DESTINO} · ${DEST}/${TARGET} · ${size}"
echo "Backup generado correctamente en ${DEST}/${TARGET} (${DESTINO}, ${size})"
