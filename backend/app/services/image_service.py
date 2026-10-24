"""Servicio de validación y almacenamiento local de fotografías de cacao."""

import logging
import uuid
from pathlib import Path
from typing import Any

logger = logging.getLogger(__name__)

MAX_FILE_SIZE = 5 * 1024 * 1024  # 5 MiB


class VisionValidationError(ValueError):
    """Error cuando el archivo no cumple con el formato o dimensiones requeridas."""


class VisionUnavailableError(RuntimeError):
    """El componente requerido no puede cargarse; no es un error de la fotografía."""


def analizar_imagen(image_bytes: bytes) -> dict[str, Any]:
    """Delegar la validación real en visión sin simular éxito si no puede cargarse."""
    try:
        from app.vision import VisionInputError, analyze_image
    except ImportError as exc:
        logger.exception("No se pudo cargar el componente de visión.")
        raise VisionUnavailableError("El componente de análisis no está disponible.") from exc

    try:
        return analyze_image(image_bytes)
    except VisionInputError as exc:
        raise VisionValidationError(str(exc)) from exc


def guardar_imagen(image_bytes: bytes, formato: str, storage_dir: Path) -> tuple[str, Path]:
    """Guarda la imagen con un identificador UUID seguro en el directorio de almacenamiento."""
    storage_dir.mkdir(parents=True, exist_ok=True)
    extension = "jpg" if formato.lower() in ("jpeg", "jpg") else "png"
    nombre_archivo = f"{uuid.uuid4().hex}.{extension}"
    ruta_archivo = storage_dir / nombre_archivo

    with open(ruta_archivo, "wb") as f:
        f.write(image_bytes)

    return nombre_archivo, ruta_archivo


def eliminar_imagen(ruta_archivo: Path) -> None:
    """Elimina el archivo guardado en caso de rollback ante errores de inserción."""
    try:
        if ruta_archivo.exists():
            ruta_archivo.unlink()
            logger.info("Rollback: archivo %s eliminado.", ruta_archivo)
    except OSError as exc:
        logger.warning("No se pudo eliminar el archivo %s durante rollback: %s", ruta_archivo, exc)
