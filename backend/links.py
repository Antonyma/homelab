import json
import subprocess
import time
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from threading import Lock

_CACHE_SECONDS = 10
_config_path = Path(__file__).resolve().parent / "links.json"
with _config_path.open(encoding="utf-8") as _file:
    LINKS = json.load(_file)

QR_TARGETS = {item["key"]: item["url"] for item in LINKS if item.get("qr")}
_cache_lock = Lock()
_refresh_lock = Lock()
_cache = {"at": 0.0, "data": None}


def _resolve(check: str) -> str:
    if not check.startswith("docker://"):
        return check
    target, _, port = check[len("docker://"):].rpartition(":")
    try:
        output = subprocess.run(
            ["timeout", "4s", "docker", "inspect", target, "--format",
             "{{json .NetworkSettings.Networks}}"],
            capture_output=True,
            text=True,
            timeout=6,
            check=True,
        ).stdout
        networks = json.loads(output)
        preferred = networks.get("proxy_net", {})
        address = preferred.get("IPAddress") or next(
            (item.get("IPAddress") for item in networks.values() if item.get("IPAddress")),
            "",
        )
        if address:
            return f"http://{address}:{port}/"
    except Exception:
        pass
    return check


def _probe(url: str) -> dict:
    started = time.monotonic()
    try:
        request = urllib.request.Request(url, headers={"User-Agent": "HomelabDeck/1.0"})
        with urllib.request.urlopen(request, timeout=3) as response:
            code = response.status
    except urllib.error.HTTPError as exc:
        code = exc.code
    except Exception:
        # No expongas trazas de urllib en la UI; el estado HTTP ya está en los logs.
        return {"ok": False, "status": "sin respuesta", "latency_ms": None}

    latency = round((time.monotonic() - started) * 1000)
    return {"ok": code < 500, "status": code, "latency_ms": latency}


def _collect() -> dict:
    visible = [link for link in LINKS if not link.get("hidden")]

    def probe(link: dict) -> tuple[dict, dict]:
        return link, _probe(_resolve(link.get("check") or link["url"]))

    if visible:
        with ThreadPoolExecutor(max_workers=min(8, len(visible))) as pool:
            results = list(pool.map(probe, visible))
    else:
        results = []

    items = [
        {
            "key": link["key"],
            "label": link["label"],
            "icon": link.get("icon", "◇"),
            "url": link["url"],
            **result,
        }
        for link, result in results
    ]
    return {"items": items, "down": sum(1 for item in items if not item["ok"])}


def cached() -> dict | None:
    with _cache_lock:
        return _cache["data"]


def snapshot() -> dict:
    now = time.monotonic()
    with _cache_lock:
        if _cache["data"] is not None and now - _cache["at"] < _CACHE_SECONDS:
            return _cache["data"]

    # Un solo sondeo a la vez: el resto de peticiones esperan y reciben la caché.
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
