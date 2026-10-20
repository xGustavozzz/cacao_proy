"""Pruebas del contrato HTTP sin necesitar MongoDB ni conexiones externas."""

from unittest.mock import MagicMock, patch

from fastapi.testclient import TestClient
from pymongo.errors import ServerSelectionTimeoutError

from app.config import Settings, get_settings
from app.main import app


def test_api_is_available_without_opening_a_database_connection():
    with patch("app.main.MongoClient") as mongo_client, TestClient(app) as client:
        response = client.get("/api/health")

    assert response.status_code == 200
    assert response.json() == {"status": "ok", "service": "api"}
    mongo_client.assert_not_called()


def test_database_health_checks_the_configured_database():
    settings = Settings(mongodb_database="cacao_test", _env_file=None)
    app.dependency_overrides[get_settings] = lambda: settings
    mongo = MagicMock()
    try:
        with patch("app.main.MongoClient") as mongo_client, TestClient(app) as client:
            mongo_client.return_value.__enter__.return_value = mongo
            response = client.get("/api/health/database")

        assert response.status_code == 200
        assert response.json() == {"status": "ok", "service": "mongodb"}
        mongo.__getitem__.assert_called_once_with("cacao_test")
        mongo.__getitem__.return_value.command.assert_called_once_with("ping")
        mongo_client.return_value.__exit__.assert_called_once()
    finally:
        app.dependency_overrides.clear()


def test_database_failure_returns_503_without_leaking_connection_details():
    with patch("app.main.MongoClient") as mongo_client, TestClient(app) as client:
        mongo_client.return_value.__enter__.side_effect = ServerSelectionTimeoutError(
            "mongodb://usuario:clave-privada@servidor-interno:27017"
        )
        response = client.get("/api/health/database")

    assert response.status_code == 503
    assert response.json() == {"detail": "La base de datos no está disponible."}
    assert "clave-privada" not in response.text
    assert "servidor-interno" not in response.text
