import os
from dataclasses import dataclass


@dataclass(frozen=True)
class Settings:
    token: str = os.getenv("DECK_TOKEN", "")
    docker_socket: str = os.getenv("DOCKER_SOCKET", "unix:///var/run/docker.sock")
    agent_max_history: int = int(os.getenv("AGENT_MAX_HISTORY", "120"))
    backup_dir: str = os.getenv("BACKUP_DIR", "/opt/docker/backups")
    backup_fallback_dir: str = os.getenv("BACKUP_FALLBACK_DIR", "/opt/docker_backups_local")
    cors_origins: str = os.getenv("CORS_ORIGINS", "http://localhost:3000,http://localhost:3001,*")


settings = Settings()


def require_token_configured() -> None:
    if not settings.token:
        raise RuntimeError("Falta DECK_TOKEN. Genera uno con: python -c \"import secrets; print(secrets.token_hex(24))\"")
