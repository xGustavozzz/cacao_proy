"""Persistencia versionada y outbox de auditoría compatible con MongoDB standalone."""

import logging
from datetime import UTC, datetime

from bson import ObjectId
from fastapi import HTTPException
from pymongo.errors import PyMongoError

COLLECTIONS = ("usuarios", "fincas", "parcelas", "observaciones", "casos", "revisiones")
logger = logging.getLogger(__name__)


def now():
    return datetime.now(UTC)


def oid(value):
    if not ObjectId.is_valid(value):
        raise HTTPException(422, "Identificador inválido.")
    return ObjectId(value)


def public(document):
    """Lista explícita de campos públicos; nunca volcar documentos de usuario/sesión."""
    fields = (
        "nombre",
        "email",
        "rol",
        "activo",
        "codigo",
        "ubicacion",
        "simulada",
        "version",
        "creado_en",
        "actualizado_en",
        "descripcion",
        "finca_id",
        "finca_ids",
    )
    result = {key: document[key] for key in fields if key in document}
    result["id"] = str(document["_id"])
    for key in ("finca_id",):
        if result.get(key) is not None:
            result[key] = str(result[key])
    if "finca_ids" in result:
        result["finca_ids"] = [str(value) for value in result["finca_ids"]]
    result.setdefault("version", 1)
    result.setdefault("activo", True)
    return result


def event(actor, action, collection, identifier, fields=()):
    return {
        "_id": ObjectId(),
        "actor_id": actor["_id"],
        "actor_nombre": actor["nombre"],
        "accion": action,
        "coleccion": collection,
        "entidad_id": identifier,
        "fecha": now(),
        "campos": list(fields),
    }


def publish(db, collection, identifier, events):
    """Tras éxito del journal, quitar solo ese evento; una caída conserva el resto."""
    for item in events:
        try:
            db.auditoria.update_one({"_id": item["_id"]}, {"$setOnInsert": item}, upsert=True)
            getattr(db, collection).update_one(
                {"_id": identifier}, {"$pull": {"_audit_outbox": {"_id": item["_id"]}}}
            )
        except PyMongoError:
            logger.warning("Auditoría pendiente de reconciliar en %s", collection)
            break


def reconcile(db, limit=100):
    from app.platform.followup import project_reviews

    for name in COLLECTIONS:
        for document in getattr(db, name).find({"_audit_outbox.0": {"$exists": True}}).limit(limit):
            publish(db, name, document["_id"], document["_audit_outbox"])
    for document in db.casos.find({"_review_outbox.0": {"$exists": True}}).limit(limit):
        project_reviews(db, document)


def insert(db, collection, document, actor, action):
    identifier = document.setdefault("_id", ObjectId())
    document.setdefault("version", 1)
    document.setdefault("creado_en", now())
    item = event(actor, action, collection, identifier)
    document["_audit_outbox"] = [item]
    getattr(db, collection).insert_one(document)
    publish(db, collection, identifier, [item])
    return document


def update(db, collection, previous, changes, actor, action, version, pushes=None, unsets=None):
    """`unsets` borra campos de verdad; un `None` en `changes` los dejaría presentes.

    Lo necesita la geometría: el filtro natural es `{"geometria": {"$exists": true}}`
    y un `null` almacenado lo rompería, además de engordar el índice 2dsphere.
    """
    if previous.get("version", 1) != version:
        raise HTTPException(409, "El registro cambió. Recarga antes de guardar.")
    if len(previous.get("_audit_outbox", [])) >= 32:
        raise HTTPException(503, "Hay auditoría pendiente. Reconciliar antes de continuar.")
    unsets = unsets or {}
    item = event(actor, action, collection, previous["_id"], [*changes, *unsets])
    changes = {**changes, "actualizado_en": now(), "version": version + 1}
    expected = {"_id": previous["_id"]}
    expected["version"] = previous["version"] if "version" in previous else {"$exists": False}
    operations = {"$set": changes, "$push": {"_audit_outbox": item, **(pushes or {})}}
    if unsets:
        operations["$unset"] = unsets
    result = getattr(db, collection).update_one(expected, operations)
    if result.matched_count != 1:
        raise HTTPException(409, "Otro usuario modificó el registro. Recarga la página.")
    publish(db, collection, previous["_id"], [item])
    return {key: value for key, value in {**previous, **changes}.items() if key not in unsets}
