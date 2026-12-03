"""Métricas de la Raspberry (muestreo en segundo plano) y del agente de Windows."""

from __future__ import annotations

import logging
import platform
import threading
import time
from collections import deque
from datetime import datetime, timezone
from threading import Event, Lock

import psutil

from backend.core.config import settings
from backend.models import AgentSample

log = logging.getLogger("homelabdeck.metrics")

_GB = 1024**3
_SAMPLE_INTERVAL_S = 2
_BOOT_TIME = psutil.boot_time()
_PREFERRED_SENSORS = ("cpu_thermal", "coretemp", "k10temp", "soc_thermal")

# (instante de recepción en el servidor, muestra): la hora del cliente no es de fiar.
_agent_samples: deque[tuple[datetime, AgentSample]] = deque(maxlen=settings.agent_max_history)
_agent_lock = Lock()

_host_lock = Lock()
_host_snapshot: dict | None = None
_sampler_lock = Lock()
_sampler_stop = Event()
_sampler_thread: threading.Thread | None = None

NetState = tuple[float, int, int]


def _temperature() -> float | None:
    reader = getattr(psutil, "sensors_temperatures", None)
    sensors = (reader() if reader else {}) or {}
    for name in (*_PREFERRED_SENSORS, *sensors.keys()):
        entries = sensors.get(name)
        if entries:
            return round(entries[0].current, 1)
    return None


def _collect(previous: NetState | None) -> tuple[dict, NetState]:
    """Muestra no bloqueante; la tasa de red se calcula frente a la anterior."""
    now = time.monotonic()
    cores = psutil.cpu_percent(interval=None, percpu=True)
    mem = psutil.virtual_memory()
    disk = psutil.disk_usage("/")
    net = psutil.net_io_counters()

    sent_mbps = recv_mbps = 0.0
    if previous is not None and net is not None:
        elapsed = now - previous[0]
        if elapsed > 0:
            sent_mbps = max(0, net.bytes_sent - previous[1]) * 8 / elapsed / 1e6
            recv_mbps = max(0, net.bytes_recv - previous[2]) * 8 / elapsed / 1e6

    snapshot = {
        "hostname": platform.node(),
        "os": f"{platform.system()} {platform.release()}",
        "arch": platform.machine(),
        # Media de los núcleos: una sola lectura de psutil para total y por núcleo.
        "cpu_percent": round(sum(cores) / len(cores), 1) if cores else 0.0,
        "cpu_cores": [round(value, 1) for value in cores],
        "ram_percent": round(mem.percent, 1),
        "ram_used_gb": round(mem.used / _GB, 1),
        "ram_total_gb": round(mem.total / _GB, 1),
        "disk_percent": round(disk.percent, 1),
        "disk_used_gb": round(disk.used / _GB, 1),
        "disk_total_gb": round(disk.total / _GB, 1),
        "temp_c": _temperature(),
        "uptime_seconds": int(time.time() - _BOOT_TIME),
        "net_sent_mb": round(net.bytes_sent / 1024**2, 1) if net else 0.0,
        "net_recv_mb": round(net.bytes_recv / 1024**2, 1) if net else 0.0,
        "net_sent_mbps": round(sent_mbps, 2),
        "net_recv_mbps": round(recv_mbps, 2),
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }
    state = (now, net.bytes_sent, net.bytes_recv) if net else (now, 0, 0)
    return snapshot, state


def _sample_loop() -> None:
    global _host_snapshot
    previous: NetState | None = None
    while not _sampler_stop.is_set():
        try:
            snapshot, previous = _collect(previous)
            with _host_lock:
                _host_snapshot = snapshot
        except Exception:
            # Un fallo puntual de psutil no debe tumbar el hilo de muestreo.
            log.warning("Muestreo del host fallido", exc_info=True)
        _sampler_stop.wait(_SAMPLE_INTERVAL_S)


def start_sampler() -> None:
    global _sampler_thread
    with _sampler_lock:
        if _sampler_thread and _sampler_thread.is_alive():
            return
        _sampler_stop.clear()
        _sampler_thread = threading.Thread(target=_sample_loop, name="homelabdeck-sampler", daemon=True)
        _sampler_thread.start()


def stop_sampler() -> None:
    _sampler_stop.set()


def host_snapshot() -> dict:
    global _host_snapshot
    with _host_lock:
        snapshot = _host_snapshot
    if snapshot is not None:
        return snapshot
    # Arranque en frío (o sin hilo, p. ej. en tests): una muestra directa.
    snapshot, _ = _collect(None)
    with _host_lock:
        _host_snapshot = _host_snapshot or snapshot
    return snapshot


def add_agent_sample(sample: AgentSample) -> None:
    with _agent_lock:
        _agent_samples.append((datetime.now(timezone.utc), sample))


def agent_snapshot(include_history: bool = False) -> dict:
    with _agent_lock:
        last = _agent_samples[-1] if _agent_samples else None
        recent = list(_agent_samples)[-60:] if include_history else []

    if last is None:
        data: dict = {"online": False, "last": None, "age_seconds": None}
    else:
        received_at, sample = last
        # La edad se mide con la hora de recepción del servidor: una muestra con fecha
        # futura (reloj del agente mal puesto o forjada) no puede mantener al agente "online".
        age = max(0.0, (datetime.now(timezone.utc) - received_at).total_seconds())
        data = {
            "online": age <= settings.agent_online_seconds,
            "age_seconds": round(age, 1),
            "last": sample.model_dump(mode="json"),
        }
    if include_history:
        data["history"] = [
            {
                "cpu_percent": item.cpu_percent,
                "gpu_percent": item.gpu_percent,
                "ram_percent": item.ram_percent,
                "timestamp": received.isoformat(),
            }
            for received, item in recent
        ]
    return data
