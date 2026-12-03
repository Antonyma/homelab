"""Regresiones de la auditoría: seguridad, robustez de lecturas y caché."""

from datetime import datetime, timedelta, timezone
from pathlib import Path

import pytest

from backend.core import config, security
from backend.core.cache import TTLCache
from backend.models import AgentSample
from backend.services import docker, metrics, storage

GOOD = "test-token-0123456789abcdef"


def test_short_token_is_rejected_at_startup(monkeypatch):
    monkeypatch.setattr(config.settings, "token", "12345678")
    with pytest.raises(RuntimeError, match="al menos"):
        config.require_token_configured()
    monkeypatch.setattr(config.settings, "token", GOOD)
    monkeypatch.setattr(config.settings, "agent_token", "corto")
    with pytest.raises(RuntimeError, match="DECK_AGENT_TOKEN"):
        config.require_token_configured()


def test_bruteforce_is_throttled_but_valid_token_still_works(client, auth):
    for _ in range(20):
        assert client.get("/api/host", headers={"X-Deck-Token": "mal"}).status_code == 401
    blocked = client.get("/api/host", headers={"X-Deck-Token": "mal"})
    assert blocked.status_code == 429 and blocked.headers["Retry-After"] == "60"
    assert client.get("/api/host", headers=auth).status_code == 200


def test_agent_token_only_opens_the_agent_ingest(client, monkeypatch):
    monkeypatch.setattr(config.settings, "agent_token", "agent-token-0123456789abcdef")
    agent = {"X-Deck-Token": "agent-token-0123456789abcdef"}
    sample = {"hostname": "torre", "cpu_percent": 1, "ram_percent": 2}
    assert client.post("/api/agent", json=sample, headers=agent).status_code == 200
    assert client.post("/api/containers/web/stop", headers=agent).status_code == 401
    assert client.get("/api/host", headers=agent).status_code == 401


def test_security_headers_include_csp(client):
    response = client.get("/api/health")
    csp = response.headers["Content-Security-Policy"]
    assert "frame-ancestors 'none'" in csp and "object-src 'none'" in csp
    assert "Permissions-Policy" in response.headers


def test_unknown_container_detail_is_404(client, auth, monkeypatch):
    def missing(*_a, **_k):
        raise docker.CommandError("docker falló: Error: No such object: ghost")

    monkeypatch.setattr(docker, "run", missing)
    assert client.get("/api/containers/ghost/detail", headers=auth).status_code == 404


def test_invalid_inspect_output_is_502_not_500(client, auth, monkeypatch):
    monkeypatch.setattr(docker, "run", lambda *_a, **_k: "[]")
    assert client.get("/api/containers/web/detail", headers=auth).status_code == 502


def test_scan_survives_a_broken_symlink(tmp_path: Path):
    (tmp_path / "docker_opt_20260101_000000.tar.gz").write_bytes(b"x")
    (tmp_path / "roto").symlink_to(tmp_path / "no-existe")
    entries = storage._scan(tmp_path, "HDD")
    assert entries is not None and [e.path.name for e in entries] == ["docker_opt_20260101_000000.tar.gz"]


def test_agent_future_timestamp_cannot_fake_online(monkeypatch):
    monkeypatch.setattr(metrics, "_agent_samples", type(metrics._agent_samples)(maxlen=5))
    future = datetime.now(timezone.utc) + timedelta(days=1)
    metrics.add_agent_sample(AgentSample(cpu_percent=1, ram_percent=1, timestamp=future))
    # La hora de recepción es la del servidor: la muestra recién llegada está online…
    assert metrics.agent_snapshot()["online"] is True
    # …y envejece según el reloj del servidor, no según el timestamp declarado.
    received, sample = metrics._agent_samples[-1]
    metrics._agent_samples[-1] = (received - timedelta(seconds=600), sample)
    assert metrics.agent_snapshot()["online"] is False


def test_cache_remembers_failures_briefly():
    calls = []

    def boom():
        calls.append(1)
        raise RuntimeError("docker colgado")

    cache = TTLCache(10, boom)
    for _ in range(3):
        with pytest.raises(RuntimeError):
            cache.get()
    assert len(calls) == 1  # las peticiones siguientes no relanzan el comando


def test_cache_refresh_async_does_not_block():
    import threading

    gate = threading.Event()
    cache = TTLCache(10, lambda: (gate.wait(2), "ok")[1])
    cache.refresh_async()
    assert cache.peek() is None and not cache.fresh()
    gate.set()
    for _ in range(100):
        if cache.peek() == "ok":
            break
        threading.Event().wait(0.02)
    assert cache.peek() == "ok" and cache.fresh()
