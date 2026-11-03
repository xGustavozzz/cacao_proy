"""Permisos, sesiones y auditoría con MongoDB real en una base exclusiva."""

import os
from datetime import timedelta
from io import BytesIO
from unittest.mock import patch
from uuid import uuid4

import pytest
from bson import ObjectId
from fastapi.testclient import TestClient
from PIL import Image
from pymongo.collection import Collection
from pymongo.errors import AutoReconnect

from app.config import Settings, get_settings
from app.database import create_mongo_client, get_db
from app.main import app
from app.platform.security import password_hash
from app.platform.store import now
from scripts.bootstrap_platform import configure
from scripts.init_db import configurar_colecciones_e_indices

pytestmark = [
    pytest.mark.real_auth,
    pytest.mark.skipif(
        os.getenv("MONGODB_INTEGRATION_TEST") != "1", reason="Requiere MongoDB real."
    ),
]
PASSWORD = "Prueba privada 2026!"


@pytest.fixture
def platform_db(tmp_path):
    settings = Settings(
        mongodb_database="cacao_plataforma_test_" + uuid4().hex, storage_dir=tmp_path / "images"
    )
    mongo = create_mongo_client(settings)
    db = mongo[settings.mongodb_database]
    configurar_colecciones_e_indices(db)
    configure(db)
    farm_a, farm_b = ObjectId(), ObjectId()
    db.fincas.insert_many(
        [
            {"_id": farm_a, "codigo": "A", "nombre": "Finca A", "activo": True, "version": 1},
            {"_id": farm_b, "codigo": "B", "nombre": "Finca B", "activo": True, "version": 1},
        ]
    )
    db.parcelas.insert_many(
        [
            {"codigo": "A1", "nombre": "Parcela A", "finca_id": farm_a, "simulada": False},
            {"codigo": "B1", "nombre": "Parcela B", "finca_id": farm_b, "simulada": False},
            {"codigo": "LEGACY", "nombre": "Parcela histórica", "simulada": True},
        ]
    )
    encoded = password_hash(PASSWORD)
    for name, role, farms in (
        ("admin", "administrador", []),
        ("a", "productor", [farm_a]),
        ("b", "productor", [farm_b]),
        ("tecnico", "tecnico", [farm_a]),
    ):
        db.usuarios.insert_one(
            {
                "nombre": name,
                "email": name + "@example.test",
                "rol": role,
                "activo": True,
                "finca_ids": farms,
                "version": 1,
                "auth_version": 1,
                "password_hash": encoded,
            }
        )
    app.dependency_overrides[get_db] = lambda: db
    app.dependency_overrides[get_settings] = lambda: settings
    try:
        yield db
    finally:
        app.dependency_overrides.clear()
        assert settings.mongodb_database.startswith("cacao_plataforma_test_")
        mongo.drop_database(settings.mongodb_database)
        mongo.close()


def sign_in(client, name="admin"):
    response = client.post(
        "/api/auth/login", json={"email": name + "@example.test", "password": PASSWORD}
    )
    assert response.status_code == 200, response.text
    client.headers["X-CSRF-Token"] = response.json()["csrf_token"]
    return response


def photograph(client, db, code="A1", **extra):
    with BytesIO() as buffer, Image.new("RGB", (16, 16), "green") as image:
        image.save(buffer, format="JPEG")
        response = client.post(
            "/api/observaciones",
            data={
                "parcela_id": str(db.parcelas.find_one({"codigo": code})["_id"]),
                **extra,
            },
            files={"imagen": ("prueba.jpg", buffer.getvalue(), "image/jpeg")},
        )
    assert response.status_code == 201, response.text
    return response.json()


def test_no_private_access_without_session(platform_db):
    with TestClient(app) as client:
        for path in ("parcelas", "observaciones", "usuarios", "fincas", "auditoria"):
            assert client.get("/api/" + path).status_code == 401


def test_csrf_cookie_expiration_and_logout(platform_db):
    with TestClient(app) as client:
        login = sign_in(client)
        assert "HttpOnly" in login.headers["set-cookie"]
        assert "SameSite=lax" in login.headers["set-cookie"]
        client.headers.pop("X-CSRF-Token")
        assert (
            client.post("/api/fincas", json={"codigo": "C", "nombre": "Nueva"}).status_code == 403
        )
        client.headers["X-CSRF-Token"] = login.json()["csrf_token"]
        assert client.post("/api/auth/logout").status_code == 204
        assert client.get("/api/auth/me").status_code == 401
        sign_in(client)
        platform_db.sesiones.update_many({}, {"$set": {"expira_en": now() - timedelta(seconds=1)}})
        assert client.get("/api/auth/me").status_code == 401


def test_scope_covers_lists_details_and_photographs(platform_db):
    with TestClient(app) as client:
        sign_in(client, "a")
        observation = photograph(client, platform_db)
        assert observation["autor"]["nombre"] == "a"
        assert observation["resultado"]["estado"] == "pendiente_modelo"
        assert len(client.get("/api/parcelas").json()["items"]) == 1
        sign_in(client, "b")
        assert client.get("/api/observaciones").json()["total"] == 0
        assert client.get("/api/observaciones/" + observation["id"]).status_code == 404
        assert client.get(observation["imagen_url"]).status_code == 404
        assert (
            client.post("/api/fincas", json={"codigo": "C", "nombre": "Nueva"}).status_code == 403
        )


def test_legacy_parcels_only_admin_and_inactive_user_revoked(platform_db):
    with TestClient(app) as client:
        sign_in(client)
        assert len(client.get("/api/parcelas").json()["items"]) == 3
        sign_in(client, "a")
        platform_db.usuarios.update_one({"email": "a@example.test"}, {"$set": {"activo": False}})
        assert client.get("/api/parcelas").status_code == 401


def test_version_conflict_and_no_secrets_in_responses(platform_db):
    with TestClient(app) as client:
        sign_in(client)
        payload = {"codigo": "NUEVA", "nombre": "Finca nueva"}
        farm = client.post("/api/fincas", json=payload).json()
        payload.update(version=1, activo=True)
        path = "/api/fincas/" + farm["id"]
        assert client.patch(path, json=payload).status_code == 200
        assert client.patch(path, json=payload).status_code == 409
        assert "password_hash" not in client.get("/api/usuarios").text
        assert "csrf_token" not in client.get("/api/auditoria").text
        parcel = client.post(
            "/api/parcelas",
            json={
                "codigo": "DESC",
                "nombre": "Parcela con notas",
                "finca_id": farm["id"],
                "descripcion": "Conservar esta descripción al editar.",
            },
        ).json()
        listed = client.get("/api/parcelas").json()["items"]
        assert (
            next(p for p in listed if p["id"] == parcel["id"])["descripcion"]
            == parcel["descripcion"]
        )


def test_outbox_recovered_after_audit_projection_failure(platform_db):
    original = Collection.update_one

    def unavailable(collection, *args, **kwargs):
        if collection.name == "auditoria":
            raise AutoReconnect("Simulación de interrupción")
        return original(collection, *args, **kwargs)

    with TestClient(app) as client:
        sign_in(client)
        with patch.object(Collection, "update_one", unavailable):
            response = client.post("/api/fincas", json={"codigo": "OUT", "nombre": "Outbox"})
        assert response.status_code == 201
        farm = platform_db.fincas.find_one({"codigo": "OUT"})
        assert len(farm["_audit_outbox"]) == 1
        events = client.get("/api/auditoria").json()["items"]
        assert any(item["entidad_id"] == str(farm["_id"]) for item in events)
        assert platform_db.fincas.find_one({"_id": farm["_id"]})["_audit_outbox"] == []
