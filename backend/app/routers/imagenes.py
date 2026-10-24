"""Rutas para servir fotografías de observaciones almacenadas de forma segura."""

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.responses import FileResponse

from app.config import Settings, get_settings

router = APIRouter()


@router.get("/imagenes/{nombre}", tags=["Imágenes"])
def obtener_imagen(
    nombre: str,
    settings: Settings = Depends(get_settings),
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

    media_type = "image/png" if nombre.lower().endswith(".png") else "image/jpeg"
    return FileResponse(path=ruta_archivo, media_type=media_type)
