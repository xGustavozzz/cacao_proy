"""Mantener las pruebas de recursos anteriores enfocadas; acceso real se prueba aparte."""

import pytest
from bson import ObjectId

from app.main import app
from app.platform.security import current_user


@pytest.fixture(autouse=True)
def authenticated_resource_tests(request):
    if request.node.get_closest_marker("real_auth"):
        yield
        return
    # Actor explícitamente sintético, solo para pruebas del contrato anterior.
    app.dependency_overrides[current_user] = lambda: {
        "_id": ObjectId("000000000000000000000001"),
        "nombre": "Administrador de pruebas",
        "rol": "administrador",
        "activo": True,
        "finca_ids": [],
    }
    yield
    app.dependency_overrides.pop(current_user, None)
