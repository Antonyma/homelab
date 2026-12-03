import io
from functools import lru_cache

from fastapi import HTTPException

from backend.links import QR_TARGETS

try:
    import segno
except ImportError:  # pragma: no cover - depends on the Pi venv
    segno = None


@lru_cache(maxsize=16)
def svg_for(key: str) -> str:
    url = QR_TARGETS.get(key)
    if not url:
        raise HTTPException(status_code=404, detail="QR no configurado")
    if segno is None:
        raise HTTPException(status_code=503, detail="Generador QR no disponible")

    output = io.BytesIO()
    segno.make(url, error="q").save(
        output,
        kind="svg",
        scale=6,
        border=4,
        dark="#14161a",
        light="#efe9dc",
    )
    return output.getvalue().decode("utf-8")
