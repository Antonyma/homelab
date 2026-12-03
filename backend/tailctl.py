import json
import subprocess
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from threading import Lock

_CACHE_SECONDS = 10
_cache_lock = Lock()
_refresh_lock = Lock()
_cache = {"at": 0.0, "data": None}


def _json(args: list[str]) -> dict:
    output = subprocess.run(
        args,
        capture_output=True,
        text=True,
        timeout=8,
        check=True,
    ).stdout
    return json.loads(output)


def _peers(status: dict) -> list[dict]:
    peers = []
    for peer in status.get("Peer", {}).values():
        name = peer.get("HostName") or peer.get("DNSName", "").rstrip(".")
        if not name or "funnel-ingress" in name:
            continue
        peers.append(
            {
                "name": name,
                "online": bool(peer.get("Online")),
                "os": peer.get("OS", ""),
            }
        )
    peers.sort(key=lambda item: (not item["online"], item["name"].lower()))
    return peers


def _collect() -> dict:
    try:
        with ThreadPoolExecutor(max_workers=2) as pool:
            serve_future = pool.submit(_json, ["tailscale", "serve", "status", "--json"])
            status_future = pool.submit(_json, ["tailscale", "status", "--json"])
            serve = serve_future.result()
            status = status_future.result()
    except Exception:
        return {
            "available": False,
            "error": "No se pudo consultar Tailscale",
            "hosts": [],
            "peers": [],
            "funnel_hosts": [],
            "updated": datetime.now(timezone.utc).isoformat(),
        }

    allow_funnel = serve.get("AllowFunnel", {}) or {}
    hosts = []
    for key, entry in (serve.get("Web", {}) or {}).items():
        host, _, port = key.partition(":")
        handlers = [
            {
                "path": path,
                "target": (value.get("Proxy") or value.get("Path") or value.get("Text") or ""),
            }
            for path, value in (entry.get("Handlers", {}) or {}).items()
        ]
        hosts.append(
            {
                "key": key,
                "host": host,
                "port": port,
                "funnel": bool(allow_funnel.get(key)),
                "handlers": handlers,
            }
        )
    hosts.sort(key=lambda item: (item["port"] != "443", item["port"], item["host"]))

    return {
        "available": True,
        "hostname": (status.get("Self", {}) or {}).get("DNSName", "").rstrip("."),
        "hosts": hosts,
        "peers": _peers(status),
        "funnel_hosts": [key for key, enabled in allow_funnel.items() if enabled],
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
