"""Rutas /api del panel."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status

from backend.core.security import verify_agent_token, verify_token
from backend.core.shell import CommandError
from backend.models import AgentSample
from backend.services import alerts, catalog, docker, links, metrics, qr, storage, tailscale
from backend.services.docker import ContainerAction

public = APIRouter(prefix="/api")
private = APIRouter(prefix="/api", dependencies=[Depends(verify_token)])
# El agente de Windows solo necesita enviar muestras: ruta aparte con su token de mínimo privilegio.
agent_ingest = APIRouter(prefix="/api", dependencies=[Depends(verify_agent_token)])


def _docker_call(func, *args):
    try:
        return func(*args)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    except LookupError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    except CommandError as exc:
        # El fallo es del motor Docker, no de la petición.
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=str(exc)) from exc


@public.get("/health")
def health() -> dict:
    return {"status": "ok", "service": "Homelab Deck"}


@public.get("/qr/{key}")
def qr_image(key: str) -> Response:
    try:
        svg = qr.svg_for(key)
    except qr.QrUnavailable as exc:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc)) from exc
    if svg is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="QR no configurado")
    return Response(content=svg, media_type="image/svg+xml", headers={"Cache-Control": "public, max-age=86400"})


@private.get("/catalog")
def catalog_view() -> dict:
    return catalog.public_view()


@private.get("/host")
def host() -> dict:
    return metrics.host_snapshot()


@private.get("/containers")
def containers() -> dict:
    return docker.list_containers()


@private.post("/containers/{name}/{action}")
def container_action(name: str, action: ContainerAction) -> dict:
    return _docker_call(docker.apply_action, name, action)


@private.get("/containers/{name}/detail")
def container_detail(name: str) -> dict:
    return _docker_call(docker.detail, name)


@private.get("/containers/{name}/logs")
def container_logs(name: str, lines: int = Query(default=120, ge=20, le=400)) -> dict:
    text = _docker_call(docker.logs, name, lines)
    return {"name": name, "lines": lines, "text": text}


@private.get("/links")
def link_status() -> dict:
    return links.snapshot()


@private.get("/tailscale")
def tailscale_status() -> dict:
    return tailscale.snapshot()


@private.get("/storage")
def storage_status() -> dict:
    return storage.snapshot()


@private.get("/alerts")
def alert_status() -> dict:
    return alerts.snapshot()


@agent_ingest.post("/agent")
def receive_agent(sample: AgentSample) -> dict:
    metrics.add_agent_sample(sample)
    return {"ok": True, "hostname": sample.hostname}


@private.get("/agent")
def agent_status(history: bool = False) -> dict:
    return metrics.agent_snapshot(include_history=history)
