import os

# Antes de importar la app: token conocido y sin CORS.
os.environ["DECK_TOKEN"] = "test-token-0123456789abcdef"
os.environ.pop("CORS_ORIGINS", None)

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from backend.app import create_app  # noqa: E402
from backend.core.config import settings  # noqa: E402

settings.token = "test-token-0123456789abcdef"


@pytest.fixture
def client() -> TestClient:
    return TestClient(create_app())


@pytest.fixture
def auth() -> dict[str, str]:
    return {"X-Deck-Token": "test-token-0123456789abcdef"}


@pytest.fixture(autouse=True)
def _reset_throttle():
    from backend.core import security

    security.reset_throttle()
    yield
    security.reset_throttle()
