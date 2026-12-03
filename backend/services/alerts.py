"""Alertas correlacionadas a partir de las cachés ya pobladas del resto de fuentes."""

from __future__ import annotations

from datetime import datetime, timezone
from threading import Lock

from backend.core.cache import TTLCache
from backend.services import docker, links, metrics, storage, tailscale

_ORDER = {"critical": 0, "warning": 1, "info": 2}

TEMP_WARN_C = 72
TEMP_CRIT_C = 82
DISK_WARN_PERCENT = 92
BACKUP_MAX_AGE_HOURS = 48


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


class AlertEngine:
    """Mantiene el instante de inicio de cada alerta mientras siga activa."""

    def __init__(self) -> None:
        self._lock = Lock()
        self._active: dict[str, dict] = {}
        # Contenedores que se han visto en marcha: si pasan a detenidos, alertan
        # hasta que vuelvan a arrancar o desaparezcan (antes solo duraba un ciclo).
        self._seen_running: set[str] = set()
        self._agent_seen = False

    def evaluate(self, snapshots: dict) -> dict:
        host = snapshots.get("host") or {}
        containers = snapshots.get("containers")
        agent = snapshots.get("agent") or {}
        link_data = snapshots.get("links")
        tail = snapshots.get("tail")
        storage_data = snapshots.get("storage")

        found: dict[str, tuple[str, str, str]] = {}

        def add(alert_id: str, level: str, title: str, detail: str) -> None:
            found[alert_id] = (level, title, detail)

        temp = host.get("temp_c")
        if isinstance(temp, (int, float)):
            if temp >= TEMP_CRIT_C:
                add("temp", "critical", "Temperatura crítica", f"CPU a {temp} °C")
            elif temp >= TEMP_WARN_C:
                add("temp", "warning", "Temperatura alta", f"CPU a {temp} °C")
        if (host.get("disk_percent") or 0) >= DISK_WARN_PERCENT:
            add("disk-root", "warning", "Disco casi lleno", f"{host['disk_percent']}% usado en /")

        # None = caché aún fría: no se evalúa para no generar falsos positivos.
        if containers is not None:
            if not containers.get("available"):
                add("docker", "critical", "Docker no disponible", str(containers.get("error") or "")[:120])
            else:
                present = set()
                for item in containers.get("items", []):
                    name = item["name"]
                    present.add(name)
                    if item.get("running"):
                        self._seen_running.add(name)
                    elif name in self._seen_running:
                        add(
                            f"container:{name}",
                            "warning",
                            "Contenedor detenido",
                            f"{name}: {item.get('state') or 'detenido'}",
                        )
                self._seen_running &= present

        if agent.get("online"):
            self._agent_seen = True
        elif self._agent_seen:
            add("agent", "info", "PC sin telemetría", "El agente de Windows no envía muestras")

        for item in (link_data or {}).get("items", []):
            if not item.get("ok"):
                add(f"link:{item.get('key')}", "warning", "Acceso caído", f"{item.get('label')}: {item.get('status')}")

        if tail is not None:
            if not tail.get("available"):
                add("tailscale", "warning", "Tailscale sin datos", str(tail.get("error") or "La CLI no responde")[:120])
            elif not tail.get("funnel_hosts"):
                add("funnel", "warning", "Funnel desactivado", "Ningún servicio está expuesto públicamente")

        if storage_data is not None:
            backups = storage_data.get("backups") or {}
            latest = backups.get("latest") or {}
            if not backups.get("available"):
                add("backup", "warning", "Sin copias", str(backups.get("error") or "Directorio no disponible")[:120])
            else:
                age = latest.get("age_hours")
                if age is None or age > BACKUP_MAX_AGE_HOURS:
                    add("backup", "warning", "Copia antigua", f"Última: {latest.get('name', 'ninguna')}")

            for device in (storage_data.get("smart") or {}).get("devices", []):
                if device.get("status") in ("FAILED", "ERROR"):
                    name = device.get("device", "?")
                    add(f"smart:{name}", "critical", "SMART degradado", f"{name}: {device.get('status')}")

            for fs in storage_data.get("filesystems", []):
                if (fs.get("percent") or 0) >= DISK_WARN_PERCENT and fs.get("mount") != "/":
                    add(
                        f"fs:{fs.get('mount')}",
                        "warning",
                        "Partición casi llena",
                        f"{fs.get('mount')} al {fs.get('percent')}%",
                    )

        now = _now()
        with self._lock:
            for alert_id in list(self._active):
                if alert_id not in found:
                    del self._active[alert_id]
            for alert_id, (level, title, detail) in found.items():
                previous = self._active.get(alert_id)
                self._active[alert_id] = {
                    "id": alert_id,
                    "level": level,
                    "title": title,
                    "detail": detail,
                    # El nivel o el detalle pueden cambiar; el inicio se conserva.
                    "since": previous["since"] if previous else now,
                }
            items = sorted(
                (dict(item) for item in self._active.values()),
                key=lambda item: (_ORDER.get(item["level"], 9), item["title"].lower()),
            )
        return {"items": items, "count": len(items), "updated": now}


engine = AlertEngine()


def _collect() -> dict:
    # Solo cachés ya pobladas: /api/alerts nunca espera a `du`, Tailscale ni sondeos HTTP.
    return engine.evaluate(
        {
            "host": metrics.host_snapshot(),
            "containers": docker.cached(),
            "agent": metrics.agent_snapshot(),
            "links": links.cached(),
            "tail": tailscale.cached(),
            "storage": storage.cached(),
        }
    )


_cache = TTLCache(5, _collect)
snapshot = _cache.get
