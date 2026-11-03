"""Esquemas Pydantic para parcelas simuladas."""

from pydantic import BaseModel, ConfigDict


class ParcelaItem(BaseModel):
    id: str
    codigo: str
    nombre: str
    ubicacion: str
    simulada: bool = True
    finca_id: str | None = None
    activo: bool = True
    version: int = 1
    descripcion: str = ""

    model_config = ConfigDict(from_attributes=True)


class ParcelasListResponse(BaseModel):
    items: list[ParcelaItem]
