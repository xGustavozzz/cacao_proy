"""Rutas para servir fotografías de observaciones almacenadas de forma segura."""

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.responses import FileResponse
from pymongo.database import Database
from pymongo.errors import PyMongoError

from app.config import Settings, get_settings
from app.database import get_db
from app.platform.security import current_user, observation_scope
from app.repositories.observaciones import verificar_imagen_en_observaciones

router = APIRouter()


@router.get("/imagenes/{nombre}", tags=["Imágenes"])
def obtener_imagen(
    nombre: str,
    settings: Settings = Depends(get_settings),
    db: Database = Depends(get_db),
    user=Depends(current_user),
) -> FileResponse:
    """Sirve una fotografía almacenada localmente validando que no haya path traversal."""
    if not nombre or "/" in nombre or "\\" in nombre or ".." in nombre:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Imagen no encontrada.",
        )

    ruta_archivo = settings.storage_dir / nombre
    if not ruta_archivo.is_file():
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Imagen no encontrada.",
        )

    try:
        registrada = verificar_imagen_en_observaciones(db, nombre)
    except PyMongoError:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="La base de datos no está disponible.",
        ) from None
    if not registrada:
        raise HTTPException(status_code=404, detail="Imagen no encontrada.")
    if user["rol"] != "administrador" and not db.observaciones.find_one(
        {"nombre_imagen": nombre, **observation_scope(db, user)}
    ):
        raise HTTPException(404, "Imagen no encontrada.")

    media_type = "image/png" if nombre.lower().endswith(".png") else "image/jpeg"
    return FileResponse(
        path=ruta_archivo, media_type=media_type, headers={"Cache-Control": "no-store"}
    )
