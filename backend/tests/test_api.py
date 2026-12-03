from backend.services import docker


def test_health_is_public(client):
    assert client.get("/api/health").json()["status"] == "ok"


def test_private_routes_require_token(client, auth):
    assert client.get("/api/agent").status_code == 401
    assert client.get("/api/agent", headers={"X-Deck-Token": "wrong"}).status_code == 401
    response = client.get("/api/agent", headers=auth)
    assert response.status_code == 200
    assert response.json()["online"] in (True, False)


def test_security_headers_and_no_cors(client, auth):
    response = client.get("/api/health", headers={"Origin": "https://evil.example"})
    assert response.headers["X-Content-Type-Options"] == "nosniff"
    assert response.headers["Cache-Control"] == "no-store"
    assert "access-control-allow-origin" not in response.headers


def test_agent_roundtrip(client, auth):
    sample = {"hostname": "torre", "cpu_percent": 12.5, "ram_percent": 40}
    assert client.post("/api/agent", json=sample, headers=auth).json() == {"ok": True, "hostname": "torre"}
    data = client.get("/api/agent?history=true", headers=auth).json()
    assert data["online"] is True
    assert data["last"]["cpu_percent"] == 12.5
    assert data["history"][-1]["ram_percent"] == 40


def test_agent_rejects_invalid_sample(client, auth):
    assert client.post("/api/agent", json={"cpu_percent": 120, "ram_percent": 1}, headers=auth).status_code == 422


def test_container_action_validates_action_and_name(client, auth):
    assert client.post("/api/containers/web/delete", headers=auth).status_code == 422
    assert client.post("/api/containers/-bad/stop", headers=auth).status_code == 400


def test_container_action_reports_engine_failure_as_502(client, auth, monkeypatch):
    def fail(*_args, **_kwargs):
        raise docker.CommandError("docker falló: No such container: web")

    monkeypatch.setattr(docker, "run", fail)
    response = client.post("/api/containers/web/restart", headers=auth)
    assert response.status_code == 502
    assert "No such container" in response.json()["detail"]


def test_catalog_hides_internal_checks(client, auth):
    data = client.get("/api/catalog", headers=auth).json()
    assert {item["key"] for item in data["qr"]} == {"panel", "facturacion"}
    assert data["containers"]["psclient"]["hidden"] is True
    assert "check" not in str(data)


def test_qr_unknown_key_is_404(client):
    assert client.get("/api/qr/portainer").status_code == 404
