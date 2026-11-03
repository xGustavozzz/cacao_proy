"""Acceso a datos para la colección de parcelas."""

from typing import Any

from pymongo.database import Database


def listar_parcelas(db: Database, filtro=None) -> list[dict[str, Any]]:
    """Obtiene todas las parcelas simuladas ordenadas por código."""
    documentos = db.parcelas.find(filtro or {}).sort("codigo", 1)
    resultado = []
    for doc in documentos:
        resultado.append(
            {
                "id": str(doc["_id"]),
                "codigo": doc["codigo"],
                "nombre": doc["nombre"],
                "descripcion": doc.get("descripcion", ""),
                "ubicacion": doc.get("ubicacion", "Escenario simulado"),
                "simulada": doc.get("simulada", True),
                "finca_id": str(doc["finca_id"]) if doc.get("finca_id") else None,
                "activo": doc.get("activo", True),
                "version": doc.get("version", 1),
            }
        )
    return resultado
