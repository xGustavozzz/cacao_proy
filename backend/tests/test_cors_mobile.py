"""Pruebas del CORS explícito para orígenes móviles de Capacitor."""

from fastapi.testclient import TestClient

from app.main import app


def test_cors_permite_origenes_capacitor_con_credenciales():
    with TestClient(app) as client:
        for origin in ("https://localhost", "http://localhost", "capacitor://localhost"):
            response = client.options(
                "/api/health",
                headers={
                    "Origin": origin,
                    "Access-Control-Request-Method": "POST",
                    "Access-Control-Request-Headers": "Content-Type, X-CSRF-Token",
                },
            )
            assert response.status_code == 200
            assert response.headers.get("access-control-allow-origin") == origin
            assert response.headers.get("access-control-allow-credentials") == "true"


def test_cors_rechaza_origen_no_autorizado():
    with TestClient(app) as client:
        response = client.options(
            "/api/health",
            headers={
                "Origin": "https://sitio-no-autorizado.example",
                "Access-Control-Request-Method": "POST",
                "Access-Control-Request-Headers": "Content-Type, X-CSRF-Token",
            },
        )
        assert "access-control-allow-origin" not in response.headers
