import hmac

from fastapi import Header, HTTPException, status

from backend.core.config import settings


async def verify_token(
    x_deck_token: str | None = Header(default=None, alias="X-Deck-Token"),
) -> None:
    """Valida la cabecera X-Deck-Token en tiempo constante."""
    expected = settings.token
    supplied = x_deck_token or ""
    if not expected or not hmac.compare_digest(supplied.encode("utf-8"), expected.encode("utf-8")):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token de Homelab Deck inválido",
        )
