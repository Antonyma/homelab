"""Configuración del backend leída del entorno (y de backend/.env si existe)."""

from __future__ import annotations

import os
from dataclasses import dataclass, field
from pathlib import Path

from dotenv import load_dotenv

BACKEND_DIR = Path(__file__).resolve().parent.parent
REPO_DIR = BACKEND_DIR.parent

# Ruta explícita: no depende del directorio desde el que se lance uvicorn.
# Las variables ya definidas en el entorno (systemd, Docker) tienen prioridad.
load_dotenv(BACKEND_DIR / ".env", override=False)

# Un token de 8 caracteres se adivina por fuerza bruta; 24 hex = 96 bits.
MIN_TOKEN_LENGTH = 24


def _int(name: str, default: int, minimum: int = 1) -> int:
    raw = os.getenv(name, "").strip()
    try:
        return max(minimum, int(raw)) if raw else default
    except ValueError:
        return default


def _path(name: str, default: Path) -> Path:
    raw = os.getenv(name, "").strip()
    return Path(raw).expanduser() if raw else default


def _origins(raw: str) -> tuple[str, ...]:
    # "*" se descarta a propósito: con un token en cabecera no hay motivo para
    # abrir la API a cualquier origen.
    return tuple(item.strip().rstrip("/") for item in raw.split(",") if item.strip() and item.strip() != "*")


@dataclass
class Settings:
    token: str = field(default_factory=lambda: os.getenv("DECK_TOKEN", "").strip())
    # Token con privilegio mínimo: solo vale para POST /api/agent (agente de Windows).
    agent_token: str = field(default_factory=lambda: os.getenv("DECK_AGENT_TOKEN", "").strip())
    cors_origins: tuple[str, ...] = field(default_factory=lambda: _origins(os.getenv("CORS_ORIGINS", "")))
    agent_max_history: int = field(default_factory=lambda: _int("AGENT_MAX_HISTORY", 120))
    agent_online_seconds: int = field(default_factory=lambda: _int("AGENT_ONLINE_SECONDS", 15))
    backup_dir: Path = field(default_factory=lambda: _path("BACKUP_DIR", Path("/opt/docker/backups")))
    backup_fallback_dir: Path = field(
        default_factory=lambda: _path("BACKUP_FALLBACK_DIR", Path("/opt/docker_backups_local"))
    )
    smart_status_path: Path = field(
        default_factory=lambda: _path("SMART_STATUS_PATH", BACKEND_DIR / "smart_status.json")
    )
    catalog_path: Path = field(default_factory=lambda: _path("CATALOG_PATH", BACKEND_DIR / "data" / "catalog.json"))
    web_dir: Path = field(default_factory=lambda: _path("WEB_DIR", REPO_DIR / "frontend" / "out"))


settings = Settings()


def require_token_configured() -> None:
    hint = 'Genera uno con: python -c "import secrets; print(secrets.token_hex(24))" y guárdalo en backend/.env'
    if not settings.token:
        raise RuntimeError(f"Falta DECK_TOKEN. {hint}")
    for name, value in (("DECK_TOKEN", settings.token), ("DECK_AGENT_TOKEN", settings.agent_token)):
        if value and len(value) < MIN_TOKEN_LENGTH:
            raise RuntimeError(f"{name} debe tener al menos {MIN_TOKEN_LENGTH} caracteres. {hint}")
