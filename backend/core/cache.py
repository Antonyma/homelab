"""Caché con caducidad y "single-flight" para las fuentes lentas del panel."""

from __future__ import annotations

import time
from collections.abc import Callable
from threading import Lock, Thread
from typing import Generic, TypeVar

T = TypeVar("T")

# Si el loader falla, el error se recuerda este tiempo: sin esto, cada petición en cola
# relanzaría un comando que ya sabemos que está colgado (p. ej. `docker`, 6 s cada una).
ERROR_TTL_SECONDS = 2.0


class TTLCache(Generic[T]):
    """Guarda el último valor de `loader` durante `ttl` segundos.

    Si varias peticiones llegan con la caché caducada, solo una ejecuta el
    loader; el resto espera y recibe el mismo resultado. `peek()` devuelve el
    último valor sin bloquear ni refrescar (útil para /api/alerts).
    `refresh_async()` recalcula en segundo plano sin bloquear a quien llama.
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
        self._error: Exception | None = None
        self._error_at = 0.0

    def _fresh(self) -> bool:
        return self._has_value and self._clock() - self._at < self.ttl

    def _recent_error(self) -> Exception | None:
        if self._error is not None and self._clock() - self._error_at < ERROR_TTL_SECONDS:
            return self._error
        return None

    def fresh(self) -> bool:
        with self._lock:
            return self._fresh()

    def get(self) -> T:
        with self._lock:
            if self._fresh():
                return self._value  # type: ignore[return-value]

        with self._refresh_lock:
            with self._lock:
                if self._fresh():
                    return self._value  # type: ignore[return-value]
                error = self._recent_error()
            if error is not None:
                raise error

            try:
                value = self._loader()
            except Exception as exc:
                with self._lock:
                    self._error, self._error_at = exc, self._clock()
                raise
            with self._lock:
                self._value = value
                self._at = self._clock()
                self._has_value = True
                self._error = None
            return value

    def refresh_async(self) -> None:
        """Recalcula en un hilo si hace falta y no hay ya un cálculo en curso."""
        if self.fresh() or self._refresh_lock.locked():
            return

        def work() -> None:
            try:
                self.get()
            except Exception:
                pass  # el error queda recordado en la caché; el llamador usa peek()

        Thread(target=work, daemon=True).start()

    def peek(self) -> T | None:
        with self._lock:
            return self._value if self._has_value else None

    def invalidate(self) -> None:
        with self._lock:
            self._at = 0.0
            self._error = None
