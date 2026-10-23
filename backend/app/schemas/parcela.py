"""Esquemas Pydantic para parcelas simuladas."""

from pydantic import BaseModel, ConfigDict


class ParcelaItem(BaseModel):
    id: str
    codigo: str
    nombre: str
    ubicacion: str
    simulada: bool = True

    model_config = ConfigDict(from_attributes=True)


class ParcelasListResponse(BaseModel):
    items: list[ParcelaItem]
