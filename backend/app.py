import mimetypes
import threading
from pathlib import Path

from dotenv import load_dotenv
load_dotenv()

from fastapi import Depends, FastAPI, HTTPException, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.staticfiles import StaticFiles

from backend import alerts, dockerctl, links, metrics, qrcodes, storage, tailctl
from backend.config import require_token_configured
from backend.models import AgentSample
from backend.security import verify_token

require_token_configured()

mimetypes.add_type("font/woff2", ".woff2")

app = FastAPI(title="Homelab Deck", docs_url=None, redoc_url=None)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["GET", "POST"],
    allow_headers=["X-Deck-Token", "Content-Type"],
)
app.add_middleware(GZipMiddleware, minimum_size=500)


@app.middleware("http")
async def cache_control(request: Request, call_next):
    response = await call_next(request)
    path = request.url.path
    if path.startswith("/api/"):
        response.headers["Cache-Control"] = "no-store"
    elif path.endswith(".woff2"):
        response.headers["Cache-Control"] = "public, max-age=31536000, immutable"
    elif path.endswith((".svg", ".png", ".ico")):
        response.headers["Cache-Control"] = "public, max-age=86400"
    elif path.endswith((".css", ".js")):
        response.headers["Cache-Control"] = "public, max-age=3600"
    else:
        response.headers["Cache-Control"] = "no-cache"
    return response


@app.get("/api/health")
async def health() -> dict:
    return {"status": "ok", "service": "Homelab Deck"}


@app.get("/api/host", dependencies=[Depends(verify_token)])
def host() -> dict:
    return metrics.host_snapshot()


@app.get("/api/containers", dependencies=[Depends(verify_token)])
def containers() -> dict:
    return dockerctl.list_containers()


@app.post("/api/containers/{name}/{action}", dependencies=[Depends(verify_token)])
def container_action(name: str, action: str) -> dict:
    try:
        return dockerctl.apply_action(name, action)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.get("/api/containers/{name}/detail", dependencies=[Depends(verify_token)])
def container_detail(name: str) -> dict:
    try:
        return dockerctl.detail(name)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.get("/api/containers/{name}/logs", dependencies=[Depends(verify_token)])
def container_logs(name: str, lines: int = 120) -> dict:
    try:
        return {"name": name, "lines": lines, "text": dockerctl.logs(name, lines)}
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.get("/api/links", dependencies=[Depends(verify_token)])
def link_status() -> dict:
    return links.snapshot()


@app.get("/api/tailscale", dependencies=[Depends(verify_token)])
def tailscale_status() -> dict:
    return tailctl.snapshot()


@app.get("/api/storage", dependencies=[Depends(verify_token)])
def storage_status() -> dict:
    """Get storage information."""
    return storage.snapshot()


@app.get("/api/alerts", dependencies=[Depends(verify_token)])
def alert_status() -> dict:
    return alerts.snapshot()


@app.get("/api/qr/{key}")
def qr_image(key: str) -> Response:
    return Response(content=qrcodes.svg_for(key), media_type="image/svg+xml")


@app.post("/api/agent", dependencies=[Depends(verify_token)])
def receive_agent(sample: AgentSample) -> dict:
    metrics.add_agent_sample(sample)
    return {"ok": True, "hostname": sample.hostname}


@app.get("/api/agent", dependencies=[Depends(verify_token)])
def agent_status(history: bool = False) -> dict:
    return metrics.agent_snapshot(include_history=history)


def _warm_cache(func) -> None:
    try:
        func()
    except Exception:
        # El panel sigue funcionando aunque una fuente tarde o no exista.
        pass


# Rellena las cachés lentas al arrancar para que /api/alerts sea inmediato.
for _warm in (dockerctl.list_containers, links.snapshot, tailctl.snapshot, storage.snapshot):
    threading.Thread(target=_warm_cache, args=(_warm,), daemon=True).start()


WEB_DIR = Path(__file__).resolve().parent.parent / "frontend" / "out"
# En desarrollo `frontend/out` aún no existe: montar solo cuando el export esté
# construido. `check_dir=False` evita el fallo de arranque y, sin mount, las
# rutas que no son API responden 404 en lugar de un 500 de StaticFiles.
if WEB_DIR.is_dir():
    app.mount("/", StaticFiles(directory=str(WEB_DIR), html=True, check_dir=False), name="web")
