#!/usr/bin/env bash
# Copia diaria del homelab: /opt/docker, configuración del panel y volcados SQLite.
# Destino principal: HDD USB; si no está montado, SD local.
set -euo pipefail

LOG="/var/log/backup-homelab.log"
PRIMARY="/media/antonyma/F6E8A258E8A216C1/05_Docker_Backups"
FALLBACK="/opt/docker_backups_local"
STAMP="$(date +%Y%m%d_%H%M%S)"
TARGET="docker_opt_${STAMP}.tar.gz"

log() {
  printf '%s %s\n' "$(date '+%Y-%m-%d %H:%M:%S')" "$*" >> "$LOG"
}

if [[ "${1:-}" == "--dry-run" ]]; then
  mountpoint -q /media/antonyma/F6E8A258E8A216C1 \
    && [ -d "$PRIMARY" ] && [ -w "$PRIMARY" ] \
    && dest="$PRIMARY" || dest="$FALLBACK"
  echo "destino=$dest/$TARGET"
  echo "fuentes=/opt/docker, ~/homeLabDeck (sin .venv), ~/.config/systemd/user/homelabdeck.service,"
  echo "       /etc/{fstab,hosts,hostname,crontab}, crontab de root, backup-homelab.sh, volcados SQLite"
  exit 0
fi

TMP="$(mktemp -d)"
cleanup() { rm -rf "$TMP"; }
trap cleanup EXIT
trap 'log "ERROR: falló la copia (salida $?)"' ERR

log "Iniciando copia $TARGET"

if mountpoint -q /media/antonyma/F6E8A258E8A216C1 \
   && [ -d "$PRIMARY" ] && [ -w "$PRIMARY" ]; then
  DEST="$PRIMARY"
  DESTINO="HDD"
else
  DEST="$FALLBACK"
  DESTINO="SD (HDD no disponible)"
fi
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

tar --exclude='*.sock' \
    --exclude='*.log' \
    --exclude='/opt/docker_backups' \
    --exclude='.venv' \
    --exclude='__pycache__' \
    --exclude='homeLabDeck/docs/_backup_pre_cambios_*' \
    -czf "${DEST}/${TARGET}" \
    -C / opt/docker \
        home/antonyma/homeLabDeck \
        home/antonyma/.config/systemd/user/homelabdeck.service \
        etc/fstab etc/hosts etc/hostname etc/crontab \
        var/spool/cron/crontabs/root \
        usr/local/bin/backup-homelab.sh \
    -C "$TMP" dumps

if [[ "${SKIP_PRUNE:-0}" != "1" ]]; then
  find "$DEST" -maxdepth 1 -type f -name 'docker_opt_*.tar.gz' -mtime +7 -delete
fi

size="$(du -h "${DEST}/${TARGET}" | cut -f1)"
log "OK · ${DESTINO} · ${DEST}/${TARGET} · ${size}"
echo "Backup generado correctamente en ${DEST}/${TARGET} (${DESTINO}, ${size})"
