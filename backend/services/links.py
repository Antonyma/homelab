"""Sondeo HTTP de los accesos del catálogo (estado y latencia)."""

from __future__ import annotations

import time
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor

from backend.core.cache import TTLCache
from backend.core.shell import CommandError
from backend.services import catalog, docker
from backend.services.catalog import LinkEntry

_DOCKER_SCHEME = "docker://"
_TIMEOUT_SECONDS = 3


def _docker_targets() -> dict[str, str]:
    names = [
        link.check[len(_DOCKER_SCHEME):].rpartition(":")[0]
        for link in catalog.load().links
        if link.check and link.check.startswith(_DOCKER_SCHEME)
    ]
    try:
        return docker.network_addresses(names)
    except CommandError:
        return {}


# Las IP de los contenedores cambian poco: no hace falta un `docker inspect` por sondeo.
_addresses = TTLCache(60, _docker_targets)


def resolve(check: str) -> str | None:
    if not check.startswith(_DOCKER_SCHEME):
        return check
    target, _, port = check[len(_DOCKER_SCHEME):].rpartition(":")
    address = _addresses.get().get(target)
    return f"http://{address}:{port}/" if address else None


def probe(url: str | None) -> dict:
    if url is None:
        return {"ok": False, "status": "contenedor sin IP", "latency_ms": None}
    started = time.monotonic()
    try:
        request = urllib.request.Request(url, headers={"User-Agent": "HomelabDeck/2"})
        with urllib.request.urlopen(request, timeout=_TIMEOUT_SECONDS) as response:
            code = response.status
    except urllib.error.HTTPError as exc:
        code = exc.code
    except Exception:
        return {"ok": False, "status": "sin respuesta", "latency_ms": None}
    latency = round((time.monotonic() - started) * 1000)
    # Criterio deliberado: cualquier respuesta < 500 (incl. 401/404 de paneles con login)
    # indica que el servicio está vivo; solo 5xx o la ausencia de respuesta cuentan como caído.
    return {"ok": code < 500, "status": code, "latency_ms": latency}


def _probe_link(link: LinkEntry) -> dict:
    result = probe(resolve(link.check or link.url))
    return {"key": link.key, "label": link.label, "icon": link.icon, "url": link.url, **result}


def _collect() -> dict:
    visible = [link for link in catalog.load().links if not link.hidden]
    if not visible:
        return {"items": [], "down": 0}
    with ThreadPoolExecutor(max_workers=min(8, len(visible))) as pool:
        items = list(pool.map(_probe_link, visible))
    return {"items": items, "down": sum(1 for item in items if not item["ok"])}


_cache = TTLCache(10, _collect)
snapshot = _cache.get
cached = _cache.peek
