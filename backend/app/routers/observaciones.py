"""Rutas para el registro de observaciones fotográficas."""

from datetime import datetime, timezone

from bson import ObjectId
from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status
from pymongo.database import Database
from pymongo.errors import PyMongoError

from app.config import Settings, get_settings
from app.database import get_db
from app.repositories.observaciones import crear_observacion, obtener_parcela_por_id
from app.schemas.observacion import ObservacionResponse
from app.services.image_service import (
    MAX_FILE_SIZE,
    VisionValidationError,
    analizar_imagen,
    eliminar_imagen,
    guardar_imagen,
)

router = APIRouter()


@router.post(
    "/observaciones",
    response_model=ObservacionResponse,
    status_code=status.HTTP_201_CREATED,
    tags=["Observaciones"],
)
async def registrar_observacion(
    imagen: UploadFile = File(..., description="Fotografía en formato JPEG o PNG (hasta 5 MiB)"),
    parcela_id: str = Form(..., description="Identificador de la parcela en MongoDB"),
    notas: str = Form(default="", max_length=1000, description="Notas de campo opcionales"),
    db: Database = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> ObservacionResponse:
    """Registra una observación con imagen y guarda la fotografía localmente."""
    # 1. Validar el formato del identificador de parcela
    try:
        parcela_oid = ObjectId(parcela_id)
    except Exception:
        raise HTTPException(
            status_code=422,
            detail="El identificador de parcela no es válido.",
        )

    # 2. Verificar existencia de la parcela en MongoDB
    try:
        parcela = obtener_parcela_por_id(db, parcela_oid)
    except PyMongoError:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="La base de datos no está disponible.",
        ) from None

    if not parcela:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="La parcela especificada no existe.",
        )

    # 3. Leer hasta 5 MiB + 1 byte para detectar exceso de tamaño de forma fiable
    content = await imagen.read(MAX_FILE_SIZE + 1)
    if len(content) > MAX_FILE_SIZE:
        raise HTTPException(
            status_code=413,
            detail="El archivo excede el tamaño máximo permitido de 5 MiB.",
        )

    # 4. Validar contenido y extraer dimensiones / diagnóstico orientativo
    try:
        analisis = analizar_imagen(content)
    except VisionValidationError as exc:
        raise HTTPException(
            status_code=422,
            detail=str(exc),
        )

    # 5. Guardar la fotografía en el disco local
    formato = analisis["imagen"]["formato"]
    nombre_archivo, ruta_archivo = guardar_imagen(content, formato, settings.storage_dir)

    # 6. Persistir el documento en MongoDB con manejo de rollback
    fecha_utc = datetime.now(timezone.utc)
    try:
        obs_doc = crear_observacion(
            db=db,
            parcela_doc=parcela,
            fecha_utc=fecha_utc,
            notas=notas,
            nombre_imagen=nombre_archivo,
            imagen_meta=analisis["imagen"],
            resultado_meta=analisis["resultado"],
        )
    except PyMongoError:
        eliminar_imagen(ruta_archivo)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="La base de datos no está disponible.",
        ) from None
    except Exception:
        eliminar_imagen(ruta_archivo)
        raise

    return ObservacionResponse(**obs_doc)
