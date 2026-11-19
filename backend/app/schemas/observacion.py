"""Esquemas Pydantic para el recurso de observaciones."""

from datetime import datetime
from typing import Optional

from pydantic import BaseModel, ConfigDict, Field


class ImagenMetadata(BaseModel):
    formato: str
    ancho: int
    alto: int

    model_config = ConfigDict(from_attributes=True)


class ResultadoDiagnostico(BaseModel):
    estado: str = "pendiente_modelo"
    categoria: Optional[str] = None
    puntuacion: Optional[float] = None
    modelo_version: Optional[str] = None
    mensaje: str = "Imagen validada. Modelo de detección pendiente de integrar."
    orientativo: bool = True
    # Siempre True por ahora: ninguna evaluacion interna encontro un umbral de
    # confianza que elimine el riesgo de falsos negativos (docs/entrenamiento-
    # moniliasis.md). No mostrar ninguna categoria sin revision humana.
    revision_requerida: bool = True

    model_config = ConfigDict(from_attributes=True)


class ParcelaResumen(BaseModel):
    id: str
    codigo: str
    nombre: str

    model_config = ConfigDict(from_attributes=True)


class ObservacionResponse(BaseModel):
    id: str
    parcela: ParcelaResumen
    fecha: datetime
    notas: str = Field(default="", max_length=1000)
    imagen_url: str
    imagen: ImagenMetadata
    resultado: ResultadoDiagnostico
    autor: dict[str, str] | None = None
    fecha_captura: datetime | None = None
    caso_id: str | None = None

    model_config = ConfigDict(from_attributes=True)


class ObservacionesListResponse(BaseModel):
    items: list[ObservacionResponse]
    total: int
    page: int
    page_size: int

    model_config = ConfigDict(from_attributes=True)
