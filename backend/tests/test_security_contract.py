"""Propiedades de credenciales y CSRF sin servicios externos."""

from datetime import timedelta
from unittest.mock import MagicMock

import pytest
from bson import ObjectId
from fastapi.testclient import TestClient

from app.config import Settings, get_settings
from app.database import get_db
from app.main import app
from app.platform.schemas import NewUser
from app.platform.security import COOKIE, password_hash, password_matches
from app.platform.store import now

pytestmark = pytest.mark.real_auth


def test_passwords_preserve_whitespace_and_use_unique_salt():
    password = "  mi clave de prueba 2026  "
    user = NewUser(nombre="Ejemplo", email="USER@example.test", password=password, rol="productor")
    assert user.password == password
    first = password_hash(password)
    assert first != password_hash(password)
    assert password_matches(password, first)
    assert not password_matches(password.strip(), first)
    assert not password_matches(password, "hash inválido")


def test_valid_session_cannot_write_without_csrf():
    db = MagicMock()
    identifier = ObjectId()
    db.sesiones.find_one.return_value = {
        "_id": "hashed",
        "usuario_id": identifier,
        "auth_version": 1,
        "csrf_token": "valor-no-adivinable",
        "expira_en": now() + timedelta(hours=1),
    }
    db.usuarios.find_one.return_value = {
        "_id": identifier,
        "rol": "administrador",
        "activo": True,
        "auth_version": 1,
    }
    app.dependency_overrides[get_db] = lambda: db
    app.dependency_overrides[get_settings] = lambda: Settings(_env_file=None)
    try:
        with TestClient(app) as client:
            client.cookies.set(COOKIE, "token-de-prueba")
            response = client.post("/api/fincas", json={"codigo": "A1", "nombre": "Ejemplo"})
        assert response.status_code == 403
        db.fincas.insert_one.assert_not_called()
    finally:
        app.dependency_overrides.clear()
