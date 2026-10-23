"""Rutas para consulta de parcelas demostrativas."""

from fastapi import APIRouter, Depends, HTTPException, status
from pymongo.database import Database
from pymongo.errors import PyMongoError

from app.database import get_db
from app.repositories.parcelas import listar_parcelas
from app.schemas.parcela import ParcelasListResponse

router = APIRouter()


@router.get("/parcelas", response_model=ParcelasListResponse, tags=["Parcelas"])
def get_parcelas(db: Database = Depends(get_db)) -> ParcelasListResponse:
    """Consulta las parcelas simuladas registradas para demostración."""
    try:
        items = listar_parcelas(db)
        return ParcelasListResponse(items=items)
    except PyMongoError:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="La base de datos no está disponible.",
        ) from None
