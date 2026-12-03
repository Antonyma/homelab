"""Agente de telemetría de Windows para Homelab Deck.

Envía una muestra cada AGENT_INTERVAL segundos a POST {DECK_URL}/api/agent con la
cabecera X-Deck-Token. Lo lanza run-agent.ps1, que descifra el token y define:

  DECK_URL        URL base del panel, p. ej. https://mi-pi.mi-tailnet.ts.net
  DECK_TOKEN      DECK_AGENT_TOKEN de backend/.env (token de mínimo privilegio: solo
                  puede enviar muestras). También vale DECK_TOKEN, pero no se recomienda.
  AGENT_INTERVAL  segundos entre muestras (1-60, por defecto 3)
  AGENT_DISK      unidad cuyo uso se informa (por defecto la del sistema)

Uso directo:  python agent.py           bucle continuo
              python agent.py --once    envía una muestra, la imprime y sale (0 = OK)
"""

from __future__ import annotations

import json
import logging
import os
import shutil
import socket
import subprocess
import sys
import time
import urllib.error
import urllib.request
from dataclasses import dataclass

import psutil

LOG = logging.getLogger("homelabdeck-agent")
USER_AGENT = "homelabdeck-agent/2.0"
HTTP_TIMEOUT_S = 5
MAX_BACKOFF_S = 60
AUTH_RETRY_S = 60
CREATE_NO_WINDOW = getattr(subprocess, "CREATE_NO_WINDOW", 0)
# Adaptadores que duplican o no representan tráfico real de la torre.
IGNORED_NICS = ("loopback", "tailscale", "vethernet", "wsl", "isatap", "teredo")


@dataclass(frozen=True)
class Config:
    url: str
    token: str
    interval: float
    disk: str

    @classmethod
    def from_env(cls) -> "Config":
        url = os.getenv("DECK_URL", "").strip().rstrip("/")
        if url.endswith("/api"):
            url = url[: -len("/api")]
        token = os.getenv("DECK_TOKEN", "").strip()
        if not url or not token:
            raise SystemExit("Faltan DECK_URL o DECK_TOKEN. Ejecuta install-agent.ps1.")
        try:
            interval = float(os.getenv("AGENT_INTERVAL", "3"))
        except ValueError:
            interval = 3.0
        disk = os.getenv("AGENT_DISK") or os.getenv("SystemDrive", "C:") + "\\"
        return cls(url=url, token=token, interval=min(max(interval, 1.0), 60.0), disk=disk)


def _number(raw: object, low: float, high: float) -> float | None:
    """Convierte a float dentro de [low, high]; None si no es un número válido."""
    try:
        value = float(raw)  # type: ignore[arg-type]
    except (TypeError, ValueError):
        return None
    if value != value:  # NaN
        return None
    return round(min(max(value, low), high), 1)


def _run_quiet(args: list[str], timeout: float) -> str | None:
    try:
        result = subprocess.run(
            args,
            capture_output=True,
            text=True,
            timeout=timeout,
            check=True,
            creationflags=CREATE_NO_WINDOW,
        )
    except (OSError, subprocess.SubprocessError):
        return None
    return result.stdout


class GpuReader:
    """Uso y temperatura de una GPU NVIDIA mediante nvidia-smi (si está instalado)."""

    def __init__(self) -> None:
        default = os.path.join(
            os.getenv("ProgramFiles", r"C:\Program Files"),
            "NVIDIA Corporation",
            "NVSMI",
            "nvidia-smi.exe",
        )
        self._exe = shutil.which("nvidia-smi") or (default if os.path.exists(default) else None)

    @property
    def available(self) -> bool:
        return self._exe is not None

    def read(self) -> tuple[float | None, float | None]:
        if not self._exe:
            return None, None
        out = _run_quiet(
            [self._exe, "--query-gpu=utilization.gpu,temperature.gpu", "--format=csv,noheader,nounits"],
            timeout=3,
        )
        lines = (out or "").strip().splitlines()
        if not lines:
            return None, None
        parts = [part.strip() for part in lines[0].split(",")]
        usage = _number(parts[0], 0, 100) if parts else None
        temp = _number(parts[1], -50, 150) if len(parts) > 1 else None
        return usage, temp


class CpuTempReader:
    """Temperatura de CPU publicada por LibreHardwareMonitor en WMI.

    Windows no expone la temperatura real de la CPU por sí mismo: sin
    LibreHardwareMonitor abierto el valor queda en None y el panel muestra "—".
    La consulta lanza PowerShell, así que se cachea y, si falla, se espacia.
    """

    QUERY = (
        "Get-CimInstance -Namespace root/LibreHardwareMonitor -ClassName Sensor -ErrorAction Stop | "
        "Where-Object { $_.SensorType -eq 'Temperature' -and $_.Identifier -match '/(intelcpu|amdcpu)/' } | "
        "Select-Object Name, Value | ConvertTo-Json -Compress"
    )
    PREFERRED = ("package", "tctl", "tdie", "core max", "core average")

    def __init__(self, ttl_s: float = 15.0, retry_s: float = 300.0) -> None:
        self._ttl = ttl_s
        self._retry = retry_s
        self._next_at = 0.0
        self._value: float | None = None

    def read(self) -> float | None:
        now = time.monotonic()
        if now >= self._next_at:
            self._value = self._query()
            self._next_at = now + (self._ttl if self._value is not None else self._retry)
        return self._value

    def _query(self) -> float | None:
        if os.name != "nt":
            return None
        out = _run_quiet(["powershell.exe", "-NoProfile", "-NonInteractive", "-Command", self.QUERY], timeout=8)
        if not out or not out.strip():
            return None
        try:
            data = json.loads(out)
        except json.JSONDecodeError:
            return None
        sensors = data if isinstance(data, list) else [data]
        readings = [
            (str(item.get("Name", "")).lower(), _number(item.get("Value"), -50, 150))
            for item in sensors
            if isinstance(item, dict)
        ]
        readings = [(name, value) for name, value in readings if value is not None and value > 0]
        for key in self.PREFERRED:
            for name, value in readings:
                if key in name:
                    return value
        return max((value for _, value in readings), default=None)


class NetworkRate:
    """Totales (MB) y velocidad (Mbps) de los adaptadores físicos."""

    def __init__(self) -> None:
        self._previous: tuple[float, int, int] | None = None

    @staticmethod
    def _totals() -> tuple[int, int]:
        sent = recv = 0
        for name, counters in psutil.net_io_counters(pernic=True).items():
            if any(token in name.lower() for token in IGNORED_NICS):
                continue
            sent += counters.bytes_sent
            recv += counters.bytes_recv
        return sent, recv

    def read(self) -> dict[str, float]:
        now = time.monotonic()
        sent, recv = self._totals()
        sent_mbps = recv_mbps = 0.0
        if self._previous is not None:
            then, prev_sent, prev_recv = self._previous
            elapsed = now - then
            if elapsed > 0:
                sent_mbps = max(0, sent - prev_sent) * 8 / elapsed / 1e6
                recv_mbps = max(0, recv - prev_recv) * 8 / elapsed / 1e6
        self._previous = (now, sent, recv)
        return {
            "net_sent_mb": round(sent / 1024**2, 1),
            "net_recv_mb": round(recv / 1024**2, 1),
            "net_sent_mbps": round(sent_mbps, 2),
            "net_recv_mbps": round(recv_mbps, 2),
        }


class Sampler:
    def __init__(self, config: Config) -> None:
        self._config = config
        self._hostname = socket.gethostname()[:64]
        self._gpu = GpuReader()
        self._cpu_temp = CpuTempReader()
        self._net = NetworkRate()
        psutil.cpu_percent(interval=None)  # primera lectura de referencia
        self._net.read()

    def describe(self) -> str:
        gpu = "NVIDIA" if self._gpu.available else "sin nvidia-smi"
        return f"host={self._hostname} · disco={self._config.disk} · GPU {gpu}"

    def sample(self) -> dict[str, object]:
        memory = psutil.virtual_memory()
        try:
            disk_percent = psutil.disk_usage(self._config.disk).percent
        except OSError:
            disk_percent = 0.0
        gpu_percent, gpu_temp = self._gpu.read()
        return {
            "hostname": self._hostname,
            "cpu_percent": _number(psutil.cpu_percent(interval=None), 0, 100) or 0.0,
            "gpu_percent": gpu_percent,
            "gpu_temp_c": gpu_temp,
            "cpu_temp_c": self._cpu_temp.read(),
            "ram_percent": _number(memory.percent, 0, 100) or 0.0,
            "ram_used_gb": round((memory.total - memory.available) / 1024**3, 2),
            "ram_total_gb": round(memory.total / 1024**3, 2),
            "disk_percent": _number(disk_percent, 0, 100) or 0.0,
            **self._net.read(),
        }


class AuthError(Exception):
    """La Raspberry rechazó el token (401/403)."""


def post_sample(config: Config, sample: dict[str, object]) -> None:
    request = urllib.request.Request(
        f"{config.url}/api/agent",
        data=json.dumps(sample).encode("utf-8"),
        method="POST",
        headers={
            "Content-Type": "application/json",
            "X-Deck-Token": config.token,
            "User-Agent": USER_AGENT,
        },
    )
    try:
        with urllib.request.urlopen(request, timeout=HTTP_TIMEOUT_S) as response:
            response.read()
    except urllib.error.HTTPError as error:
        if error.code in (401, 403):
            raise AuthError(f"HTTP {error.code}: token rechazado") from error
        detail = error.read().decode("utf-8", "replace")[:300]
        raise RuntimeError(f"HTTP {error.code}: {detail}") from error


def run_once(config: Config) -> int:
    sampler = Sampler(config)
    time.sleep(1)  # que CPU y red tengan un intervalo real
    sample = sampler.sample()
    print(json.dumps(sample, indent=2, ensure_ascii=False))
    try:
        post_sample(config, sample)
    except AuthError as error:
        print(f"ERROR {error}. Revisa que el token coincide con DECK_TOKEN de la Raspberry.")
        return 2
    except (urllib.error.URLError, TimeoutError, OSError, RuntimeError) as error:
        print(f"ERROR no se pudo enviar a {config.url}: {error}")
        return 1
    print(f"OK · muestra aceptada por {config.url}")
    return 0


def run_forever(config: Config) -> None:
    sampler = Sampler(config)
    LOG.info("Agente iniciado · %s · destino %s cada %.0f s", sampler.describe(), config.url, config.interval)
    failures = 0
    while True:
        started = time.monotonic()
        delay = config.interval
        try:
            post_sample(config, sampler.sample())
            if failures:
                LOG.info("Conexión recuperada tras %d intentos fallidos", failures)
            failures = 0
        except AuthError as error:
            failures += 1
            delay = AUTH_RETRY_S
            if failures == 1 or failures % 10 == 0:
                LOG.error("%s. Ejecuta install-agent.ps1 -ResetToken. Reintento en %d s", error, AUTH_RETRY_S)
        except (urllib.error.URLError, TimeoutError, OSError, RuntimeError) as error:
            failures += 1
            delay = min(config.interval * 2 ** min(failures, 6), MAX_BACKOFF_S)
            if failures == 1 or failures % 20 == 0:
                LOG.warning("Envío fallido (%d): %s. Reintento en %.0f s", failures, error, delay)
        time.sleep(max(0.0, delay - (time.monotonic() - started)))


def main(argv: list[str]) -> int:
    logging.basicConfig(
        level=logging.INFO,
        format="%(asctime)s %(levelname)s %(message)s",
        datefmt="%Y-%m-%d %H:%M:%S",
        stream=sys.stdout,
    )
    config = Config.from_env()
    if "--once" in argv:
        return run_once(config)
    try:
        run_forever(config)
    except KeyboardInterrupt:
        LOG.info("Agente detenido")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
