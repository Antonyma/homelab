import hmac
import time
from collections import deque

from fastapi import Header, HTTPException, status

from backend.core.config import settings

# Freno global a la fuerza bruta. No se puede limitar por IP: uvicorn escucha en
# 127.0.0.1 detrás de `tailscale serve`, así que todas las peticiones llegan de loopback.
_MAX_FAILURES = 20
_WINDOW_SECONDS = 60
_failures: deque[float] = deque(maxlen=_MAX_FAILURES)


def _check_not_throttled() -> None:
    if len(_failures) == _failures.maxlen and time.monotonic() - _failures[0] < _WINDOW_SECONDS:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Demasiados intentos fallidos. Espera un minuto.",
            headers={"Retry-After": str(_WINDOW_SECONDS)},
        )


def _matches(supplied: str, *expected: str) -> bool:
    given = supplied.encode("utf-8")
    # `any` con generador cortaría antes; se recorren todos para no filtrar por tiempo cuál coincidió.
    results = [bool(token) and hmac.compare_digest(given, token.encode("utf-8")) for token in expected]
    return any(results)


def _verify(supplied: str | None, *expected: str) -> None:
    if _matches(supplied or "", *expected):
        return  # un token válido nunca queda bloqueado por el ruido de un atacante
    _check_not_throttled()
    _failures.append(time.monotonic())
    raise HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Token de Homelab Deck inválido",
    )


async def verify_token(
    x_deck_token: str | None = Header(default=None, alias="X-Deck-Token"),
) -> None:
    """Valida la cabecera X-Deck-Token (token de administración) en tiempo constante."""
    _verify(x_deck_token, settings.token)


async def verify_agent_token(
    x_deck_token: str | None = Header(default=None, alias="X-Deck-Token"),
) -> None:
    """El agente de Windows puede usar su propio token (DECK_AGENT_TOKEN) o el de administración."""
    _verify(x_deck_token, settings.agent_token, settings.token)


def reset_throttle() -> None:
    _failures.clear()
