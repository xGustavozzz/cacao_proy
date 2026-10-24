"""Pruebas para los endpoints GET /api/observaciones y GET /api/observaciones/{id}."""

from datetime import datetime, timezone
from unittest.mock import MagicMock

from bson import ObjectId
from fastapi.testclient import TestClient
from pymongo.errors import ServerSelectionTimeoutError

from app.database import get_db
from app.main import app


def test_consultar_observaciones_vacio():
    mock_db = MagicMock()
    mock_db.observaciones.count_documents.return_value = 0
    mock_cursor = mock_db.observaciones.find.return_value.sort.return_value
    mock_cursor.skip.return_value.limit.return_value = []

    app.dependency_overrides[get_db] = lambda: mock_db
    try:
        with TestClient(app) as client:
            response = client.get("/api/observaciones")

        assert response.status_code == 200
        data = response.json()
        assert data["items"] == []
        assert data["total"] == 0
        assert data["page"] == 1
        assert data["page_size"] == 20
    finally:
        app.dependency_overrides.clear()


def test_consultar_observaciones_con_elementos():
    fake_obs_id = ObjectId()
    fake_parcela_id = ObjectId()
    fecha_utc = datetime(2026, 10, 22, 14, 30, tzinfo=timezone.utc)

    mock_doc = {
        "_id": fake_obs_id,
        "parcela_id": fake_parcela_id,
        "fecha": fecha_utc,
        "notas": "Nota de campo de prueba",
        "imagen_url": "/api/imagenes/foto1.png",
        "imagen": {"formato": "png", "ancho": 800, "alto": 600},
        "resultado": {
            "estado": "pendiente_modelo",
            "categoria": None,
            "puntuacion": None,
            "modelo_version": None,
            "mensaje": "Imagen validada. Modelo de detección pendiente de integrar.",
            "orientativo": True,
        },
    }
    mock_parcela = {
        "_id": fake_parcela_id,
        "codigo": "PAR-001",
        "nombre": "Parcela demostrativa 1",
    }

    mock_db = MagicMock()
    mock_db.observaciones.count_documents.return_value = 1
    mock_cursor = mock_db.observaciones.find.return_value.sort.return_value
    mock_cursor.skip.return_value.limit.return_value = [mock_doc]
    mock_db.parcelas.find.return_value = [mock_parcela]

    app.dependency_overrides[get_db] = lambda: mock_db
    try:
        with TestClient(app) as client:
            response = client.get("/api/observaciones")

        assert response.status_code == 200
        data = response.json()
        assert data["total"] == 1
        assert len(data["items"]) == 1
        item = data["items"][0]
        assert item["id"] == str(fake_obs_id)
        assert item["parcela"]["codigo"] == "PAR-001"
        assert item["notas"] == "Nota de campo de prueba"
        assert item["resultado"]["orientativo"] is True
    finally:
        app.dependency_overrides.clear()


def test_consultar_observaciones_parcela_id_invalido_422():
    with TestClient(app) as client:
        response = client.get("/api/observaciones?parcela_id=no-es-un-id-valido")

    assert response.status_code == 422
    assert "El identificador de parcela no es válido." in response.json()["detail"]


def test_consultar_observaciones_fechas_rango_invertido_422():
    with TestClient(app) as client:
        response = client.get("/api/observaciones?fecha_desde=2026-10-25&fecha_hasta=2026-10-20")

    assert response.status_code == 422
    assert "La fecha inicial no puede ser posterior a la fecha final." in response.json()["detail"]


def test_consultar_observaciones_paginacion():
    mock_db = MagicMock()
    mock_db.observaciones.count_documents.return_value = 15
    mock_cursor = mock_db.observaciones.find.return_value.sort.return_value
    mock_cursor.skip.return_value.limit.return_value = []

    app.dependency_overrides[get_db] = lambda: mock_db
    try:
        with TestClient(app) as client:
            response = client.get("/api/observaciones?page=2&page_size=5")

        assert response.status_code == 200
        data = response.json()
        assert data["page"] == 2
        assert data["page_size"] == 5
        assert data["total"] == 15
        mock_cursor.skip.assert_called_once_with(5)  # (2-1) * 5 = 5
        mock_cursor.skip.return_value.limit.assert_called_once_with(5)
    finally:
        app.dependency_overrides.clear()


def test_consultar_observaciones_error_db_503():
    mock_db = MagicMock()
    mock_db.observaciones.count_documents.side_effect = ServerSelectionTimeoutError(
        "mongodb://privado:secreto@db-interna:27017"
    )

    app.dependency_overrides[get_db] = lambda: mock_db
    try:
        with TestClient(app) as client:
            response = client.get("/api/observaciones")

        assert response.status_code == 503
        assert response.json() == {"detail": "La base de datos no está disponible."}
        assert "secreto" not in response.text
    finally:
        app.dependency_overrides.clear()


def test_obtener_detalle_observacion_exitoso():
    fake_obs_id = ObjectId()
    fake_parcela_id = ObjectId()
    fecha_utc = datetime(2026, 10, 22, 15, 0, tzinfo=timezone.utc)

    mock_doc = {
        "_id": fake_obs_id,
        "parcela_id": fake_parcela_id,
        "fecha": fecha_utc,
        "notas": "Detalle observación",
        "imagen_url": "/api/imagenes/detalle.jpg",
        "imagen": {"formato": "jpeg", "ancho": 1024, "alto": 768},
        "resultado": {
            "estado": "pendiente_modelo",
            "categoria": None,
            "puntuacion": None,
            "modelo_version": None,
            "mensaje": "Imagen validada. Modelo de detección pendiente de integrar.",
            "orientativo": True,
        },
    }
    mock_parcela = {
        "_id": fake_parcela_id,
        "codigo": "PAR-002",
        "nombre": "Parcela demostrativa 2",
    }

    mock_db = MagicMock()
    mock_db.observaciones.find_one.return_value = mock_doc
    mock_db.parcelas.find_one.return_value = mock_parcela

    app.dependency_overrides[get_db] = lambda: mock_db
    try:
        with TestClient(app) as client:
            response = client.get(f"/api/observaciones/{fake_obs_id}")

        assert response.status_code == 200
        data = response.json()
        assert data["id"] == str(fake_obs_id)
        assert data["parcela"]["codigo"] == "PAR-002"
        assert data["notas"] == "Detalle observación"
        assert data["imagen"]["formato"] == "jpeg"
    finally:
        app.dependency_overrides.clear()


def test_obtener_detalle_observacion_id_invalido_422():
    with TestClient(app) as client:
        response = client.get("/api/observaciones/no-valido")

    assert response.status_code == 422
    assert "El identificador de observación no es válido." in response.json()["detail"]


def test_obtener_detalle_observacion_no_encontrada_404():
    mock_db = MagicMock()
    mock_db.observaciones.find_one.return_value = None

    app.dependency_overrides[get_db] = lambda: mock_db
    try:
        with TestClient(app) as client:
            response = client.get(f"/api/observaciones/{ObjectId()}")

        assert response.status_code == 404
        assert response.json() == {"detail": "Observación no encontrada."}
    finally:
        app.dependency_overrides.clear()


def test_obtener_detalle_observacion_error_db_503():
    mock_db = MagicMock()
    mock_db.observaciones.find_one.side_effect = ServerSelectionTimeoutError(
        "mongodb://privado:secreto@db-interna:27017"
    )

    app.dependency_overrides[get_db] = lambda: mock_db
    try:
        with TestClient(app) as client:
            response = client.get(f"/api/observaciones/{ObjectId()}")

        assert response.status_code == 503
        assert response.json() == {"detail": "La base de datos no está disponible."}
        assert "secreto" not in response.text
    finally:
        app.dependency_overrides.clear()
