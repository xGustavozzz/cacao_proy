"""Flujo de evidencia, revisión humana y agregados en MongoDB temporal."""

from datetime import timedelta

from bson import ObjectId
from fastapi.testclient import TestClient
from test_platform_access import photograph, sign_in
from test_platform_access import platform_db as platform_db
from test_platform_access import pytestmark as pytestmark

from app.main import app
from app.platform.store import now


def open_case(client, db):
    sign_in(client, "a")
    observation = photograph(client, db)
    response = client.post(
        "/api/casos",
        json={
            "observacion_id": observation["id"],
            "planta_codigo": "AR-01",
            "mazorca_codigo": "2026-M01",
        },
    )
    assert response.status_code == 201, response.text
    return response.json(), observation


def test_review_roles_followup_close_and_reopen(platform_db):
    with TestClient(app) as client:
        case, observation = open_case(client, platform_db)
        path = "/api/casos/" + case["id"]
        payload = {
            "version": 1,
            "observacion_id": observation["id"],
            "valoracion": "requiere_inspeccion",
            "notas": "Revisar presencialmente la mazorca.",
            "estado": "en_seguimiento",
            "proxima_revision": (now() + timedelta(days=3)).isoformat(),
        }
        assert client.post(path + "/revisiones", json=payload).status_code == 403
        sign_in(client)
        assert client.post(path + "/revisiones", json=payload).status_code == 403
        sign_in(client, "tecnico")
        result = client.post(path + "/revisiones", json=payload)
        assert result.status_code == 201, result.text
        assert result.json()["version"] == 2
        assert client.post(path + "/revisiones", json=payload).status_code == 409
        detail = client.get(path).json()
        assert detail["revisiones"][0]["analisis"]["estado"] == "pendiente_modelo"
        payload.update(
            version=2,
            estado="cerrado",
            proxima_revision=None,
            motivo_cierre="Se completó la inspección de campo.",
        )
        assert client.post(path + "/revisiones", json=payload).status_code == 201
        assert client.post(path + "/revisiones", json={**payload, "version": 3}).status_code == 409
        response = client.post(
            path + "/reabrir",
            json={"version": 3, "motivo": "Nuevas observaciones requieren revisión."},
        )
        assert response.status_code == 200
        assert len(client.get(path).json()["revisiones"]) == 2


def test_case_scope_and_unique_physical_unit(platform_db):
    with TestClient(app) as client:
        case, observation = open_case(client, platform_db)
        assert client.get("/api/observaciones/" + observation["id"]).json()["caso_id"] == case["id"]
        repeated = client.post(
            "/api/casos",
            json={
                "observacion_id": observation["id"],
                "planta_codigo": "AR-01",
                "mazorca_codigo": "2026-M01",
            },
        )
        assert repeated.status_code == 409
        photograph(client, platform_db, caso_id=case["id"])
        assert client.get(f"/api/casos/{case['id']}/observaciones").json()["total"] == 2
        sign_in(client, "b")
        assert client.get("/api/casos").json()["total"] == 0
        assert client.get(f"/api/casos/{case['id']}").status_code == 404


def test_dashboard_scoped_counts_are_not_diagnoses(platform_db):
    with TestClient(app) as client:
        open_case(client, platform_db)
        result = client.get("/api/dashboard").json()
        assert result["observaciones"] == 1
        assert result["analisis_pendientes"] == 1
        assert result["casos_abiertos_actuales"] == 1
        assert "incidencia" in result["nota"]
        sign_in(client, "b")
        assert client.get("/api/dashboard").json()["observaciones"] == 0


def test_evidence_must_belong_to_case_and_future_date_required(platform_db):
    with TestClient(app) as client:
        case, observation = open_case(client, platform_db)
        other = photograph(client, platform_db)
        sign_in(client, "tecnico")
        payload = {
            "version": 1,
            "observacion_id": other["id"],
            "valoracion": "requiere_inspeccion",
            "notas": "Nota técnica suficientemente detallada.",
            "estado": "en_revision",
        }
        path = f"/api/casos/{case['id']}/revisiones"
        assert client.post(path, json=payload).status_code == 422
        payload.update(observacion_id=observation["id"], estado="en_seguimiento")
        assert client.post(path, json=payload).status_code == 422


def test_review_outbox_recovery(platform_db):
    from unittest.mock import patch

    from pymongo.collection import Collection
    from pymongo.errors import AutoReconnect

    original = Collection.update_one

    def fail(collection, *args, **kwargs):
        if collection.name == "revisiones":
            raise AutoReconnect("Simulación")
        return original(collection, *args, **kwargs)

    with TestClient(app) as client:
        case, observation = open_case(client, platform_db)
        sign_in(client, "tecnico")
        path = f"/api/casos/{case['id']}"
        with patch.object(Collection, "update_one", fail):
            result = client.post(
                path + "/revisiones",
                json={
                    "version": 1,
                    "observacion_id": observation["id"],
                    "valoracion": "requiere_inspeccion",
                    "notas": "Solicitar revisión de campo presencial.",
                    "estado": "en_revision",
                },
            )
        assert result.status_code == 201
        assert len(platform_db.casos.find_one({"_id": ObjectId(case["id"])})["_review_outbox"]) == 1
        assert client.get(path).json()["revisiones_total"] == 1
        assert platform_db.casos.find_one({"_id": ObjectId(case["id"])})["_review_outbox"] == []
