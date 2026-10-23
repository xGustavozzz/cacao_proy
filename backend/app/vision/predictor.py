"""Interfaz de análisis; la inferencia agrícola está pendiente de un modelo real."""

from .preprocesamiento import prepare_image


def analyze_image(image_bytes: bytes) -> dict:
    """Preparar la imagen y devolver el contrato público sin inventar una detección."""
    image, metadata = prepare_image(image_bytes)
    with image:
        # Un futuro modelo consumirá aquí la imagen RGB ya validada y orientada.
        return {
            "imagen": metadata,
            "resultado": {
                "estado": "pendiente_modelo",
                "categoria": None,
                "puntuacion": None,
                "modelo_version": None,
                "mensaje": "Imagen validada. Modelo de detección pendiente de integrar.",
                "orientativo": True,
            },
        }
