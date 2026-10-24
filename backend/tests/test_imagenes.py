"""Pruebas del servicio de imágenes GET /api/imagenes/{nombre}."""

from fastapi.testclient import TestClient

from app.config import Settings, get_settings
from app.main import app

SAMPLE_PNG = (
    b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01"
    b"\x08\x06\x00\x00\x00\x1f\x15c4\x00\x00\x00\nIDATx\x9cc\x00\x01\x00"
    b"\x00\x05\x00\x01\r\n-\xb4\x00\x00\x00\x00IEND\xaeB`\x82"
)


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
