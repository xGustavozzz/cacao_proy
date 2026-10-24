"""Pruebas del endpoint GET /api/parcelas."""

from unittest.mock import MagicMock

from bson import ObjectId
from fastapi.testclient import TestClient
from pymongo.errors import ServerSelectionTimeoutError

from app.database import get_db
from app.main import app


def test_get_parcelas_returns_empty_list():
    mock_db = MagicMock()
    mock_db.parcelas.find.return_value.sort.return_value = []

    app.dependency_overrides[get_db] = lambda: mock_db
    try:
        with TestClient(app) as client:
            response = client.get("/api/parcelas")

        assert response.status_code == 200
        assert response.json() == {"items": []}
    finally:
        app.dependency_overrides.clear()


def test_get_parcelas_returns_demonstration_items():
    fake_id = ObjectId()
    mock_item = {
        "_id": fake_id,
        "codigo": "PAR-001",
        "nombre": "Parcela demostrativa 1",
        "ubicacion": "Escenario simulado",
        "simulada": True,
    }
    mock_db = MagicMock()
    mock_db.parcelas.find.return_value.sort.return_value = [mock_item]

    app.dependency_overrides[get_db] = lambda: mock_db
    try:
        with TestClient(app) as client:
            response = client.get("/api/parcelas")

        assert response.status_code == 200
        data = response.json()
        assert "items" in data
        assert len(data["items"]) == 1
        item = data["items"][0]
        assert item["id"] == str(fake_id)
        assert item["codigo"] == "PAR-001"
        assert item["nombre"] == "Parcela demostrativa 1"
        assert item["ubicacion"] == "Escenario simulado"
        assert item["simulada"] is True
    finally:
        app.dependency_overrides.clear()


def test_get_parcelas_returns_503_on_database_error():
    mock_db = MagicMock()
    mock_db.parcelas.find.return_value.sort.side_effect = ServerSelectionTimeoutError(
        "mongodb://privado:secreto@db-interna:27017"
    )

    app.dependency_overrides[get_db] = lambda: mock_db
    try:
        with TestClient(app) as client:
            response = client.get("/api/parcelas")

        assert response.status_code == 503
        assert response.json() == {"detail": "La base de datos no está disponible."}
        assert "secreto" not in response.text
        assert "db-interna" not in response.text
    finally:
        app.dependency_overrides.clear()
