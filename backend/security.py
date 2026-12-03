from fastapi import Header, HTTPException, status

from backend.config import settings


async def verify_token(
    x_deck_token: str | None = Header(default=None, alias="X-Deck-Token"),
) -> None:
    if not settings.token or x_deck_token != settings.token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token de Homelab Deck inválido",
        )
