import threading
import time

from backend.core.cache import TTLCache


def test_caches_until_ttl_expires():
    now = [0.0]
    calls = []
    cache = TTLCache(10, lambda: calls.append(1) or len(calls), clock=lambda: now[0])

    assert cache.peek() is None
    assert cache.get() == 1
    assert cache.get() == 1
    now[0] = 11
    assert cache.get() == 2
    cache.invalidate()
    assert cache.peek() == 2  # peek conserva el último valor aunque esté caducado
    assert cache.get() == 3


def test_single_flight_runs_loader_once():
    calls = []

    def slow():
        calls.append(1)
        time.sleep(0.05)
        return "ok"

    cache = TTLCache(10, slow)
    threads = [threading.Thread(target=cache.get) for _ in range(8)]
    for thread in threads:
        thread.start()
    for thread in threads:
        thread.join()
    assert len(calls) == 1
