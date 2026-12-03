"""Punto de entrada: `uvicorn backend.app:app`."""

from __future__ import annotations

import logging
import mimetypes
import threading
from collections.abc import AsyncIterator, Callable
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.staticfiles import StaticFiles

from backend.api import agent_ingest, private, public
from backend.core.config import require_token_configured, settings
from backend.services import docker, links, metrics, storage, tailscale

mimetypes.add_type("font/woff2", ".woff2")

log = logging.getLogger("homelabdeck")

# 'unsafe-inline' en script-src es necesario mientras el export de Next.js emita sus
# dos <script> de arranque en línea; el resto de orígenes queda cerrado a 'self'.
_CSP = "; ".join(
    (
        "default-src 'self'",
        "script-src 'self' 'unsafe-inline'",
        "style-src 'self' 'unsafe-inline'",
        "img-src 'self' data:",
        "font-src 'self'",
        "connect-src 'self'",
        "object-src 'none'",
        "base-uri 'none'",
        "form-action 'self'",
        "frame-ancestors 'none'",
    )
)

_SECURITY_HEADERS = {
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "no-referrer",
    "Content-Security-Policy": _CSP,
    "Permissions-Policy": "camera=(), microphone=(), geolocation=(), usb=()",
    "Cross-Origin-Opener-Policy": "same-origin",
}


def _warm(func: Callable[[], object]) -> None:
    try:
        func()
    except Exception:
        # El panel funciona aunque una fuente tarde o no exista, pero queda rastro.
        log.warning("Precarga fallida: %s", getattr(func, "__qualname__", func), exc_info=True)


@asynccontextmanager
async def lifespan(_: FastAPI) -> AsyncIterator[None]:
    require_token_configured()
    metrics.start_sampler()
    # Rellena las cachés lentas en segundo plano para que /api/alerts sea inmediato.
    for loader in (docker.list_containers, links.snapshot, tailscale.snapshot, storage.snapshot):
        threading.Thread(target=_warm, args=(loader,), daemon=True).start()
    yield
    metrics.stop_sampler()


def _cache_policy(path: str) -> str:
    if path.startswith("/api/"):
        return "no-store"
    if path.startswith("/_next/static/") or path.endswith(".woff2"):
        return "public, max-age=31536000, immutable"  # nombres con hash
    if path.endswith((".svg", ".png", ".ico")):
        return "public, max-age=86400"
    return "no-cache"


def create_app() -> FastAPI:
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s %(message)s")
    app = FastAPI(title="Homelab Deck", docs_url=None, redoc_url=None, openapi_url=None, lifespan=lifespan)

    if settings.cors_origins:
        app.add_middleware(
            CORSMiddleware,
            allow_origins=list(settings.cors_origins),
            allow_credentials=False,
            allow_methods=["GET", "POST"],
            allow_headers=["X-Deck-Token", "Content-Type"],
        )
    app.add_middleware(GZipMiddleware, minimum_size=500)

    @app.middleware("http")
    async def headers(request: Request, call_next):
        response = await call_next(request)
        response.headers.setdefault("Cache-Control", _cache_policy(request.url.path))
        for name, value in _SECURITY_HEADERS.items():
            response.headers.setdefault(name, value)
        return response

    app.include_router(public)
    app.include_router(private)
    app.include_router(agent_ingest)

    # En desarrollo `frontend/out` no existe: solo se monta con el export construido.
    if settings.web_dir.is_dir():
        app.mount("/", StaticFiles(directory=str(settings.web_dir), html=True), name="web")
    return app


app = create_app()
