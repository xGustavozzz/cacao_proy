"""Acceso a datos para la colección de observaciones."""

from datetime import datetime
from typing import Any, Optional

from bson import ObjectId
from pymongo.database import Database


def obtener_parcela_por_id(db: Database, parcela_id: ObjectId) -> Optional[dict[str, Any]]:
    """Busca una parcela por su ObjectId."""
    return db.parcelas.find_one({"_id": parcela_id})


def crear_observacion(
    db: Database,
    parcela_doc: dict[str, Any],
    fecha_utc: datetime,
    notas: str,
    nombre_imagen: str,
    imagen_meta: dict[str, Any],
    resultado_meta: dict[str, Any],
) -> dict[str, Any]:
    """Inserta una nueva observación y retorna la representación pública."""
    nuevo_id = ObjectId()
    imagen_url = f"/api/imagenes/{nombre_imagen}"

    documento = {
        "_id": nuevo_id,
        "parcela_id": parcela_doc["_id"],
        "fecha": fecha_utc,
        "notas": notas,
        "nombre_imagen": nombre_imagen,
        "imagen_url": imagen_url,
        "imagen": imagen_meta,
        "resultado": resultado_meta,
    }

    db.observaciones.insert_one(documento)

    return {
        "id": str(nuevo_id),
        "parcela": {
            "id": str(parcela_doc["_id"]),
            "codigo": parcela_doc["codigo"],
            "nombre": parcela_doc["nombre"],
        },
        "fecha": fecha_utc,
        "notas": notas,
        "imagen_url": imagen_url,
        "imagen": imagen_meta,
        "resultado": resultado_meta,
    }


def verificar_imagen_en_observaciones(db: Database, nombre_imagen: str) -> bool:
    """Comprueba si un nombre de imagen pertenece a alguna observación registrada."""
    return db.observaciones.find_one({"nombre_imagen": nombre_imagen}) is not None
