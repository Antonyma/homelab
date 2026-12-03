"""Códigos QR en SVG para los accesos marcados con `qr: true` en el catálogo."""

from __future__ import annotations

import io
from functools import lru_cache

from backend.services import catalog

try:
    import segno
except ImportError:  # pragma: no cover - depende del venv de la Pi
    segno = None


class QrUnavailable(RuntimeError):
    pass


@lru_cache(maxsize=16)
def svg_for(key: str) -> str | None:
    """SVG del QR o None si la clave no está permitida."""
    target = catalog.load().qr_targets.get(key)
    if target is None:
        return None
    if segno is None:
        raise QrUnavailable("Generador QR no disponible (instala segno)")

    output = io.BytesIO()
    segno.make(target.url, error="q").save(
        output, kind="svg", scale=6, border=4, dark="#14161a", light="#efe9dc"
    )
    return output.getvalue().decode("utf-8")
