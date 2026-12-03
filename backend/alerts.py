import time
from datetime import datetime, timezone
from threading import Lock

from backend import dockerctl, links, metrics, storage, tailctl

_lock = Lock()
_previous_running: dict[str, bool] = {}
_active: dict[str, dict] = {}
_agent_seen = False

_ORDER = {"critical": 0, "warning": 1, "info": 2}


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


def evaluate(snapshots: dict) -> dict:
    host = snapshots.get("host") or {}
    containers = snapshots.get("containers") or {}
    agent = snapshots.get("agent") or {}
    links = snapshots.get("links") or {}
    tail = snapshots.get("tail") or {}
    storage = snapshots.get("storage") or {}

    global _agent_seen
    seen: set[str] = set()

    def add(alert_id: str, level: str, title: str, detail: str) -> None:
        seen.add(alert_id)
        with _lock:
            if alert_id not in _active:
                _active[alert_id] = {
                    "id": alert_id,
                    "level": level,
                    "title": title,
                    "detail": detail,
                    "since": _now(),
                }

    temp = host.get("temp_c")
    if isinstance(temp, (int, float)):
        if temp >= 82:
            add("temp", "critical", "Temperatura crítica", f"CPU a {temp} °C")
        elif temp >= 72:
            add("temp", "warning", "Temperatura alta", f"CPU a {temp} °C")
    if (host.get("disk_percent") or 0) >= 92:
        add("disk-root", "warning", "Disco casi lleno", f"{host['disk_percent']}% usado en /")

    if not containers.get("available"):
        add("docker", "critical", "Docker no disponible", str(containers.get("error", ""))[:120])
    else:
        for item in containers.get("items", []):
            name = item["name"]
            running = bool(item.get("running"))
            if _previous_running.get(name) is True and not running:
                add(
                    f"container:{name}",
                    "warning",
                    "Contenedor detenido",
                    f"{name} pasó a {item.get('state', 'stopped')}",
                )
            _previous_running[name] = running

    if agent.get("online"):
        _agent_seen = True
    elif _agent_seen:
        add("agent", "info", "PC sin telemetría", "El agente de Windows no envía muestras")

    for item in links.get("items", []):
        if not item.get("ok"):
            add(
                f"link:{item.get('key')}",
                "warning",
                "Acceso caído",
                f"{item.get('label')}: {item.get('status')}",
            )

    if not tail.get("available"):
        add("tailscale", "warning", "Tailscale sin datos", "La CLI no responde; revisa el servicio.")
    elif not tail.get("funnel_hosts"):
        add("funnel", "warning", "Funnel desactivado", "Facturación no está expuesta públicamente")

    backups = storage.get("backups") or {}
    latest = backups.get("latest") or {}
    if not backups.get("available"):
        add("backup", "warning", "Sin copias", str(backups.get("error", "Directorio no disponible"))[:120])
    else:
        age = latest.get("age_hours")
        if age is None or age > 48:
            add("backup", "warning", "Copia antigua", f"Última: {latest.get('name', 'desconocida')}")

    for device in (storage.get("smart") or {}).get("devices", []):
        if device.get("status") in ("FAILED", "ERROR"):
            add(
                f"smart:{device.get('device', '?')}",
                "critical",
                "SMART degradado",
                f"{device.get('device', '?')}: {device.get('status')}",
            )

    for fs in storage.get("filesystems", []):
        if (fs.get("percent") or 0) >= 92:
            add(
                f"fs:{fs.get('mount')}",
                "warning",
                "Partición casi llena",
                f"{fs.get('mount')} al {fs.get('percent')}%",
            )

    with _lock:
        for alert_id in list(_active):
            if alert_id not in seen:
                _active.pop(alert_id, None)
        items = sorted(
            _active.values(),
            key=lambda item: (_ORDER.get(item["level"], 9), item["title"].lower()),
        )
    return {"items": items, "count": len(items), "updated": _now()}


_COMPOSITE_SECONDS = 5
_composite_lock = Lock()
_composite_refresh_lock = Lock()
_composite_cache: dict = {"at": 0.0, "data": None}


def snapshot() -> dict:
    """Evalúa las alertas sobre el snapshot agregado, no seis veces por petición."""
    now = time.monotonic()
    with _composite_lock:
        if _composite_cache["data"] is not None and now - _composite_cache["at"] < _COMPOSITE_SECONDS:
            return _composite_cache["data"]

    with _composite_refresh_lock:
        now = time.monotonic()
        with _composite_lock:
            if _composite_cache["data"] is not None and now - _composite_cache["at"] < _COMPOSITE_SECONDS:
                return _composite_cache["data"]

        # Solo se usan cachés ya pobladas: /api/alerts nunca espera a `du`, a
        # Tailscale ni a los sondeos HTTP. Las fuentes frías se omiten sin
        # generar falsos positivos hasta que el poller lento las rellene.
        containers = dockerctl.cached()
        tail = tailctl.cached()
        storage_data = storage.cached()
        data = evaluate(
            {
                "host": metrics.host_snapshot(),
                "containers": containers if containers is not None else {"available": True, "items": []},
                "agent": metrics.agent_snapshot(),
                "links": links.cached() or {"items": [], "down": 0},
                "tail": tail if tail is not None else {"available": True, "funnel_hosts": ["pendiente"]},
                "storage": storage_data if storage_data is not None else {
                    "backups": {"available": True},
                    "filesystems": [],
                    "smart": {},
                },
            }
        )
        with _composite_lock:
            _composite_cache["at"] = time.monotonic()
            _composite_cache["data"] = data
        return data
