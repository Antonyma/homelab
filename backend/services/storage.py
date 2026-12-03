"""Copias de seguridad, sistemas de ficheros y estado SMART."""

from __future__ import annotations

import json
import os
import re
import shutil
import time
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path

import psutil

from backend.core.cache import TTLCache
from backend.core.config import settings
from backend.core.shell import CommandError, run

_GB = 1024**3
_MB = 1024**2
_DATE_FORMAT = "%Y%m%d-%H%M%S"
_STAMP_RE = re.compile(r"\d{8}[-_]\d{6}")
_MAX_ITEMS = 12
# Montajes de solo lectura o virtuales que siempre están "llenos" (snaps, overlays).
_IGNORED_FS = {"squashfs", "overlay", "tmpfs", "devtmpfs", "iso9660"}


@dataclass(frozen=True)
class BackupEntry:
    path: Path
    mtime: float
    size: int
    is_dir: bool
    root: Path
    destination: str


def parse_backup_name(name: str) -> datetime | None:
    match = _STAMP_RE.search(name)
    if not match:
        return None
    try:
        # El script usa la hora local de la Pi: la convertimos en un datetime con zona.
        return datetime.strptime(match.group(0).replace("_", "-"), _DATE_FORMAT).astimezone()
    except ValueError:
        return None


def _scan(root: Path, destination: str) -> list[BackupEntry] | None:
    """Un solo `stat` por entrada (antes se hacían tres)."""
    try:
        entries = []
        with os.scandir(root) as iterator:
            for item in iterator:
                if item.name.startswith("."):
                    continue
                try:
                    info = item.stat()
                    is_dir = item.is_dir()
                    is_file = item.is_file()
                except OSError:
                    continue  # symlink roto o entrada ilegible: no invalida el resto del directorio
                if not is_dir and not is_file:
                    continue
                entries.append(BackupEntry(Path(item.path), info.st_mtime, info.st_size, is_dir, root, destination))
        return entries
    except OSError:
        return None


def _du_mb(path: Path) -> int:
    try:
        return int(run(["du", "-sm", str(path)], timeout=20).split()[0])
    except (CommandError, ValueError, IndexError):
        return 0


def _directory_sizes() -> dict[str, int]:
    """Tamaño de las copias que son directorios. `du` sobre el HDD NTFS es lo más
    caro del panel, así que se calcula como mucho cada 10 minutos y en segundo plano."""
    sizes: dict[str, int] = {}
    for root in (settings.backup_dir, settings.backup_fallback_dir):
        for entry in _scan(root, "") or []:
            if entry.is_dir:
                sizes[str(entry.path)] = _du_mb(entry.path)
    return sizes


_dir_sizes = TTLCache(600, _directory_sizes)


def _item(entry: BackupEntry, now: float) -> dict:
    created = parse_backup_name(entry.path.name)
    return {
        "name": entry.path.name,
        "created": created.isoformat() if created else None,
        "age_hours": round(max(0.0, now - entry.mtime) / 3600, 1),
        "size_mb": None if entry.is_dir else round(entry.size / _MB, 1),
        "dir": str(entry.root),
        "destination": entry.destination,
    }


def backups() -> dict:
    primary, fallback = settings.backup_dir, settings.backup_fallback_dir
    found: list[BackupEntry] = []
    roots: list[Path] = []
    for root, destination in ((primary, "HDD USB"), (fallback, "SD local")):
        entries = _scan(root, destination) if root.is_dir() else None
        if entries is None:
            continue
        roots.append(root)
        found.extend(entries)

    if not roots:
        return {
            "available": False,
            "error": f"No existe {primary} ni {fallback}",
            "count": 0,
            "items": [],
            "latest": None,
            "size_mb": None,
            "dir": None,
            "destination": None,
            "using_fallback": False,
            "roots": [],
        }

    # La copia más reciente puede estar en la SD aunque el HDD esté montado.
    found.sort(key=lambda entry: entry.mtime, reverse=True)
    now = time.time()
    items = [_item(entry, now) for entry in found[:_MAX_ITEMS]]

    # `du` es lento (HDD NTFS): nunca se espera dentro de la petición. Se sirve el último
    # valor conocido y se recalcula en segundo plano.
    dir_sizes: dict[str, int] = {}
    if any(entry.is_dir for entry in found):
        dir_sizes = _dir_sizes.peek() or {}
        _dir_sizes.refresh_async()
    total_bytes = sum(entry.size for entry in found if not entry.is_dir)
    total_mb = round(total_bytes / _MB + sum(dir_sizes.get(str(entry.path), 0) for entry in found if entry.is_dir))

    latest = found[0] if found else None
    latest_root = latest.root if latest else roots[0]
    return {
        "available": True,
        "count": len(found),
        "latest": items[0] if items else None,
        "items": items,
        "size_mb": total_mb,
        "dir": str(latest_root),
        "destination": latest.destination if latest else None,
        "using_fallback": latest_root == fallback,
        "roots": [str(root) for root in roots],
    }


def _smart() -> dict | None:
    try:
        return json.loads(settings.smart_status_path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return None


def filesystems() -> tuple[list[dict], list[str]]:
    result, seen, media = [], set(), []
    for part in psutil.disk_partitions(all=False):
        if part.mountpoint in seen or part.fstype in _IGNORED_FS:
            continue
        seen.add(part.mountpoint)
        if part.mountpoint.startswith("/media/"):
            media.append(part.mountpoint)
        try:
            usage = psutil.disk_usage(part.mountpoint)
        except OSError:
            continue
        if usage.total == 0:
            continue
        result.append(
            {
                "mount": part.mountpoint,
                "fstype": part.fstype,
                "percent": round(usage.percent, 1),
                "total_gb": round(usage.total / _GB, 1),
                "used_gb": round(usage.used / _GB, 1),
                "free_gb": round(usage.free / _GB, 1),
            }
        )
    return result, media


def _collect() -> dict:
    fs, media = filesystems()
    return {
        "filesystems": fs,
        "backups": backups(),
        "hdd": {"mounted": bool(media), "mount": media[0] if media else None},
        "smart_available": shutil.which("smartctl") is not None or settings.smart_status_path.exists(),
        "smart": _smart(),
        "updated": datetime.now(timezone.utc).isoformat(),
    }


_cache = TTLCache(30, _collect)
snapshot = _cache.get
cached = _cache.peek
