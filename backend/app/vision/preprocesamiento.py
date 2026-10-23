"""Validación y preparación de imágenes, sin inferencia ni acceso al disco."""

import warnings
from collections.abc import Iterator
from contextlib import contextmanager
from io import BytesIO
from typing import Literal, TypedDict

from PIL import Image, ImageOps

from .errors import VisionInputError

MAX_IMAGE_BYTES = 5 * 1024 * 1024
MAX_IMAGE_PIXELS = 20_000_000
INVALID_IMAGE_MESSAGE = (
    "Se requiere un archivo JPEG o PNG válido; el contenido es inválido, corrupto o incompleto."
)


class ImageMetadata(TypedDict):
    formato: Literal["jpeg", "png"]
    ancho: int
    alto: int


def _verify_png_end(image_bytes: bytes) -> None:
    """Exigir IEND completo: verify() de Pillow no comprueba el CRC de ese bloque."""
    offset = 8  # Firma PNG; Pillow ya ha identificado el formato real.
    while offset + 12 <= len(image_bytes):
        length = int.from_bytes(image_bytes[offset : offset + 4], "big")
        end = offset + 12 + length
        if end > len(image_bytes):
            break
        if image_bytes[offset + 4 : offset + 8] == b"IEND":
            # IEND tiene datos vacíos y un CRC fijo. Se permiten bytes posteriores.
            if length == 0 and image_bytes[offset + 8 : end] == b"\xaeB`\x82":
                return
            break
        offset = end
    raise VisionInputError(INVALID_IMAGE_MESSAGE)


@contextmanager
def _open_validated_image(image_bytes: bytes) -> Iterator[tuple[Image.Image, ImageMetadata]]:
    """Mantener abierta una imagen verificada solo mientras la utiliza el llamador."""
    if not isinstance(image_bytes, bytes):
        raise VisionInputError("La imagen debe enviarse como bytes.")
    if not image_bytes:
        raise VisionInputError("El archivo de imagen está vacío.")
    if len(image_bytes) > MAX_IMAGE_BYTES:
        raise VisionInputError("La imagen supera el límite de 5 MiB.")

    try:
        with warnings.catch_warnings():
            warnings.simplefilter("error", Image.DecompressionBombWarning)
            with (
                BytesIO(image_bytes) as buffer,
                Image.open(buffer, formats=("JPEG", "PNG")) as image,
            ):
                width, height = image.size
                if width * height > MAX_IMAGE_PIXELS:
                    raise VisionInputError(
                        f"La imagen supera el límite de {MAX_IMAGE_PIXELS:,} píxeles."
                    )
                image_format: Literal["jpeg", "png"] = "jpeg" if image.format == "JPEG" else "png"
                image.verify()

            if image_format == "png":
                _verify_png_end(image_bytes)

            # verify() no decodifica los píxeles. Reabrir y cargar detecta otros daños.
            with (
                BytesIO(image_bytes) as buffer,
                Image.open(buffer, formats=("JPEG", "PNG")) as image,
            ):
                image.load()
                yield image, {"formato": image_format, "ancho": width, "alto": height}
    except VisionInputError:
        raise
    except (Image.DecompressionBombError, Image.DecompressionBombWarning):
        raise VisionInputError("La imagen excede el límite seguro de píxeles.") from None
    except (OSError, SyntaxError, ValueError):
        raise VisionInputError(INVALID_IMAGE_MESSAGE) from None


def validate_image(image_bytes: bytes) -> ImageMetadata:
    """Validar y decodificar JPEG/PNG; devolver dimensiones originales, sin orientar."""
    with _open_validated_image(image_bytes) as (_, metadata):
        return metadata


def _to_rgb(image: Image.Image) -> Image.Image:
    """Componer transparencias sobre blanco y entregar una imagen RGB independiente."""
    if "A" not in image.getbands() and "transparency" not in image.info:
        return image.convert("RGB")
    with image.convert("RGBA") as rgba, rgba.getchannel("A") as alpha:
        rgb = Image.new("RGB", image.size, (255, 255, 255))
        rgb.paste(rgba, mask=alpha)
        return rgb


def prepare_image(image_bytes: bytes) -> tuple[Image.Image, ImageMetadata]:
    """Validar, orientar con EXIF y preparar RGB sin redimensionar.

    El llamador debe cerrar la imagen devuelta. Sus dimensiones ya incluyen la
    orientación corregida; el formato sigue identificando el archivo de origen.
    """
    with _open_validated_image(image_bytes) as (image, metadata):
        with ImageOps.exif_transpose(image) as oriented:
            rgb = _to_rgb(oriented)
        return rgb, {"formato": metadata["formato"], "ancho": rgb.width, "alto": rgb.height}
