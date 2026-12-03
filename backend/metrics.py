import platform
import threading
import time
from collections import deque
from datetime import datetime, timezone
from threading import Lock

import psutil

from backend.config import settings
from backend.models import AgentSample

_BOOT_TIME = psutil.boot_time()
_agent_samples: deque[AgentSample] = deque(maxlen=settings.agent_max_history)
_agent_lock = Lock()

_host_lock = Lock()
_host_snapshot: dict | None = None
_sampler_lock = Lock()
_sampler_started = False


def _temperature() -> float | None:
    sensors = getattr(psutil, "sensors_temperatures", lambda: {})() or {}
    preferred = ("cpu_thermal", "coretemp", "k10temp", "soc_thermal")
    for name in preferred:
        entries = sensors.get(name)
        if entries:
            return round(entries[0].current, 1)
    for entries in sensors.values():
        if entries:
            return round(entries[0].current, 1)
    return None


def _collect(previous: tuple[float, int, int] | None) -> tuple[dict, tuple[float, int, int]]:
    """Toma una muestra no bloqueante y calcula la tasa de red frente a la anterior."""
    now = time.monotonic()
    cpu = psutil.cpu_percent(interval=None)
    mem = psutil.virtual_memory()
    disk = psutil.disk_usage("/")
    net = psutil.net_io_counters()

    sent_mbps = 0.0
    recv_mbps = 0.0
    if previous is not None:
        elapsed = now - previous[0]
        if elapsed > 0:
            sent_mbps = max(0, net.bytes_sent - previous[1]) * 8 / elapsed / 1e6
            recv_mbps = max(0, net.bytes_recv - previous[2]) * 8 / elapsed / 1e6

    snapshot = {
        "hostname": platform.node(),
        "os": f"{platform.system()} {platform.release()}",
        "arch": platform.machine(),
        "cpu_percent": round(cpu, 1),
        "cpu_cores": [round(value, 1) for value in psutil.cpu_percent(interval=None, percpu=True)],
        "ram_percent": round(mem.percent, 1),
        "ram_used_gb": round(mem.used / 1024**3, 1),
        "ram_total_gb": round(mem.total / 1024**3, 1),
        "disk_percent": round(disk.percent, 1),
        "disk_used_gb": round(disk.used / 1024**3, 1),
        "disk_total_gb": round(disk.total / 1024**3, 1),
        "temp_c": _temperature(),
        "uptime_seconds": int(time.time() - _BOOT_TIME),
        "net_sent_mb": round(net.bytes_sent / 1024**2, 1) if net else 0,
        "net_recv_mb": round(net.bytes_recv / 1024**2, 1) if net else 0,
        "net_sent_mbps": round(sent_mbps, 2),
        "net_recv_mbps": round(recv_mbps, 2),
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }
    return snapshot, (now, net.bytes_sent, net.bytes_recv)


def _sample_loop() -> None:
    global _host_snapshot
    previous = None
    while True:
        try:
            snapshot, previous = _collect(previous)
            with _host_lock:
                _host_snapshot = snapshot
        except Exception:
            # Un fallo puntual de psutil no debe tumbar el hilo de muestreo.
            pass
        time.sleep(1)


def _ensure_sampler() -> None:
    global _sampler_started
    if _sampler_started:
        return
    with _sampler_lock:
        if _sampler_started:
            return
        _sampler_started = True
        threading.Thread(target=_sample_loop, name="homelabdeck-sampler", daemon=True).start()


def host_snapshot() -> dict:
    global _host_snapshot
    _ensure_sampler()
    with _host_lock:
        snapshot = _host_snapshot
    if snapshot is None:
        snapshot, state = _collect(None)
        with _host_lock:
            _host_snapshot = snapshot
        # El hilo tomará la siguiente muestra y calculará la tasa de red.
        _ = state
    return snapshot


def add_agent_sample(sample: AgentSample) -> None:
    with _agent_lock:
        _agent_samples.append(sample)


def agent_snapshot(include_history: bool = False) -> dict:
    with _agent_lock:
        if not _agent_samples:
            data = {"online": False, "last": None, "age_seconds": None}
            if include_history:
                data["history"] = []
            return data
        last = _agent_samples[-1]
        history = [
            {
                "cpu_percent": item.cpu_percent,
                "gpu_percent": item.gpu_percent,
                "ram_percent": item.ram_percent,
                "timestamp": item.timestamp.isoformat(),
            }
            for item in list(_agent_samples)[-60:]
        ]
        # El reloj del agente puede ir unos ms por delante del de la Pi; no mostrar edades negativas.
        age = max(0.0, (datetime.now(timezone.utc) - last.timestamp).total_seconds())

    data = {
        "online": age <= 15,
        "age_seconds": round(age, 1),
        "last": last.model_dump(mode="json"),
    }
    if include_history:
        data["history"] = history
    return data
