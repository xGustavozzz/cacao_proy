"""Comprobación real de MongoDB, habilitada solo de forma explícita."""

import os

import pytest
from fastapi.testclient import TestClient

from app.main import app

pytestmark = pytest.mark.skipif(
    os.getenv("MONGODB_INTEGRATION_TEST") != "1",
    reason="Requiere MongoDB activo y MONGODB_INTEGRATION_TEST=1.",
)


def test_database_health_against_real_mongodb():
    with TestClient(app) as client:
        response = client.get("/api/health/database")

    assert response.status_code == 200
    assert response.json() == {"status": "ok", "service": "mongodb"}
