"""Contenedores Docker vía CLI: listado con caché, acciones, detalle y logs."""

from __future__ import annotations

import json
import re
from typing import Literal

from backend.core.cache import TTLCache
from backend.core.shell import CommandError, run

ContainerAction = Literal["start", "stop", "restart"]

_NAME_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9_.-]{0,127}$")
_ANSI_RE = re.compile(r"\x1b\[[0-9;?]*[A-Za-z]")
_PS_FORMAT = "{{.ID}}|{{.Names}}|{{.Image}}|{{.Status}}|{{.State}}"
_STATS_FORMAT = "{{.Name}}|{{.CPUPerc}}|{{.MemPerc}}"
_MAX_LOG_CHARS = 20_000

Stats = dict[str, tuple[float, float]]


def validate_name(name: str) -> str:
    if not _NAME_RE.match(name):
        raise ValueError("Nombre de contenedor no válido")
    return name


def _percentage(value: str) -> float | None:
    try:
        return round(float(value.strip().rstrip("%")), 1)
    except (TypeError, ValueError):
        return None


def parse_ps(output: str) -> list[dict]:
    items = []
    for line in output.splitlines():
        parts = [part.strip() for part in line.split("|")]
        if len(parts) < 5 or not parts[1]:
            continue
        short_id, name, image, status, state = parts[:5]
        items.append(
            {
                "name": name,
                "short_id": short_id[:12] or name,
                "image": image,
                "state": status,
                "running": state.lower() == "running",
            }
        )
    return items


def parse_stats(output: str) -> Stats:
    stats: Stats = {}
    for line in output.splitlines():
        parts = line.split("|")
        if len(parts) < 3:
            continue
        cpu, mem = _percentage(parts[1]), _percentage(parts[2])
        if cpu is not None and mem is not None:
            stats[parts[0].strip()] = (cpu, mem)
    return stats


def _load_metadata() -> list[dict]:
    return parse_ps(run(["docker", "ps", "-a", "--format", _PS_FORMAT], timeout=6))


def _load_stats() -> dict:
    # `docker stats` es la llamada más cara del panel: caché propia y más larga.
    try:
        output = run(["docker", "stats", "--no-stream", "--format", _STATS_FORMAT], timeout=6)
    except CommandError:
        return {"available": False, "items": {}}
    return {"available": True, "items": parse_stats(output)}


_metadata = TTLCache(5, _load_metadata)
_stats = TTLCache(10, _load_stats)


def compose(metadata: list[dict], stats: dict) -> dict:
    items = []
    for item in metadata:
        cpu, mem = stats["items"].get(item["name"], (None, None))
        items.append({**item, "cpu_percent": cpu, "mem_percent": mem})
    items.sort(key=lambda item: (not item["running"], item["name"].lower()))
    return {"available": True, "stats_available": stats["available"], "items": items}


def list_containers() -> dict:
    try:
        metadata = _metadata.get()
    except CommandError as exc:
        return {"available": False, "error": str(exc), "items": []}
    return compose(metadata, _stats.get())


def cached() -> dict | None:
    """Último listado ya calculado, sin lanzar `docker` (lo usa /api/alerts)."""
    metadata = _metadata.peek()
    if metadata is None:
        return None
    return compose(metadata, _stats.peek() or {"available": False, "items": {}})


def apply_action(name: str, action: ContainerAction) -> dict:
    validate_name(name)
    run(["docker", action, name], timeout=30)
    _metadata.invalidate()
    _stats.invalidate()
    return {"name": name, "action": action, "ok": True}


def logs(name: str, lines: int = 120) -> str:
    validate_name(name)
    lines = max(20, min(400, int(lines)))
    output = run(["docker", "logs", "--tail", str(lines), name], timeout=8, merge_stderr=True)
    return _ANSI_RE.sub("", output).replace("\r\n", "\n")[-_MAX_LOG_CHARS:]


def detail(name: str) -> dict:
    validate_name(name)
    try:
        info = json.loads(run(["docker", "inspect", name], timeout=6))[0]
    except CommandError as exc:
        if "no such" in str(exc).lower():
            raise LookupError(f"No existe el contenedor {name}") from exc
        raise
    except (json.JSONDecodeError, IndexError) as exc:
        raise CommandError("docker inspect devolvió una respuesta no válida") from exc
    state = info.get("State") or {}
    config = info.get("Config") or {}
    host_config = info.get("HostConfig") or {}
    networking = info.get("NetworkSettings") or {}
    labels = config.get("Labels") or {}

    return {
        "name": name,
        "id": (info.get("Id") or "")[:12],
        "image": config.get("Image", ""),
        "created": info.get("Created", ""),
        "started_at": state.get("StartedAt", ""),
        "status": state.get("Status", ""),
        "running": bool(state.get("Running")),
        "health": (state.get("Health") or {}).get("Status"),
        "restart_count": state.get("RestartCount", 0),
        "restart_policy": (host_config.get("RestartPolicy") or {}).get("Name") or None,
        "networks": sorted((networking.get("Networks") or {}).keys()),
        "ports": sorted((networking.get("Ports") or {}).keys()),
        "mounts": len(info.get("Mounts") or []),
        "compose": labels.get("com.docker.compose.project") or None,
    }


def network_addresses(names: list[str], preferred_network: str = "proxy_net") -> dict[str, str]:
    """IP de cada contenedor (prefiere `preferred_network`). Una sola llamada a docker."""
    if not names:
        return {}
    output = run(
        ["docker", "inspect", "--format", "{{.Name}}|{{json .NetworkSettings.Networks}}", *names],
        timeout=6,
        check=False,  # si falta un contenedor, el resto sigue siendo válido
    )
    addresses: dict[str, str] = {}
    for line in output.splitlines():
        name, _, raw = line.partition("|")
        try:
            networks = json.loads(raw) or {}
        except json.JSONDecodeError:
            continue
        preferred = (networks.get(preferred_network) or {}).get("IPAddress")
        fallback = next((net.get("IPAddress") for net in networks.values() if net.get("IPAddress")), "")
        if preferred or fallback:
            addresses[name.lstrip("/")] = preferred or fallback
    return addresses
