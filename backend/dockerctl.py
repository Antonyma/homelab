import json
import os
import re
import subprocess
import time
from threading import Lock

_NAME_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9_.-]*$")
_ALLOWED_ACTIONS = {"start", "stop", "restart"}

_META_SECONDS = 5
_STATS_SECONDS = 10
_meta_lock = Lock()
_meta_refresh_lock = Lock()
_meta_cache: dict = {"at": 0.0, "data": None}
_stats_lock = Lock()
_stats_refresh_lock = Lock()
_stats_cache: dict = {"at": 0.0, "data": None}


def _command(args: list[str]) -> list[str]:
    # `timeout` is coreutils on the Pi but not a command wrapper on Windows.
    return args[2:] if os.name == "nt" and args[:1] == ["timeout"] else args


def _run(args: list[str], timeout: int) -> str:
    command = _command(args)
    try:
        return subprocess.run(
            command,
            capture_output=True,
            text=True,
            timeout=timeout,
            check=True,
        ).stdout
    except FileNotFoundError as exc:
        raise RuntimeError(f"comando no disponible: {command[0]}") from exc


def _percentage(value: str) -> float:
    try:
        return round(float(value.strip().rstrip("%")), 1)
    except (TypeError, ValueError):
        return 0.0


def _metadata() -> list[dict]:
    now = time.monotonic()
    with _meta_lock:
        cached = _meta_cache["data"]
        if cached is not None and now - _meta_cache["at"] < _META_SECONDS:
            return cached

    # Single-flight: dos peticiones simultáneas no lanzan dos `docker ps`.
    with _meta_refresh_lock:
        now = time.monotonic()
        with _meta_lock:
            cached = _meta_cache["data"]
            if cached is not None and now - _meta_cache["at"] < _META_SECONDS:
                return cached

        output = _run(
            [
                "timeout",
                "5s",
                "docker",
                "ps",
                "-a",
                "--format",
                "{{.ID}}|{{.Names}}|{{.Image}}|{{.Status}}|{{.State}}",
            ],
            timeout=7,
        )

        items = []
        for line in output.splitlines():
            parts = line.split("|")
            if len(parts) < 5:
                continue
            short_id, name, image, status, state = (part.strip() for part in parts[:5])
            items.append(
                {
                    "name": name,
                    "short_id": (short_id[:12] if short_id else name),
                    "image": image,
                    "state": status,
                    "running": state.lower() == "running",
                }
            )

        with _meta_lock:
            _meta_cache["at"] = time.monotonic()
            _meta_cache["data"] = items
        return items


def _stats_map() -> dict:
    """CPU/RAM con caché propia: `docker stats` es la llamada más cara del panel."""
    now = time.monotonic()
    with _stats_lock:
        cached = _stats_cache["data"]
        if cached is not None and now - _stats_cache["at"] < _STATS_SECONDS:
            return cached

    with _stats_refresh_lock:
        now = time.monotonic()
        with _stats_lock:
            cached = _stats_cache["data"]
            if cached is not None and now - _stats_cache["at"] < _STATS_SECONDS:
                return cached

        try:
            output = _run(
                [
                    "timeout",
                    "3s",
                    "docker",
                    "stats",
                    "--no-stream",
                    "--format",
                    "{{.Name}}|{{.CPUPerc}}|{{.MemPerc}}",
                ],
                timeout=5,
            )
        except Exception:
            data = {"available": False, "items": {}}
        else:
            stats = {}
            for line in output.splitlines():
                parts = line.split("|")
                if len(parts) >= 3:
                    stats[parts[0].strip()] = (_percentage(parts[1]), _percentage(parts[2]))
            data = {"available": True, "items": stats}

        with _stats_lock:
            _stats_cache["at"] = time.monotonic()
            _stats_cache["data"] = data
        return data


def _compose(metadata: list[dict], stats: dict) -> dict:
    items = []
    for item in metadata:
        cpu, mem = stats["items"].get(item["name"], (None, None))
        items.append({**item, "cpu_percent": cpu, "mem_percent": mem})
    items.sort(key=lambda item: (not item["running"], item["name"]))
    return {
        "available": True,
        "stats_available": stats["available"],
        "items": items,
    }


def list_containers() -> dict:
    try:
        metadata = _metadata()
    except Exception:
        return {"available": False, "error": "el motor no responde", "items": []}

    return _compose(metadata, _stats_map())


def cached() -> dict | None:
    """Último resultado ya calculado, sin lanzar `docker` desde /api/alerts."""
    with _meta_lock:
        metadata = _meta_cache["data"]
    if metadata is None:
        return None
    with _stats_lock:
        stats = _stats_cache["data"] or {"available": False, "items": {}}
    return _compose(metadata, stats)


def _clear_caches() -> None:
    with _meta_lock:
        _meta_cache["data"] = None
    with _stats_lock:
        _stats_cache["data"] = None


def apply_action(name: str, action: str) -> dict:
    if action not in _ALLOWED_ACTIONS:
        raise ValueError("Acción no soportada")
    if not _NAME_RE.match(name):
        raise ValueError("Nombre de contenedor no válido")
    _run(["timeout", "10s", "docker", action, name], timeout=12)
    _clear_caches()
    return {"name": name, "action": action, "ok": True}


def logs(name: str, lines: int = 120) -> str:
    if not _NAME_RE.match(name):
        raise ValueError("Nombre de contenedor no válido")
    lines = max(20, min(400, int(lines)))
    try:
        result = subprocess.run(
            _command(["timeout", "5s", "docker", "logs", "--tail", str(lines), name]),
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
            text=True,
            timeout=7,
        )
        clean = re.sub(r"\x1b\[[0-9;]*[A-Za-z]", "", result.stdout)
        return clean.replace("\r\n", "\n")[-20000:]
    except Exception as exc:
        return f"No se pudieron leer los logs: {exc}"


def detail(name: str) -> dict:
    if not _NAME_RE.match(name):
        raise ValueError("Nombre de contenedor no válido")

    raw = _run(["timeout", "5s", "docker", "inspect", name], timeout=7)
    info = json.loads(raw)[0]
    state = info.get("State", {}) or {}
    config = info.get("Config", {}) or {}
    networking = info.get("NetworkSettings", {}) or {}
    labels = config.get("Labels", {}) or {}

    recent_logs = logs(name, 60)[-8000:]

    return {
        "name": name,
        "id": (info.get("Id") or "")[:12],
        "image": config.get("Image", ""),
        "created": info.get("Created", ""),
        "status": state.get("Status", ""),
        "running": bool(state.get("Running")),
        "health": (state.get("Health", {}) or {}).get("Status"),
        "restart_count": state.get("RestartCount", 0),
        "restart_policy": (info.get("HostConfig", {}) or {}).get("RestartPolicy", {}).get("Name"),
        "networks": sorted((networking.get("Networks", {}) or {}).keys()),
        "ports": sorted((networking.get("Ports", {}) or {}).keys()),
        "mounts": len(info.get("Mounts", []) or []),
        "compose": labels.get("com.docker.compose.project", ""),
        "logs": recent_logs,
    }
