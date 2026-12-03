"""Catálogo único de accesos, QR y metadatos de contenedores (data/catalog.json)."""

from __future__ import annotations

import json
from functools import lru_cache

from pydantic import BaseModel, Field

from backend.core.config import settings


class LinkEntry(BaseModel):
    key: str = Field(pattern=r"^[a-z0-9][a-z0-9_-]*$")
    label: str
    icon: str = "◇"
    url: str
    check: str | None = None
    hidden: bool = False
    qr: bool = False


class ContainerEntry(BaseModel):
    label: str
    icon: str | None = None
    link: str | None = None
    hidden: bool = False


class Catalog(BaseModel):
    links: list[LinkEntry] = Field(default_factory=list)
    containers: dict[str, ContainerEntry] = Field(default_factory=dict)

    @property
    def qr_targets(self) -> dict[str, LinkEntry]:
        return {link.key: link for link in self.links if link.qr}

    def link(self, key: str | None) -> LinkEntry | None:
        return next((item for item in self.links if item.key == key), None) if key else None


@lru_cache(maxsize=1)
def load() -> Catalog:
    with settings.catalog_path.open(encoding="utf-8") as handle:
        return Catalog.model_validate(json.load(handle))


def public_view() -> dict:
    """Lo que necesita el frontend: sin las URLs internas de sondeo (`check`)."""
    catalog = load()
    containers = {}
    for name, entry in catalog.containers.items():
        link = catalog.link(entry.link)
        containers[name] = {
            "label": entry.label,
            "icon": entry.icon,
            "url": link.url if link else None,
            "hidden": entry.hidden,
        }
    return {
        "containers": containers,
        "qr": [{"key": item.key, "label": item.label, "url": item.url} for item in catalog.links if item.qr],
    }
