"""Acceso a datos para la colección de observaciones."""

from datetime import datetime
from typing import Any, Optional

from bson import ObjectId
from pymongo.database import Database

from app.platform.store import insert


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
    autor: dict | None = None,
    fecha_captura: datetime | None = None,
    caso_id: ObjectId | None = None,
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
        "autor": {"id": str(autor["_id"]), "nombre": autor["nombre"]} if autor else None,
        "fecha_captura": fecha_captura,
        "caso_id": caso_id,
    }

    if autor:
        insert(db, "observaciones", documento, autor, "observacion.registrada")
    else:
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
        "autor": documento["autor"],
        "fecha_captura": fecha_captura,
    }


def obtener_observacion_por_id(
    db: Database,
    observacion_id: ObjectId,
) -> Optional[dict[str, Any]]:
    """Recupera el detalle de una observación resolviendo los datos de su parcela."""
    doc = db.observaciones.find_one({"_id": observacion_id})
    if not doc:
        return None

    case_id = doc.get("caso_id")
    if not case_id:
        initial_case = db.casos.find_one({"observacion_inicial_id": doc["_id"]}, {"_id": 1})
        if isinstance(initial_case, dict):
            case_id = initial_case["_id"]

    parcela = db.parcelas.find_one({"_id": doc["parcela_id"]})
    parcela_resumen = {
        "id": str(doc["parcela_id"]),
        "codigo": parcela["codigo"] if parcela else "DESCONOCIDO",
        "nombre": parcela["nombre"] if parcela else "Parcela no encontrada",
    }

    return {
        "id": str(doc["_id"]),
        "parcela": parcela_resumen,
        "fecha": doc["fecha"],
        "notas": doc.get("notas", ""),
        "imagen_url": doc["imagen_url"],
        "imagen": doc["imagen"],
        "resultado": doc["resultado"],
        "caso_id": str(case_id) if case_id else None,
        "autor": doc.get("autor"),
        "fecha_captura": doc.get("fecha_captura"),
    }


def listar_observaciones(
    db: Database,
    parcela_oid: Optional[ObjectId] = None,
    fecha_inicio: Optional[datetime] = None,
    fecha_fin: Optional[datetime] = None,
    skip: int = 0,
    limit: int = 20,
    autorizado: dict | None = None,
) -> tuple[list[dict[str, Any]], int]:
    """Consulta observaciones con filtros, paginación y orden descendente estable."""
    filtro: dict[str, Any] = {}
    if parcela_oid:
        filtro["parcela_id"] = parcela_oid
    if autorizado:
        filtro = {"$and": [filtro, autorizado]}

    if fecha_inicio and fecha_fin:
        filtro["fecha"] = {"$gte": fecha_inicio, "$lt": fecha_fin}
    elif fecha_inicio:
        filtro["fecha"] = {"$gte": fecha_inicio}
    elif fecha_fin:
        filtro["fecha"] = {"$lt": fecha_fin}

    total = db.observaciones.count_documents(filtro)
    cursor = (
        db.observaciones.find(filtro).sort([("fecha", -1), ("_id", -1)]).skip(skip).limit(limit)
    )
    docs = list(cursor)

    if not docs:
        return [], total

    # Obtener parcelas relacionadas en lote para optimizar consultas
    parcela_ids = list({d["parcela_id"] for d in docs if "parcela_id" in d})
    parcelas_map = {p["_id"]: p for p in db.parcelas.find({"_id": {"$in": parcela_ids}})}

    items = []
    for d in docs:
        p = parcelas_map.get(d.get("parcela_id"))
        p_resumen = {
            "id": str(d.get("parcela_id")),
            "codigo": p["codigo"] if p else "DESCONOCIDO",
            "nombre": p["nombre"] if p else "Parcela no encontrada",
        }
        items.append(
            {
                "id": str(d["_id"]),
                "parcela": p_resumen,
                "fecha": d["fecha"],
                "notas": d.get("notas", ""),
                "imagen_url": d["imagen_url"],
                "imagen": d["imagen"],
                "resultado": d["resultado"],
                "autor": d.get("autor"),
                "fecha_captura": d.get("fecha_captura"),
            }
        )

    return items, total


def verificar_imagen_en_observaciones(db: Database, nombre_imagen: str) -> bool:
    """Comprueba si un nombre de imagen pertenece a alguna observación registrada."""
    return db.observaciones.find_one({"nombre_imagen": nombre_imagen}) is not None
