"""Casos identificados, revisiones humanas y agregados operativos autorizados."""

import logging
from datetime import UTC, date, datetime, time, timedelta
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import Field
from pymongo.errors import PyMongoError

from app.database import get_db
from app.platform.schemas import Input
from app.platform.security import administrator, current_user, observation_scope, parcel
from app.platform.store import insert, now, oid, update

router = APIRouter(tags=["Seguimiento"])
logger = logging.getLogger(__name__)
STATES = Literal["abierto", "en_revision", "en_seguimiento", "cerrado"]


def periodo(fecha_desde, fecha_hasta):
    """Validar un rango de fechas y devolver (inicio, fin, intervalo de consulta).

    Compartido con el geovisor: si el mapa y el dashboard interpretaran los
    mismos parámetros de forma distinta, dos pantallas del mismo sistema darían
    cifras distintas para el mismo período.
    """
    end = fecha_hasta or now().date()
    start = fecha_desde or end - timedelta(days=29)
    if start > end or (end - start).days > 365 or end > now().date():
        raise HTTPException(422, "Selecciona un período de hasta 366 días, en orden cronológico.")
    interval = {
        "$gte": datetime.combine(start, time.min, UTC),
        "$lt": datetime.combine(end + timedelta(days=1), time.min, UTC),
    }
    return start, end, interval


class CaseInput(Input):
    observacion_id: str
    planta_codigo: str = Field(min_length=1, max_length=64, pattern=r"^[A-Za-z0-9_-]+$")
    mazorca_codigo: str = Field(min_length=1, max_length=64, pattern=r"^[A-Za-z0-9_-]+$")
    descripcion: str = Field(default="", max_length=1000)
    responsable_id: str | None = None


class ReviewInput(Input):
    version: int = Field(ge=1)
    observacion_id: str
    valoracion: Literal["sin_sintomas_visibles", "sintomas_compatibles", "requiere_inspeccion"]
    notas: str = Field(min_length=10, max_length=2000)
    estado: Literal["en_revision", "en_seguimiento", "cerrado"]
    proxima_revision: datetime | None = None
    motivo_cierre: str = Field(default="", max_length=1000)


class ReopenInput(Input):
    version: int = Field(ge=1)
    motivo: str = Field(min_length=10, max_length=1000)


class AssignInput(Input):
    version: int = Field(ge=1)
    responsable_id: str


def get_case(db, identifier, user):
    document = db.casos.find_one({"_id": oid(identifier), **observation_scope(db, user)})
    if not document:
        raise HTTPException(404, "Caso no encontrado.")
    return document


def case_public(document):
    fields = (
        "planta_codigo",
        "mazorca_codigo",
        "descripcion",
        "estado",
        "version",
        "creado_en",
        "actualizado_en",
        "proxima_revision",
        "motivo_cierre",
        "ultima_revision",
    )
    result = {key: document.get(key) for key in fields}
    for key in ("parcela_id", "observacion_inicial_id", "responsable_id", "creador_id"):
        result[key] = str(document[key]) if document.get(key) else None
    result["id"] = str(document["_id"])
    return result


def technician(db, identifier, farm_id):
    document = db.usuarios.find_one(
        {"_id": oid(identifier), "rol": "tecnico", "activo": True, "finca_ids": farm_id}
    )
    if not document:
        raise HTTPException(422, "El responsable debe ser un técnico activo asignado a la finca.")
    return document["_id"]


def reviewer(document, user):
    if user["rol"] != "tecnico":
        raise HTTPException(403, "La revisión corresponde al técnico de campo.")
    if document.get("responsable_id") not in (None, user["_id"]):
        raise HTTPException(403, "Este caso tiene otro técnico responsable.")


def project_reviews(db, document):
    for review in document.get("_review_outbox", []):
        try:
            db.revisiones.update_one({"_id": review["_id"]}, {"$setOnInsert": review}, upsert=True)
            db.casos.update_one(
                {"_id": document["_id"]}, {"$pull": {"_review_outbox": {"_id": review["_id"]}}}
            )
        except PyMongoError:
            logger.warning("Revisión pendiente de reconciliar")
            break


def configure(db):
    db.casos.create_index(
        [("parcela_id", 1), ("planta_codigo", 1), ("mazorca_codigo", 1)],
        unique=True,
        name="caso_unidad_unico",
    )
    db.casos.create_index(
        "observacion_inicial_id", unique=True, name="caso_evidencia_inicial_unica"
    )
    db.casos.create_index([("parcela_id", 1), ("estado", 1), ("proxima_revision", 1)])
    db.revisiones.create_index([("caso_id", 1), ("fecha", -1)])
    db.observaciones.create_index([("caso_id", 1), ("fecha", -1)])


@router.get("/equipo")
def team(parcela_id: str, user=Depends(current_user), db=Depends(get_db)):
    plot = parcel(db, parcela_id, user)
    people = (
        []
        if not plot.get("finca_id")
        else list(
            db.usuarios.find(
                {"rol": "tecnico", "activo": True, "finca_ids": plot["finca_id"]},
                {"_id": 1, "nombre": 1},
            ).limit(100)
        )
    )
    return {"items": [{"id": str(person["_id"]), "nombre": person["nombre"]} for person in people]}


@router.post("/casos", status_code=201)
def create_case(body: CaseInput, user=Depends(current_user), db=Depends(get_db)):
    observation = db.observaciones.find_one({"_id": oid(body.observacion_id)})
    if not observation:
        raise HTTPException(404, "Observación no encontrada.")
    plot = parcel(db, str(observation["parcela_id"]), user, writing=True)
    if observation.get("caso_id"):
        raise HTTPException(409, "La observación ya pertenece a un caso.")
    if not plot.get("finca_id"):
        raise HTTPException(
            409, "La parcela histórica necesita una finca antes de abrir seguimiento."
        )
    responsible = (
        technician(db, body.responsable_id, plot["finca_id"]) if body.responsable_id else None
    )
    document = {
        "parcela_id": plot["_id"],
        "observacion_inicial_id": observation["_id"],
        "planta_codigo": body.planta_codigo.upper(),
        "mazorca_codigo": body.mazorca_codigo.upper(),
        "descripcion": body.descripcion,
        "estado": "abierto",
        "responsable_id": responsible,
        "creador_id": user["_id"],
        "proxima_revision": None,
        "motivo_cierre": None,
    }
    return case_public(insert(db, "casos", document, user, "caso.abierto"))


@router.get("/casos")
def list_cases(
    estado: STATES | None = None,
    parcela_id: str | None = None,
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    user=Depends(current_user),
    db=Depends(get_db),
):
    query = observation_scope(db, user)
    if parcela_id:
        parcel(db, parcela_id, user)
        query["parcela_id"] = oid(parcela_id)
    if estado:
        query["estado"] = estado
    items = (
        db.casos.find(query)
        .sort([("creado_en", -1), ("_id", -1)])
        .skip((page - 1) * page_size)
        .limit(page_size)
    )
    return {
        "items": [case_public(d) for d in items],
        "total": db.casos.count_documents(query),
        "page": page,
        "page_size": page_size,
    }


@router.get("/casos/{identifier}")
def detail(
    identifier: str,
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    user=Depends(current_user),
    db=Depends(get_db),
):
    document = get_case(db, identifier, user)
    project_reviews(db, document)
    query = {"caso_id": document["_id"]}
    reviews = list(
        db.revisiones.find(query)
        .sort([("fecha", -1), ("_id", -1)])
        .skip((page - 1) * page_size)
        .limit(page_size)
    )
    records = []
    for review in reviews:
        record = {
            key: review[key]
            for key in (
                "fecha",
                "autor",
                "valoracion",
                "notas",
                "estado",
                "proxima_revision",
                "motivo_cierre",
                "analisis",
            )
        }
        record["id"] = str(review["_id"])
        record["observacion_id"] = str(review["observacion_id"])
        records.append(record)
    return {
        **case_public(document),
        "revisiones": records,
        "revisiones_total": db.revisiones.count_documents(query),
        "page": page,
        "proyeccion_pendiente": bool(
            db.casos.find_one({"_id": document["_id"]}).get("_review_outbox")
        ),
    }


@router.get("/casos/{identifier}/observaciones")
def evidence(
    identifier: str,
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    user=Depends(current_user),
    db=Depends(get_db),
):
    document = get_case(db, identifier, user)
    query = {"$or": [{"_id": document["observacion_inicial_id"]}, {"caso_id": document["_id"]}]}
    records = (
        db.observaciones.find(query)
        .sort([("fecha", -1), ("_id", -1)])
        .skip((page - 1) * page_size)
        .limit(page_size)
    )
    return {
        "items": [
            {
                "id": str(d["_id"]),
                "fecha": d["fecha"],
                "notas": d.get("notas", ""),
                "imagen_url": d["imagen_url"],
            }
            for d in records
        ],
        "total": db.observaciones.count_documents(query),
        "page": page,
        "page_size": page_size,
    }


@router.post("/casos/{identifier}/revisiones", status_code=201)
def review(identifier: str, body: ReviewInput, user=Depends(current_user), db=Depends(get_db)):
    document = get_case(db, identifier, user)
    reviewer(document, user)
    if document["estado"] == "cerrado":
        raise HTTPException(409, "Reabre el caso con motivo antes de revisarlo.")
    if len(document.get("_review_outbox", [])) >= 32:
        raise HTTPException(503, "Hay revisiones pendientes de reconciliar.")
    observation = db.observaciones.find_one({"_id": oid(body.observacion_id)})
    if not observation or not (
        observation["_id"] == document["observacion_inicial_id"]
        or observation.get("caso_id") == document["_id"]
    ):
        raise HTTPException(422, "La evidencia no pertenece a este caso.")
    if body.estado == "en_seguimiento" and (
        not body.proxima_revision
        or body.proxima_revision.tzinfo is None
        or body.proxima_revision <= now()
    ):
        raise HTTPException(
            422, "Seguimiento requiere una próxima revisión futura con zona horaria."
        )
    if body.estado == "cerrado" and len(body.motivo_cierre) < 10:
        raise HTTPException(422, "Documenta el motivo de cierre (mínimo 10 caracteres).")
    if body.estado != "en_seguimiento" and body.proxima_revision:
        raise HTTPException(422, "La próxima revisión corresponde al estado en seguimiento.")
    from bson import ObjectId

    record = {
        **body.model_dump(exclude={"version"}),
        "_id": ObjectId(),
        "caso_id": document["_id"],
        "observacion_id": observation["_id"],
        "fecha": now(),
        "autor": {"id": str(user["_id"]), "nombre": user["nombre"]},
        "analisis": observation["resultado"],
    }
    changes = {
        "estado": body.estado,
        "responsable_id": user["_id"],
        "proxima_revision": body.proxima_revision,
        "motivo_cierre": body.motivo_cierre if body.estado == "cerrado" else None,
        "ultima_revision": {
            "id": str(record["_id"]),
            "valoracion": body.valoracion,
            "fecha": record["fecha"],
            "autor": record["autor"],
        },
    }
    updated = update(
        db,
        "casos",
        document,
        changes,
        user,
        "caso.revisado",
        body.version,
        pushes={"_review_outbox": record},
    )
    project_reviews(db, {**updated, "_review_outbox": [record]})
    return case_public(updated)


@router.post("/casos/{identifier}/reabrir")
def reopen(identifier: str, body: ReopenInput, user=Depends(current_user), db=Depends(get_db)):
    document = get_case(db, identifier, user)
    reviewer(document, user)
    if document["estado"] != "cerrado":
        raise HTTPException(409, "El caso ya está abierto.")
    return case_public(
        update(
            db,
            "casos",
            document,
            {
                "estado": "en_revision",
                "motivo_reapertura": body.motivo,
                "motivo_cierre": None,
                "responsable_id": user["_id"],
            },
            user,
            "caso.reabierto",
            body.version,
        )
    )


@router.patch("/casos/{identifier}/responsable")
def assign(identifier: str, body: AssignInput, user=Depends(administrator), db=Depends(get_db)):
    document = get_case(db, identifier, user)
    plot = parcel(db, str(document["parcela_id"]), user)
    if not plot.get("finca_id"):
        raise HTTPException(
            409, "La parcela histórica necesita una finca antes de asignar un responsable."
        )
    responsible = technician(db, body.responsable_id, plot["finca_id"])
    return case_public(
        update(
            db,
            "casos",
            document,
            {"responsable_id": responsible},
            user,
            "caso.asignado",
            body.version,
        )
    )


@router.get("/dashboard")
def dashboard(
    fecha_desde: date | None = None,
    fecha_hasta: date | None = None,
    user=Depends(current_user),
    db=Depends(get_db),
):
    start, end, interval = periodo(fecha_desde, fecha_hasta)
    authorized = observation_scope(db, user)
    query = {**authorized, "fecha": interval}
    observations = db.observaciones.count_documents(query)
    active = {**authorized, "estado": {"$ne": "cerrado"}}
    days = list(
        db.observaciones.aggregate(
            [
                {"$match": query},
                {
                    "$group": {
                        "_id": {
                            "$dateToString": {
                                "format": "%Y-%m-%d",
                                "date": "$fecha",
                                "timezone": "UTC",
                            }
                        },
                        "total": {"$sum": 1},
                    }
                },
                {"$sort": {"_id": 1}},
            ]
        )
    )
    plots = list(
        db.observaciones.aggregate(
            [
                {"$match": query},
                {"$group": {"_id": "$parcela_id", "total": {"$sum": 1}}},
                {"$sort": {"total": -1, "_id": 1}},
                {"$limit": 20},
            ]
        )
    )
    return {
        "periodo": {"desde": start, "hasta": end, "zona": "UTC"},
        "observaciones": observations,
        "analisis_pendientes": db.observaciones.count_documents(
            {**query, "resultado.estado": "pendiente_modelo"}
        ),
        "casos_en_periodo": db.casos.count_documents({**authorized, "creado_en": interval}),
        "casos_abiertos_actuales": db.casos.count_documents(active),
        "revisiones_vencidas_actuales": db.casos.count_documents(
            {**active, "proxima_revision": {"$lt": now()}}
        ),
        "por_dia": [{"fecha": row["_id"], "total": row["total"]} for row in days],
        "por_parcela": [{"parcela_id": str(row["_id"]), "total": row["total"]} for row in plots],
        "nota": "Conteos de registros; no representan incidencia, prevalencia ni área afectada.",
    }
