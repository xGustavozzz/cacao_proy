"""Pruebas del registro de observaciones POST /api/observaciones."""

from unittest.mock import MagicMock

from bson import ObjectId
from fastapi.testclient import TestClient
from pymongo.errors import ServerSelectionTimeoutError

from app.config import Settings, get_settings
from app.database import get_db
from app.main import app

# Muestra mínima válida de PNG 1x1
SAMPLE_PNG = (
    b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01"
    b"\x08\x06\x00\x00\x00\x1f\x15c4\x00\x00\x00\nIDATx\x9cc\x00\x01\x00"
    b"\x00\x05\x00\x01\r\n-\xb4\x00\x00\x00\x00IEND\xaeB`\x82"
)


def test_registrar_observacion_exitoso(tmp_path):
    fake_parcela_id = ObjectId()
    parcela_doc = {
        "_id": fake_parcela_id,
        "codigo": "PAR-001",
        "nombre": "Parcela demostrativa 1",
        "ubicacion": "Escenario simulado",
        "simulada": True,
    }

    mock_db = MagicMock()
    mock_db.parcelas.find_one.return_value = parcela_doc
    mock_db.observaciones.insert_one.return_value = MagicMock()

    settings = Settings(storage_dir=tmp_path / "images", _env_file=None)

    app.dependency_overrides[get_db] = lambda: mock_db
    app.dependency_overrides[get_settings] = lambda: settings

    try:
        with TestClient(app) as client:
            response = client.post(
                "/api/observaciones",
                data={"parcela_id": str(fake_parcela_id), "notas": "Posible síntoma inicial"},
                files={"imagen": ("test.png", SAMPLE_PNG, "image/png")},
            )

        assert response.status_code == 201
        data = response.json()
        assert "id" in data
        assert data["parcela"]["id"] == str(fake_parcela_id)
        assert data["parcela"]["codigo"] == "PAR-001"
        assert data["notas"] == "Posible síntoma inicial"
        assert data["imagen_url"].startswith("/api/imagenes/")
        assert data["imagen"]["formato"] == "png"
        assert data["imagen"]["ancho"] == 1
        assert data["imagen"]["alto"] == 1
        assert data["resultado"]["estado"] == "pendiente_modelo"
        assert data["resultado"]["categoria"] is None
        assert data["resultado"]["puntuacion"] is None
        assert data["resultado"]["orientativo"] is True

        # Verificar que el archivo se guardó físicamente en storage_dir
        archivos = list((tmp_path / "images").glob("*.png"))
        assert len(archivos) == 1
    finally:
        app.dependency_overrides.clear()


def test_registrar_observacion_archivo_muy_grande_413(tmp_path):
    fake_parcela_id = ObjectId()
    mock_db = MagicMock()
    mock_db.parcelas.find_one.return_value = {"_id": fake_parcela_id}

    settings = Settings(storage_dir=tmp_path / "images", _env_file=None)
    app.dependency_overrides[get_db] = lambda: mock_db
    app.dependency_overrides[get_settings] = lambda: settings

    try:
        # Archivo que excede 5 MiB (5 * 1024 * 1024 + 10 bytes)
        big_content = b"X" * (5 * 1024 * 1024 + 10)
        with TestClient(app) as client:
            response = client.post(
                "/api/observaciones",
                data={"parcela_id": str(fake_parcela_id)},
                files={"imagen": ("big.png", big_content, "image/png")},
            )

        assert response.status_code == 413
        assert "5 MiB" in response.json()["detail"]
    finally:
        app.dependency_overrides.clear()


def test_registrar_observacion_imagen_invalida_422(tmp_path):
    fake_parcela_id = ObjectId()
    mock_db = MagicMock()
    mock_db.parcelas.find_one.return_value = {"_id": fake_parcela_id}

    settings = Settings(storage_dir=tmp_path / "images", _env_file=None)
    app.dependency_overrides[get_db] = lambda: mock_db
    app.dependency_overrides[get_settings] = lambda: settings

    try:
        with TestClient(app) as client:
            response = client.post(
                "/api/observaciones",
                data={"parcela_id": str(fake_parcela_id)},
                files={"imagen": ("invalido.txt", b"Texto plano no imagen", "text/plain")},
            )

        assert response.status_code == 422
        assert "no es una imagen JPEG o PNG válida" in response.json()["detail"]
    finally:
        app.dependency_overrides.clear()


def test_registrar_observacion_parcela_id_invalido_422():
    with TestClient(app) as client:
        response = client.post(
            "/api/observaciones",
            data={"parcela_id": "id-invalido"},
            files={"imagen": ("test.png", SAMPLE_PNG, "image/png")},
        )

    assert response.status_code == 422
    assert "identificador de parcela no es válido" in response.json()["detail"]


def test_registrar_observacion_parcela_no_existe_404():
    mock_db = MagicMock()
    mock_db.parcelas.find_one.return_value = None

    app.dependency_overrides[get_db] = lambda: mock_db
    try:
        with TestClient(app) as client:
            response = client.post(
                "/api/observaciones",
                data={"parcela_id": str(ObjectId())},
                files={"imagen": ("test.png", SAMPLE_PNG, "image/png")},
            )

        assert response.status_code == 404
        assert "La parcela especificada no existe" in response.json()["detail"]
    finally:
        app.dependency_overrides.clear()


def test_registrar_observacion_falla_db_rollback_archivo_503(tmp_path):
    fake_parcela_id = ObjectId()
    parcela_doc = {
        "_id": fake_parcela_id,
        "codigo": "PAR-001",
        "nombre": "Parcela demostrativa 1",
    }

    mock_db = MagicMock()
    mock_db.parcelas.find_one.return_value = parcela_doc
    # Falla al momento de insertar el documento en MongoDB
    mock_db.observaciones.insert_one.side_effect = ServerSelectionTimeoutError("DB offline")

    storage_dir = tmp_path / "images"
    settings = Settings(storage_dir=storage_dir, _env_file=None)

    app.dependency_overrides[get_db] = lambda: mock_db
    app.dependency_overrides[get_settings] = lambda: settings

    try:
        with TestClient(app) as client:
            response = client.post(
                "/api/observaciones",
                data={"parcela_id": str(fake_parcela_id)},
                files={"imagen": ("test.png", SAMPLE_PNG, "image/png")},
            )

        assert response.status_code == 503
        assert response.json() == {"detail": "La base de datos no está disponible."}

        # Verificación crítica de rollback: no debe quedar ningún archivo huérfano en storage_dir
        archivos_restantes = list(storage_dir.glob("*.png"))
        assert len(archivos_restantes) == 0
    finally:
        app.dependency_overrides.clear()
