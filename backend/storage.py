import json
import re
import shutil
import subprocess
import time
from datetime import datetime, timezone
from pathlib import Path
from threading import Lock

import psutil

from backend.config import settings

_DATE_FORMAT = "%Y%m%d-%H%M%S"
_STAMP_RE = re.compile(r"\d{8}[-_]\d{6}")
_SMART_PATH = Path(__file__).resolve().parent / "smart_status.json"

_CACHE_SECONDS = 30
_cache_lock = Lock()
_refresh_lock = Lock()
_cache = {"at": 0.0, "data": None}


def _smart() -> dict | None:
    try:
        return json.loads(_SMART_PATH.read_text(encoding="utf-8"))
    except Exception:
        return None


def _parse_backup_name(name: str) -> datetime | None:
    match = _STAMP_RE.search(name)
    if not match:
        return None
    try:
        stamp = match.group(0).replace("_", "-")
        # El script genera el nombre con hora local (CET/CEST); lo convertimos
        # a un datetime consciente para que la API no muestre una hora falsa.
        return datetime.strptime(stamp, _DATE_FORMAT).astimezone()
    except ValueError:
        return None


def _entries(root: Path) -> list[Path] | None:
    try:
        return sorted(
            (
                item for item in root.iterdir()
                if item.is_dir() or (item.is_file() and not item.name.startswith("."))
            ),
            key=lambda item: item.stat().st_mtime,
            reverse=True,
        )
    except Exception:
        return None


def _items(entries: list[tuple[Path, Path, str]]) -> list[dict]:
    now = time.time()
    items = []
    for item, root, destination in entries[:12]:
        created = _parse_backup_name(item.name)
        stat = item.stat()
        items.append(
            {
                "name": item.name,
                "created": created.isoformat() if created else None,
                "age_hours": round((now - stat.st_mtime) / 3600, 1),
                "size_mb": round(stat.st_size / 1024**2, 1) if item.is_file() else None,
                "dir": str(root),
                "destination": destination,
            }
        )
    # Si no hay items, devolver una lista vacía con todos los campos explícitos
    if not items:
        return []
    return items


def _total_mb(root: Path) -> int | None:
    try:
        output = subprocess.run(
            ["timeout", "5s", "du", "-sm", str(root)],
            capture_output=True,
            text=True,
            timeout=7,
            check=True,
        ).stdout.split()[0]
        return int(output)
    except Exception:
        return None


def _backups() -> dict:
    # El script /usr/local/bin/backup-homelab.sh escribe en el HDD cuando está
    # montado y en el SD cuando no. El panel debe leer exactamente el mismo sitio.
    primary = Path(settings.backup_dir)
    fallback = Path(settings.backup_fallback_dir)

    all_entries: list[tuple[Path, Path, str]] = []
    roots = []
    for root, destination in (
        (primary, "HDD USB · NTFS"),
        (fallback, "SD local"),
    ):
        if not root.is_dir():
            continue
        entries = _entries(root)
        if entries is None:
            continue
        roots.append((root, destination))
        all_entries.extend((item, root, destination) for item in entries)

    if not roots:
        return {
            "available": False,
            "error": f"No existe {primary} ni {fallback}",
            "count": 0,
            "items": [],
            "latest": None,
            "size_mb": None,
            "dir": None,
        }

    # La copia más reciente puede estar en el SD aunque el HDD esté montado
    # (por ejemplo, si hoy se hizo con el disco desmontado).
    ranked = sorted(
        all_entries, key=lambda entry: entry[0].stat().st_mtime, reverse=True
    )
    items = _items(ranked)
    latest_root, latest_destination = (
        (ranked[0][1], ranked[0][2]) if ranked else roots[0]
    )

    total_mb = None
    for root, _ in roots:
        value = _total_mb(root)
        if value is not None:
            total_mb = (total_mb or 0) + value

    return {
        "available": True,
        "count": len(ranked),
        "latest": items[0] if items else None,
        "items": items,
        "size_mb": total_mb,
        "dir": str(latest_root),
        "destination": latest_destination,
        "using_fallback": latest_root == fallback,
        "roots": [str(root) for root, _ in roots],
    }


def _collect() -> dict:
    filesystems = []
    seen = set()
    media_mounts = []
    for part in psutil.disk_partitions(all=False):
        if part.mountpoint.startswith("/media/"):
            media_mounts.append(part.mountpoint)
        if part.mountpoint in seen:
            continue
        seen.add(part.mountpoint)
        try:
            usage = psutil.disk_usage(part.mountpoint)
        except Exception:
            continue
        filesystems.append(
            {
                "mount": part.mountpoint,
                "fstype": part.fstype,
                "percent": round(usage.percent, 1),
                "total_gb": round(usage.total / 1024**3, 1),
                "free_gb": round(usage.free / 1024**3, 1),
            }
        )

    return {
        "filesystems": filesystems,
        "backups": _backups(),
        "hdd": {
            "mounted": bool(media_mounts),
            "mount": media_mounts[0] if media_mounts else None,
        },
        "smart_available": shutil.which("smartctl") is not None,
        "smart": _smart(),
        "updated": datetime.now(timezone.utc).isoformat(),
    }


def cached() -> dict | None:
    with _cache_lock:
        return _cache["data"]


def snapshot() -> dict:
    now = time.monotonic()
    with _cache_lock:
        if _cache["data"] is not None and now - _cache["at"] < _CACHE_SECONDS:
            return _cache["data"]

    # `du -sm` puede tardar segundos; una sola petición lo ejecuta y el resto espera.
    with _refresh_lock:
        now = time.monotonic()
        with _cache_lock:
            if _cache["data"] is not None and now - _cache["at"] < _CACHE_SECONDS:
                return _cache["data"]

        data = _collect()
        with _cache_lock:
            _cache["at"] = time.monotonic()
            _cache["data"] = data
        return data
