"""Recorrido HTTP con imágenes sintéticas y MongoDB real en una base desechable."""

import os
from io import BytesIO
from uuid import uuid4

import pytest
from bson import ObjectId
from fastapi.testclient import TestClient
from PIL import Image

from app.config import Settings, get_settings
from app.database import create_mongo_client
from app.main import app
from scripts.init_db import configurar_colecciones_e_indices, sembrar_parcelas_demo

pytestmark = pytest.mark.skipif(
    os.getenv("MONGODB_INTEGRATION_TEST") != "1",
    reason="Requiere MongoDB activo y MONGODB_INTEGRATION_TEST=1.",
)


def test_registro_historial_detalle_e_imagen_con_mongodb_real(tmp_path):
    # Siempre un nombre nuevo: nunca se borra cacao ni la base configurada del usuario.
    database_name = f"cacao_test_vision_{uuid4().hex}"
    settings = Settings(
        mongodb_database=database_name,
        storage_dir=tmp_path / "images",
        _env_file=None,
    )
    client_mongo = create_mongo_client(settings)
    database = client_mongo[database_name]
    app.dependency_overrides[get_settings] = lambda: settings
    try:
        database.command("ping")
        configurar_colecciones_e_indices(database)
        sembrar_parcelas_demo(database)
        configurar_colecciones_e_indices(database)
        sembrar_parcelas_demo(database)
        assert database.parcelas.count_documents({}) == 3

        with BytesIO() as buffer, Image.new("RGB", (24, 16), (90, 60, 30)) as image:
            exif = Image.Exif()
            exif[274] = 6
            image.save(buffer, format="JPEG", exif=exif)
            image_bytes = buffer.getvalue()

        with TestClient(app) as client:
            parcelas = client.get("/api/parcelas")
            assert parcelas.status_code == 200
            parcela = parcelas.json()["items"][0]
            assert parcela["simulada"] is True
            response = client.post(
                "/api/observaciones",
                data={"parcela_id": parcela["id"], "notas": "Fixture sintética de integración"},
                files={"imagen": ("sintetica.jpg", image_bytes, "image/jpeg")},
            )
            assert response.status_code == 201
            created = response.json()
            assert created["imagen"] == {"formato": "jpeg", "ancho": 16, "alto": 24}
            assert created["resultado"]["estado"] == "pendiente_modelo"
            for key in ("categoria", "puntuacion", "modelo_version"):
                assert created["resultado"][key] is None

            stored = database.observaciones.find_one({"_id": ObjectId(created["id"])})
            assert stored is not None
            assert stored["parcela_id"] == ObjectId(parcela["id"])
            assert stored["fecha"].utcoffset().total_seconds() == 0
            assert (settings.storage_dir / stored["nombre_imagen"]).read_bytes() == image_bytes

            detail = client.get(f"/api/observaciones/{created['id']}")
            assert detail.status_code == 200
            assert detail.json()["imagen"] == created["imagen"]
            assert detail.json()["fecha"].endswith("Z")
            date_utc = created["fecha"][:10]
            history = client.get(
                "/api/observaciones",
                params={
                    "parcela_id": parcela["id"],
                    "fecha_desde": date_utc,
                    "fecha_hasta": date_utc,
                },
            )
            assert history.status_code == 200
            assert history.json()["total"] == 1
            assert history.json()["items"][0]["id"] == created["id"]
            assert history.json()["items"][0]["fecha"].endswith("Z")

            photo = client.get(created["imagen_url"])
            assert photo.status_code == 200
            assert photo.content == image_bytes
            assert photo.headers["content-type"] == "image/jpeg"

            header = b"\x89PNG\r\n\x1a\n\x00\x00\x00\x0dIHDR" + (1).to_bytes(4, "big") * 2
            invalid = client.post(
                "/api/observaciones",
                data={"parcela_id": parcela["id"]},
                files={"imagen": ("cortada.png", header, "image/png")},
            )
            assert invalid.status_code == 422
            assert database.observaciones.count_documents({}) == 1
            assert len(list(settings.storage_dir.iterdir())) == 1

            (settings.storage_dir / "no-registrada.jpg").write_bytes(image_bytes)
            assert client.get("/api/imagenes/no-registrada.jpg").status_code == 404
    finally:
        app.dependency_overrides.clear()
        try:
            # Solo la base cuyo nombre generó esta prueba; su almacenamiento es tmp_path.
            client_mongo.drop_database(database_name)
        finally:
            client_mongo.close()
