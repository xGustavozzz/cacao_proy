"""Interfaz de análisis; clasifica solo si hay un checkpoint configurado y cargable."""

import json
import logging
from collections.abc import Callable
from functools import lru_cache
from typing import NamedTuple

from PIL import Image

from app.config import get_settings

from .preprocesamiento import prepare_image

logger = logging.getLogger(__name__)

MENSAJE_PENDIENTE = "Imagen validada. Modelo de detección pendiente de integrar."
MENSAJE_CLASIFICADO = (
    "Resultado orientativo de un modelo experimental (ver docs/entrenamiento-moniliasis.md)."
    " Revisión humana obligatoria: ninguna evaluación interna encontró un umbral de confianza"
    " que elimine el riesgo de falsos negativos."
)


class _ModeloCargado(NamedTuple):
    # predict aisla por completo el uso de torch; analyze_image no lo importa.
    predict: Callable[[Image.Image], tuple[str, float]]
    version: str


def _resultado_pendiente() -> dict:
    return {
        "estado": "pendiente_modelo",
        "categoria": None,
        "puntuacion": None,
        "modelo_version": None,
        "mensaje": MENSAJE_PENDIENTE,
        "orientativo": True,
        "revision_requerida": True,
    }


@lru_cache
def _cargar_modelo() -> "_ModeloCargado | None":
    """Cargar una unica vez el checkpoint configurado; None si no aplica o falla.

    Requiere instalar torch/torchvision (vision/requirements-cpu.lock.txt) en el
    entorno que ejecuta el backend; si no estan presentes, se mantiene
    pendiente_modelo en vez de fallar el arranque de la API.
    """
    settings = get_settings()
    model_path = settings.vision_model_path
    if not model_path:
        return None
    metadata_path = model_path.with_suffix(".json")
    if not model_path.is_file() or not metadata_path.is_file():
        logger.warning("VISION_MODEL_PATH configurado pero el archivo no existe: %s", model_path)
        return None
    try:
        import torch
        from torchvision.models import EfficientNet_B0_Weights, MobileNet_V3_Small_Weights

        metadata = json.loads(metadata_path.read_text(encoding="utf-8"))
        classes: list[str] = metadata["classes"]
        architecture = metadata.get("architecture", "efficientnet_b0")
        if architecture == "efficientnet_b0":
            from torchvision.models import efficientnet_b0 as build

            weights = EfficientNet_B0_Weights.IMAGENET1K_V1
        elif architecture == "mobilenet_v3_small":
            from torchvision.models import mobilenet_v3_small as build

            weights = MobileNet_V3_Small_Weights.IMAGENET1K_V1
        else:
            raise ValueError(f"Arquitectura no soportada: {architecture}")

        model = build(weights=None)
        model.classifier[-1] = torch.nn.Linear(model.classifier[-1].in_features, len(classes))
        state_dict = torch.load(model_path, map_location="cpu", weights_only=True)
        model.load_state_dict(state_dict)
        model.eval()
        transform = weights.transforms()

        def predict(image: "Image.Image") -> tuple[str, float]:
            with torch.inference_mode():
                tensor = transform(image).unsqueeze(0)
                probabilidades = torch.softmax(model(tensor), dim=1)[0]
                indice = int(probabilidades.argmax())
            return classes[indice], float(probabilidades[indice])

        return _ModeloCargado(predict=predict, version=metadata.get("config_name", architecture))
    except Exception:
        logger.exception("No se pudo cargar el modelo de visión; se mantiene pendiente_modelo.")
        return None


def analyze_image(image_bytes: bytes) -> dict:
    """Preparar la imagen y clasificar solo si hay un modelo cargado; nunca inventa detección."""
    image, metadata = prepare_image(image_bytes)
    with image:
        modelo = _cargar_modelo()
        if modelo is None:
            return {"imagen": metadata, "resultado": _resultado_pendiente()}

        categoria, puntuacion = modelo.predict(image)
        return {
            "imagen": metadata,
            "resultado": {
                "estado": "clasificado",
                "categoria": categoria,
                "puntuacion": puntuacion,
                "modelo_version": modelo.version,
                "mensaje": MENSAJE_CLASIFICADO,
                "orientativo": True,
                "revision_requerida": True,
            },
        }
