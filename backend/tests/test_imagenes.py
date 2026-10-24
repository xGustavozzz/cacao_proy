"""Pruebas del servicio de imágenes GET /api/imagenes/{nombre}."""

from io import BytesIO
from unittest.mock import MagicMock

import pytest
from fastapi.testclient import TestClient
from PIL import Image
from pymongo.errors import ServerSelectionTimeoutError

from app.config import Settings, get_settings
from app.database import get_db
from app.main import app

with BytesIO() as buffer, Image.new("RGB", (1, 1), (255, 255, 255)) as image:
    image.save(buffer, format="PNG")
    SAMPLE_PNG = buffer.getvalue()


@pytest.fixture(autouse=True)
def database_stub():
    db = MagicMock()
    db.observaciones.find_one.return_value = {"nombre_imagen": "foto_prueba.png"}
    app.dependency_overrides[get_db] = lambda: db
    yield db
    app.dependency_overrides.clear()


def test_obtener_imagen_existente(tmp_path):
    storage_dir = tmp_path / "images"
    storage_dir.mkdir(parents=True, exist_ok=True)
    nombre_archivo = "foto_prueba.png"
    (storage_dir / nombre_archivo).write_bytes(SAMPLE_PNG)

    settings = Settings(storage_dir=storage_dir, _env_file=None)
    app.dependency_overrides[get_settings] = lambda: settings

    try:
        with TestClient(app) as client:
            response = client.get(f"/api/imagenes/{nombre_archivo}")

        assert response.status_code == 200
        assert response.content == SAMPLE_PNG
        assert response.headers["content-type"] == "image/png"
    finally:
        app.dependency_overrides.clear()


def test_obtener_imagen_inexistente_404(tmp_path):
    settings = Settings(storage_dir=tmp_path / "images", _env_file=None)
    app.dependency_overrides[get_settings] = lambda: settings

    try:
        with TestClient(app) as client:
            response = client.get("/api/imagenes/no_existe.png")

        assert response.status_code == 404
        assert response.json() == {"detail": "Imagen no encontrada."}
    finally:
        app.dependency_overrides.clear()


def test_obtener_imagen_path_traversal_404(tmp_path):
    settings = Settings(storage_dir=tmp_path / "images", _env_file=None)
    app.dependency_overrides[get_settings] = lambda: settings

    try:
        with TestClient(app) as client:
            response = client.get("/api/imagenes/..%2F..%2Fmain.py")

        assert response.status_code == 404
    finally:
        app.dependency_overrides.clear()


def test_imagen_sin_observacion_no_se_sirve(tmp_path, database_stub):
    (tmp_path / "huerfana.png").write_bytes(SAMPLE_PNG)
    database_stub.observaciones.find_one.return_value = None
    app.dependency_overrides[get_settings] = lambda: Settings(storage_dir=tmp_path, _env_file=None)
    with TestClient(app) as client:
        response = client.get("/api/imagenes/huerfana.png")
    assert response.status_code == 404
    assert response.json() == {"detail": "Imagen no encontrada."}


def test_imagen_no_se_sirve_si_la_base_no_responde(tmp_path, database_stub):
    (tmp_path / "foto.png").write_bytes(SAMPLE_PNG)
    database_stub.observaciones.find_one.side_effect = ServerSelectionTimeoutError(
        "mongodb://usuario:secreto@servidor-privado"
    )
    app.dependency_overrides[get_settings] = lambda: Settings(storage_dir=tmp_path, _env_file=None)
    with TestClient(app) as client:
        response = client.get("/api/imagenes/foto.png")
    assert response.status_code == 503
    assert response.json() == {"detail": "La base de datos no está disponible."}
