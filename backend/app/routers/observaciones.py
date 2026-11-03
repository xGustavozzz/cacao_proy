"""Rutas para el registro y consulta de observaciones fotográficas."""

from datetime import date, datetime, time, timedelta, timezone
from typing import Optional

from bson import ObjectId
from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile, status
from pymongo.database import Database
from pymongo.errors import PyMongoError

from app.config import Settings, get_settings
from app.database import get_db
from app.platform.security import current_user, observation_scope, parcel
from app.repositories.observaciones import (
    crear_observacion,
    listar_observaciones,
    obtener_observacion_por_id,
    obtener_parcela_por_id,
)
from app.schemas.observacion import ObservacionesListResponse, ObservacionResponse
from app.services.image_service import (
    MAX_FILE_SIZE,
    VisionUnavailableError,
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
    user=Depends(current_user),
    fecha_captura: datetime | None = Form(default=None),
    caso_id: str | None = Form(default=None),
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

    parcel(db, parcela_id, user, writing=True)
    if caso_id:
        from app.platform.followup import get_case

        case = get_case(db, caso_id, user)
        if case["parcela_id"] != parcela_oid or case["estado"] == "cerrado":
            raise HTTPException(409, "La evidencia requiere un caso abierto de la misma parcela.")
    if fecha_captura and (
        fecha_captura.tzinfo is None
        or fecha_captura > datetime.now(timezone.utc) + timedelta(minutes=5)
    ):
        raise HTTPException(422, "La captura requiere zona horaria y no puede estar en el futuro.")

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
    except VisionUnavailableError:
        raise HTTPException(
            status_code=503,
            detail="El componente de análisis no está disponible.",
        ) from None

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
            autor=user,
            fecha_captura=fecha_captura,
            caso_id=ObjectId(caso_id) if caso_id else None,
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


@router.get(
    "/observaciones",
    response_model=ObservacionesListResponse,
    tags=["Observaciones"],
)
def consultar_observaciones(
    parcela_id: Optional[str] = Query(default=None, description="Filtrar por ID de parcela"),
    fecha_desde: Optional[date] = Query(default=None, description="Fecha inicial YYYY-MM-DD UTC"),
    fecha_hasta: Optional[date] = Query(default=None, description="Fecha final YYYY-MM-DD UTC"),
    page: int = Query(default=1, ge=1, description="Número de página (comienza en 1)"),
    page_size: int = Query(default=20, ge=1, le=100, description="Cantidad por página (1-100)"),
    db: Database = Depends(get_db),
    user=Depends(current_user),
) -> ObservacionesListResponse:
    """Consulta observaciones con filtros opcionales por parcela, rango de fechas y paginación."""
    parcela_oid = None
    if parcela_id:
        try:
            parcela_oid = ObjectId(parcela_id)
        except Exception:
            raise HTTPException(
                status_code=422,
                detail="El identificador de parcela no es válido.",
            )

    if fecha_desde and fecha_hasta and fecha_desde > fecha_hasta:
        raise HTTPException(
            status_code=422,
            detail="La fecha inicial no puede ser posterior a la fecha final.",
        )

    # Las fechas son inclusivas por día UTC; el fin se implementa como inicio del día siguiente
    fecha_inicio = None
    if fecha_desde:
        fecha_inicio = datetime.combine(fecha_desde, time.min, tzinfo=timezone.utc)

    fecha_fin = None
    if fecha_hasta:
        fecha_fin = datetime.combine(fecha_hasta + timedelta(days=1), time.min, tzinfo=timezone.utc)

    skip = (page - 1) * page_size
    limit = page_size

    try:
        items, total = listar_observaciones(
            db=db,
            parcela_oid=parcela_oid,
            fecha_inicio=fecha_inicio,
            fecha_fin=fecha_fin,
            skip=skip,
            limit=limit,
            autorizado=observation_scope(db, user),
        )
    except PyMongoError:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="La base de datos no está disponible.",
        ) from None

    return ObservacionesListResponse(
        items=items,
        total=total,
        page=page,
        page_size=page_size,
    )


@router.get(
    "/observaciones/{id}",
    response_model=ObservacionResponse,
    tags=["Observaciones"],
)
def obtener_detalle_observacion(
    id: str,
    db: Database = Depends(get_db),
    user=Depends(current_user),
) -> ObservacionResponse:
    """Recupera el detalle de una observación por su identificador único."""
    try:
        obs_oid = ObjectId(id)
    except Exception:
        raise HTTPException(
            status_code=422,
            detail="El identificador de observación no es válido.",
        )

    try:
        obs = obtener_observacion_por_id(db, obs_oid)
    except PyMongoError:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="La base de datos no está disponible.",
        ) from None

    if not obs:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Observación no encontrada.",
        )

    parcel(db, obs["parcela"]["id"], user)
    return ObservacionResponse(**obs)
