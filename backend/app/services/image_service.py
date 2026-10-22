"""Servicio de validación y almacenamiento local de fotografías de cacao."""

import logging
import struct
import uuid
from pathlib import Path
from typing import Any

logger = logging.getLogger(__name__)

MAX_FILE_SIZE = 5 * 1024 * 1024  # 5 MiB
MAX_PIXELS = 20_000_000


class VisionValidationError(ValueError):
    """Error cuando el archivo no cumple con el formato o dimensiones requeridas."""

    pass


def _extraer_dimensiones_fallback(data: bytes) -> tuple[str, int, int]:
    """Valida los números mágicos y dimensiones de archivos JPEG y PNG."""
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        if len(data) >= 24 and data[12:16] == b"IHDR":
            ancho, alto = struct.unpack(">II", data[16:24])
            return "png", ancho, alto
        raise VisionValidationError("Archivo PNG con encabezado o bloque IHDR mal formado.")

    if data.startswith(b"\xff\xd8"):
        offset = 2
        data_len = len(data)
        while offset < data_len - 4:
            if data[offset] != 0xFF:
                offset += 1
                continue
            marker = data[offset : offset + 2]
            if marker in (b"\xff\xd8", b"\xff\xd9"):
                offset += 2
                continue
            length = struct.unpack(">H", data[offset + 2 : offset + 4])[0]
            if marker in (b"\xff\xc0", b"\xff\xc1", b"\xff\xc2"):
                alto, ancho = struct.unpack(">HH", data[offset + 5 : offset + 9])
                return "jpeg", ancho, alto
            offset += 2 + length
        raise VisionValidationError("Archivo JPEG sin bloque de dimensiones válido.")

    raise VisionValidationError("El archivo no es una imagen JPEG o PNG válida.")


def analizar_imagen(image_bytes: bytes) -> dict[str, Any]:
    """Ejecuta app.vision.analyze_image o aplica el fallback para el avance actual."""
    try:
        from app.vision import VisionInputError, analyze_image

        try:
            return analyze_image(image_bytes)
        except VisionInputError as exc:
            raise VisionValidationError(str(exc)) from exc
    except ImportError:
        pass

    # Fallback si Gustavo aún no ha publicado app.vision
    formato, ancho, alto = _extraer_dimensiones_fallback(image_bytes)
    if ancho <= 0 or alto <= 0:
        raise VisionValidationError("Las dimensiones de la imagen deben ser mayores a cero.")
    if ancho * alto > MAX_PIXELS:
        raise VisionValidationError("La imagen excede el límite de 20 millones de píxeles.")

    return {
        "imagen": {"formato": formato, "ancho": ancho, "alto": alto},
        "resultado": {
            "estado": "pendiente_modelo",
            "categoria": None,
            "puntuacion": None,
            "modelo_version": None,
            "mensaje": "Imagen validada. Modelo de detección pendiente de integrar.",
            "orientativo": True,
        },
    }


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
