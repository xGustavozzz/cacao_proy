"""Punto de entrada y comprobaciones de disponibilidad de la API."""

from typing import Literal

from fastapi import Depends, FastAPI, HTTPException, status
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel
from pymongo import MongoClient
from pymongo.errors import DuplicateKeyError, PyMongoError

from app.config import Settings, get_settings
from app.platform.followup import router as followup_router
from app.platform.geo_router import router as geo_router
from app.platform.router import router as platform_router
from app.routers.imagenes import router as imagenes_router
from app.routers.observaciones import router as observaciones_router
from app.routers.parcelas import router as parcelas_router

app = FastAPI(
    title="API de observaciones de cacao",
    version="0.1.0",
    description="Base inicial del proyecto de Programación Móvil.",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=get_settings().allowed_origins,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PATCH", "PUT", "DELETE", "OPTIONS"],
    allow_headers=["Content-Type", "X-CSRF-Token", "Accept"],
)

app.include_router(parcelas_router, prefix="/api")
app.include_router(observaciones_router, prefix="/api")
app.include_router(imagenes_router, prefix="/api")
app.include_router(platform_router, prefix="/api")
app.include_router(followup_router, prefix="/api")
app.include_router(geo_router, prefix="/api")


@app.exception_handler(PyMongoError)
async def database_error(request, exc):
    return JSONResponse(status_code=503, content={"detail": "La base de datos no está disponible."})


@app.exception_handler(DuplicateKeyError)
async def duplicate_error(request, exc):
    return JSONResponse(
        status_code=409, content={"detail": "El código o correo ya está registrado."}
    )


@app.exception_handler(RequestValidationError)
async def validation_error(request, exc):
    # Omitir input/context para no devolver contraseñas en errores de validación.
    return JSONResponse(
        status_code=422,
        content={
            "detail": [
                {key: error[key] for key in ("loc", "msg", "type")} for error in exc.errors()
            ]
        },
    )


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
