"""Acceso a datos para la colección de parcelas."""

from typing import Any

from pymongo.database import Database


def listar_parcelas(db: Database) -> list[dict[str, Any]]:
    """Obtiene todas las parcelas simuladas ordenadas por código."""
    documentos = db.parcelas.find().sort("codigo", 1)
    resultado = []
    for doc in documentos:
        resultado.append(
            {
                "id": str(doc["_id"]),
                "codigo": doc["codigo"],
                "nombre": doc["nombre"],
                "ubicacion": doc.get("ubicacion", "Escenario simulado"),
                "simulada": doc.get("simulada", True),
            }
        )
    return resultado
