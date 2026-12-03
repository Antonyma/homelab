"""Caché con caducidad y "single-flight" para las fuentes lentas del panel."""

from __future__ import annotations

import time
from collections.abc import Callable
from threading import Lock
from typing import Generic, TypeVar

T = TypeVar("T")


class TTLCache(Generic[T]):
    """Guarda el último valor de `loader` durante `ttl` segundos.

    Si varias peticiones llegan con la caché caducada, solo una ejecuta el
    loader; el resto espera y recibe el mismo resultado. `peek()` devuelve el
    último valor sin bloquear ni refrescar (útil para /api/alerts).
    """

    def __init__(self, ttl: float, loader: Callable[[], T], clock: Callable[[], float] = time.monotonic):
        self.ttl = ttl
        self._loader = loader
        self._clock = clock
        self._lock = Lock()
        self._refresh_lock = Lock()
        self._value: T | None = None
        self._at = 0.0
        self._has_value = False

    def _fresh(self) -> bool:
        return self._has_value and self._clock() - self._at < self.ttl

    def get(self) -> T:
        with self._lock:
            if self._fresh():
                return self._value  # type: ignore[return-value]

        with self._refresh_lock:
            with self._lock:
                if self._fresh():
                    return self._value  # type: ignore[return-value]

            value = self._loader()
            with self._lock:
                self._value = value
                self._at = self._clock()
                self._has_value = True
            return value

    def peek(self) -> T | None:
        with self._lock:
            return self._value if self._has_value else None

    def invalidate(self) -> None:
        with self._lock:
            self._at = 0.0
