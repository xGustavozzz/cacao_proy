"""Punto de entrada y comprobaciones de disponibilidad de la API."""

from typing import Literal

from fastapi import Depends, FastAPI, HTTPException, status
from pydantic import BaseModel
from pymongo import MongoClient
from pymongo.errors import PyMongoError

from app.config import Settings, get_settings
from app.routers.imagenes import router as imagenes_router
from app.routers.observaciones import router as observaciones_router
from app.routers.parcelas import router as parcelas_router

app = FastAPI(
    title="API de observaciones de cacao",
    version="0.1.0",
    description="Base inicial del proyecto de Programación Móvil.",
)

app.include_router(parcelas_router, prefix="/api")
app.include_router(observaciones_router, prefix="/api")
app.include_router(imagenes_router, prefix="/api")


class HealthResponse(BaseModel):
    status: Literal["ok"] = "ok"
    service: str


@app.get("/api/health", response_model=HealthResponse, tags=["Disponibilidad"])
def health() -> HealthResponse:
    """La API puede responder aunque MongoDB esté detenido."""
    return HealthResponse(service="api")


@app.get("/api/health/database", response_model=HealthResponse, tags=["Disponibilidad"])
def database_health(settings: Settings = Depends(get_settings)) -> HealthResponse:
    """Comprueba MongoDB sin exponer la cadena de conexión en los errores."""
    try:
        with MongoClient(
            settings.mongodb_uri,
            serverSelectionTimeoutMS=2000,
            connectTimeoutMS=2000,
            socketTimeoutMS=2000,
        ) as client:
            client[settings.mongodb_database].command("ping")
    except PyMongoError:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="La base de datos no está disponible.",
        ) from None

    return HealthResponse(service="mongodb")
