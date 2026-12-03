"""Estado de Tailscale: handlers de `serve`, Funnel y peers de la malla."""

from __future__ import annotations

import json
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone

from backend.core.cache import TTLCache
from backend.core.shell import CommandError, run


def _json(args: list[str]) -> dict:
    return json.loads(run(args, timeout=8) or "{}")


def parse_peers(status: dict) -> list[dict]:
    peers = []
    for peer in (status.get("Peer") or {}).values():
        name = peer.get("HostName") or (peer.get("DNSName") or "").rstrip(".")
        if not name or "funnel-ingress" in name:
            continue
        peers.append({"name": name, "online": bool(peer.get("Online")), "os": peer.get("OS", "")})
    peers.sort(key=lambda item: (not item["online"], item["name"].lower()))
    return peers


def parse_hosts(serve: dict) -> list[dict]:
    allow_funnel = serve.get("AllowFunnel") or {}
    hosts = []
    for key, entry in (serve.get("Web") or {}).items():
        host, _, port = key.partition(":")
        handlers = [
            {"path": path, "target": value.get("Proxy") or value.get("Path") or value.get("Text") or ""}
            for path, value in ((entry or {}).get("Handlers") or {}).items()
        ]
        hosts.append(
            {"key": key, "host": host, "port": port, "funnel": bool(allow_funnel.get(key)), "handlers": handlers}
        )
    hosts.sort(key=lambda item: (item["port"] != "443", item["port"], item["host"]))
    return hosts


def _collect() -> dict:
    updated = datetime.now(timezone.utc).isoformat()
    try:
        with ThreadPoolExecutor(max_workers=2) as pool:
            serve_job = pool.submit(_json, ["tailscale", "serve", "status", "--json"])
            status_job = pool.submit(_json, ["tailscale", "status", "--json"])
            serve, status = serve_job.result(), status_job.result()
    except (CommandError, json.JSONDecodeError) as exc:
        return {
            "available": False,
            "error": str(exc) if isinstance(exc, CommandError) else "Respuesta de Tailscale no válida",
            "hosts": [],
            "peers": [],
            "funnel_hosts": [],
            "updated": updated,
        }

    allow_funnel = serve.get("AllowFunnel") or {}
    return {
        "available": True,
        "hostname": ((status.get("Self") or {}).get("DNSName") or "").rstrip("."),
        "hosts": parse_hosts(serve),
        "peers": parse_peers(status),
        "funnel_hosts": [key for key, enabled in allow_funnel.items() if enabled],
        "updated": updated,
    }


_cache = TTLCache(10, _collect)
snapshot = _cache.get
cached = _cache.peek
