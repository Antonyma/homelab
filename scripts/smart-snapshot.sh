#!/usr/bin/env bash
# Vuelca el estado SMART a un JSON que lee /api/storage. Pensado para cron (root):
#   0 * * * * /ruta/al/repo/scripts/smart-snapshot.sh
# Variables opcionales (o en /etc/default/homelabdeck):
#   SMART_STATUS_PATH  destino del JSON (por defecto <repo>/backend/smart_status.json)
#   SMART_DEVICES      discos a comprobar, separados por espacios
#   DECK_USER          propietario del JSON (por defecto, el dueño del repositorio)
set -euo pipefail

[[ -f /etc/default/homelabdeck ]] && source /etc/default/homelabdeck

REPO_DIR="$(cd "$(dirname "$(readlink -f "$0")")/.." && pwd)"
OUT="${SMART_STATUS_PATH:-$REPO_DIR/backend/smart_status.json}"
DEVICES="${SMART_DEVICES:-/dev/sda /dev/mmcblk0}"
OWNER="${DECK_USER:-$(stat -c %U "$REPO_DIR")}"
SMARTCTL="$(command -v smartctl || echo /usr/sbin/smartctl)"

TMP="$(mktemp)"
trap 'rm -f "$TMP"' EXIT

# shellcheck disable=SC2086 # DEVICES se separa por espacios a propósito
python3 - "$TMP" "$SMARTCTL" $DEVICES <<'PY'
import json
import subprocess
import sys
from datetime import datetime, timezone

out, smartctl, devices = sys.argv[1], sys.argv[2], sys.argv[3:]


def check(device: str) -> dict:
    try:
        result = subprocess.run([smartctl, "-H", device], capture_output=True, text=True, timeout=15)
    except Exception as exc:
        return {"device": device, "status": "ERROR", "detail": str(exc)}
    text = (result.stdout + "\n" + result.stderr).strip()
    if "PASSED" in text:
        status = "PASSED"
    elif "FAILED" in text:
        status = "FAILED"
    elif "Unable to detect" in text or "Unknown USB bridge" in text:
        status = "UNSUPPORTED"
    else:
        status = "UNKNOWN"
    return {"device": device, "status": status, "detail": text.splitlines()[-1] if text else ""}


data = {"updated": datetime.now(timezone.utc).isoformat(), "devices": [check(d) for d in devices]}
with open(out, "w", encoding="utf-8") as handle:
    json.dump(data, handle, ensure_ascii=False)
PY

install -o "$OWNER" -g "$OWNER" -m 644 "$TMP" "$OUT"
