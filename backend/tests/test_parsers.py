import os
import time

from backend.core.config import settings
from backend.services import docker, storage, tailscale


def test_parse_docker_ps_and_stats():
    items = docker.parse_ps("abc123def4567|web|nginx:1|Up 2 hours|running\n|bad\nx|db|pg|Exited (1)|exited")
    assert [item["name"] for item in items] == ["web", "db"]
    assert items[0]["running"] is True and items[1]["running"] is False
    assert docker.parse_stats("web|1.5%|20.25%\nbroken|--|--") == {"web": (1.5, 20.2)}


def test_parse_tailscale():
    serve = {
        "AllowFunnel": {"pi.ts.net:443": True},
        "Web": {
            "pi.ts.net:8443": {"Handlers": {"/": {"Proxy": "http://127.0.0.1:5000"}}},
            "pi.ts.net:443": {"Handlers": {"/": {"Proxy": "http://127.0.0.1:8000"}}},
        },
    }
    hosts = tailscale.parse_hosts(serve)
    assert [host["port"] for host in hosts] == ["443", "8443"]
    assert hosts[0]["funnel"] is True
    peers = tailscale.parse_peers({"Peer": {"a": {"HostName": "torre", "Online": True}, "b": {"HostName": "funnel-ingress-node"}}})
    assert peers == [{"name": "torre", "online": True, "os": ""}]


def test_backups_prefer_most_recent_across_roots(tmp_path, monkeypatch):
    primary, fallback = tmp_path / "hdd", tmp_path / "sd"
    primary.mkdir()
    fallback.mkdir()
    old = primary / "docker_opt_20261201_010000.tar.gz"
    new = fallback / "docker_opt_20261202_010000.tar.gz"
    old.write_bytes(b"x" * 1024 * 1024)
    new.write_bytes(b"x" * 2 * 1024 * 1024)
    os.utime(old, (time.time() - 86400, time.time() - 86400))
    (primary / ".hidden").write_text("")

    monkeypatch.setattr(settings, "backup_dir", primary)
    monkeypatch.setattr(settings, "backup_fallback_dir", fallback)
    data = storage.backups()

    assert data["available"] is True
    assert data["count"] == 2
    assert data["latest"]["name"] == new.name
    assert data["using_fallback"] is True
    assert data["size_mb"] == 3
    assert data["latest"]["created"].startswith("2026-12-02T01:00:00")


def test_backups_unavailable(tmp_path, monkeypatch):
    monkeypatch.setattr(settings, "backup_dir", tmp_path / "missing")
    monkeypatch.setattr(settings, "backup_fallback_dir", tmp_path / "missing2")
    data = storage.backups()
    assert data["available"] is False and data["latest"] is None
