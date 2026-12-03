from backend.services.alerts import AlertEngine


def containers(**running: bool) -> dict:
    return {
        "available": True,
        "items": [{"name": name, "running": state, "state": "Up" if state else "Exited (0)"} for name, state in running.items()],
    }


def ids(result: dict) -> set[str]:
    return {item["id"] for item in result["items"]}


def test_stopped_container_alert_persists_until_it_runs_again():
    engine = AlertEngine()
    assert ids(engine.evaluate({"containers": containers(web=True)})) == set()

    first = engine.evaluate({"containers": containers(web=False)})
    second = engine.evaluate({"containers": containers(web=False)})
    assert ids(second) == {"container:web"}
    assert first["items"][0]["since"] == second["items"][0]["since"]

    assert ids(engine.evaluate({"containers": containers(web=True)})) == set()


def test_never_running_container_does_not_alert():
    engine = AlertEngine()
    assert ids(engine.evaluate({"containers": containers(batch=False)})) == set()


def test_cold_caches_produce_no_false_positives():
    engine = AlertEngine()
    assert engine.evaluate({"containers": None, "tail": None, "storage": None, "links": None})["count"] == 0


def test_levels_are_sorted_and_thresholds_apply():
    engine = AlertEngine()
    result = engine.evaluate(
        {
            "host": {"temp_c": 85, "disk_percent": 95},
            "containers": {"available": False, "error": "docker no está disponible"},
            "storage": {"backups": {"available": True, "latest": {"age_hours": 60, "name": "x.tar.gz"}}},
        }
    )
    assert [item["level"] for item in result["items"]][:2] == ["critical", "critical"]
    assert {"temp", "disk-root", "docker", "backup"} <= ids(result)
