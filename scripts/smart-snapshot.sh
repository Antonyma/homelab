#!/usr/bin/env bash
# Muestra el estado SMART a un JSON legible por el usuario del panel.
set -uo pipefail

OUT="/home/antonyma/homeLabDeck/backend/smart_status.json"
TMP="$(mktemp)"

python3 - "$TMP" <<'PY'
import json
import subprocess
import sys
from datetime import datetime, timezone

out = sys.argv[1]

def check(device: str) -> dict:
    try:
        result = subprocess.run(
            ["/usr/sbin/smartctl", "-H", device],
            capture_output=True,
            text=True,
            timeout=15,
        )
        text = (result.stdout + "\n" + result.stderr).strip()
        if "PASSED" in text:
            status = "PASSED"
        elif "FAILED" in text:
            status = "FAILED"
        elif "Unable to detect" in text or "Unknown USB bridge" in text:
            status = "UNSUPPORTED"
        else:
            status = "UNKNOWN"
        return {
            "device": device,
            "status": status,
            "detail": text.splitlines()[-1] if text else "",
        }
    except Exception as exc:
        return {"device": device, "status": "ERROR", "detail": str(exc)}

data = {
    "updated": datetime.now(timezone.utc).isoformat(),
    "devices": [check("/dev/sda"), check("/dev/mmcblk0")],
}
with open(out, "w", encoding="utf-8") as handle:
    json.dump(data, handle, ensure_ascii=False)
PY

install -o antonyma -g antonyma -m 644 "$TMP" "$OUT"
rm -f "$TMP"
