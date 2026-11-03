"""Sesiones revocables, contraseñas scrypt, CSRF y autorización territorial."""

import base64
import hashlib
import hmac
import secrets
from datetime import timedelta

from fastapi import Depends, HTTPException, Request

from app.config import get_settings
from app.database import get_db
from app.platform.store import now, oid

COOKIE = "cacao_session"


def password_hash(password, salt=None):
    salt = salt or secrets.token_bytes(32)
    digest = hashlib.scrypt(
        password.encode(), salt=salt, n=131072, r=8, p=1, maxmem=256 * 1024 * 1024, dklen=32
    )
    return "scrypt$" + base64.b64encode(salt + digest).decode()


def password_matches(password, encoded):
    try:
        if not encoded.startswith("scrypt$"):
            return False
        raw = base64.b64decode(encoded.split("$", 1)[1], validate=True)
        if len(raw) != 64:
            return False
        return hmac.compare_digest(password_hash(password, raw[:32]), encoded)
    except (ValueError, TypeError):
        return False


def token_hash(token):
    return hashlib.sha256(token.encode()).hexdigest()


DUMMY_PASSWORD_HASH = password_hash("cuenta inexistente", b"0" * 32)


def check_origin(request, settings):
    origin = request.headers.get("origin")
    if origin and origin not in settings.allowed_origins:
        raise HTTPException(403, "Origen de la solicitud no permitido.")


def current_user(request: Request, db=Depends(get_db), settings=Depends(get_settings)):
    token = request.cookies.get(COOKIE)
    if not token or len(token) > 256:
        raise HTTPException(401, "Inicia sesión para continuar.")
    session = db.sesiones.find_one({"_id": token_hash(token)})
    if not session or session["expira_en"] <= now() or session.get("revocada"):
        raise HTTPException(401, "La sesión terminó. Inicia sesión nuevamente.")
    user = db.usuarios.find_one({"_id": session["usuario_id"], "activo": True})
    if not user or user.get("auth_version", 1) != session["auth_version"]:
        raise HTTPException(401, "La sesión ya no es válida.")
    if request.method not in ("GET", "HEAD", "OPTIONS"):
        check_origin(request, settings)
        supplied = request.headers.get("X-CSRF-Token", "")
        if not hmac.compare_digest(supplied, session["csrf_token"]):
            raise HTTPException(403, "La verificación de la sesión falló. Recarga la página.")
    request.state.session = session
    return user


def administrator(user=Depends(current_user)):
    if user["rol"] != "administrador":
        raise HTTPException(403, "Esta operación requiere rol administrador.")
    return user


def scope(user):
    return (
        {} if user["rol"] == "administrador" else {"finca_id": {"$in": user.get("finca_ids", [])}}
    )


def parcel(db, identifier, user, writing=False):
    document = db.parcelas.find_one({"_id": oid(identifier), **scope(user)})
    if not document:
        raise HTTPException(404, "Parcela no encontrada.")
    if writing:
        if not document.get("activo", True):
            raise HTTPException(409, "La parcela está inactiva.")
        if document.get("finca_id"):
            farm = db.fincas.find_one({"_id": document["finca_id"]})
            if not farm or not farm.get("activo", True):
                raise HTTPException(409, "La finca no está disponible para nuevos registros.")
    return document


def permitted_parcel_ids(db, user):
    if user["rol"] == "administrador":
        return None
    return [document["_id"] for document in db.parcelas.find(scope(user), {"_id": 1})]


def observation_scope(db, user):
    identifiers = permitted_parcel_ids(db, user)
    return {} if identifiers is None else {"parcela_id": {"$in": identifiers}}


def create_session(db, user, settings):
    token = secrets.token_urlsafe(32)
    session = {
        "_id": token_hash(token),
        "usuario_id": user["_id"],
        "csrf_token": secrets.token_urlsafe(32),
        "auth_version": user.get("auth_version", 1),
        "expira_en": now() + timedelta(hours=8),
    }
    db.sesiones.insert_one(session)
    return token, session
