"""API de autenticación y gestión; todos los permisos se aplican en servidor."""

from datetime import timedelta

from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response
from pymongo import ReturnDocument
from pymongo.errors import DuplicateKeyError

from app.config import get_settings
from app.database import get_db
from app.platform.schemas import (
    FarmEdit,
    FarmInput,
    Login,
    NewUser,
    ParcelEdit,
    ParcelInput,
    PasswordChange,
    UserEdit,
)
from app.platform.security import (
    COOKIE,
    administrator,
    check_origin,
    create_session,
    current_user,
    password_hash,
    password_matches,
    token_hash,
)
from app.platform.store import insert, now, oid, public, reconcile, update

router = APIRouter(tags=["Gestión"])


def find(db, collection, identifier):
    document = db[collection].find_one({"_id": oid(identifier)})
    if not document:
        raise HTTPException(404, "Registro no encontrado.")
    return document


def page(db, collection, query, number, size):
    return {
        "items": [
            public(d)
            for d in db[collection]
            .find(query)
            .sort("_id", -1)
            .skip((number - 1) * size)
            .limit(size)
        ],
        "total": db[collection].count_documents(query),
        "page": number,
        "page_size": size,
    }


def farms(db, identifiers):
    identifiers = list(dict.fromkeys(oid(value) for value in identifiers))
    if db.fincas.count_documents({"_id": {"$in": identifiers}}) != len(identifiers):
        raise HTTPException(422, "Una de las fincas asignadas no existe.")
    return identifiers


@router.post("/auth/login")
def login(
    body: Login,
    request: Request,
    response: Response,
    db=Depends(get_db),
    settings=Depends(get_settings),
):
    check_origin(request, settings)
    window = int(now().timestamp()) // 60
    # Cuotas compartidas por los procesos; no confiar en X-Forwarded-For del cliente.
    for key, limit in ((request.client.host if request.client else "local", 30), (body.email, 10)):
        identifier = token_hash(f"{limit}:{window}:{key}")
        query = {"_id": identifier}
        operation = {
            "$inc": {"intentos": 1},
            "$setOnInsert": {"expira_en": now() + timedelta(minutes=2)},
        }
        try:
            entry = db.limites_login.find_one_and_update(
                query, operation, upsert=True, return_document=ReturnDocument.AFTER
            )
        except DuplicateKeyError:
            entry = db.limites_login.find_one_and_update(
                query, {"$inc": {"intentos": 1}}, return_document=ReturnDocument.AFTER
            )
        if entry["intentos"] > limit:
            raise HTTPException(
                429, "Demasiados intentos. Espera un minuto.", headers={"Retry-After": "60"}
            )
    user = db.usuarios.find_one({"email": body.email})
    from app.platform.security import DUMMY_PASSWORD_HASH

    encoded = user["password_hash"] if user else DUMMY_PASSWORD_HASH
    valid = password_matches(body.password, encoded)
    if not valid or not user or not user.get("activo"):
        raise HTTPException(401, "Correo o contraseña incorrectos.")
    token, session = create_session(db, user, settings)
    response.set_cookie(
        COOKIE,
        token,
        httponly=True,
        secure=settings.cookie_secure,
        samesite="lax",
        path="/api",
        max_age=8 * 3600,
    )
    response.headers["Cache-Control"] = "no-store"
    return {"usuario": public(user), "csrf_token": session["csrf_token"]}


@router.get("/auth/me")
def me(request: Request, response: Response, user=Depends(current_user)):
    response.headers["Cache-Control"] = "no-store"
    return {"usuario": public(user), "csrf_token": request.state.session["csrf_token"]}


@router.post("/auth/logout", status_code=204)
def logout(request: Request, response: Response, user=Depends(current_user), db=Depends(get_db)):
    db.sesiones.delete_one({"_id": request.state.session["_id"]})
    response.delete_cookie(COOKIE, path="/api")


@router.post("/auth/password", status_code=204)
def change_password(body: PasswordChange, user=Depends(current_user), db=Depends(get_db)):
    if not password_matches(body.actual, user["password_hash"]):
        raise HTTPException(422, "La contraseña actual no coincide.")
    update(
        db,
        "usuarios",
        user,
        {
            "password_hash": password_hash(body.nueva),
            "auth_version": user.get("auth_version", 1) + 1,
        },
        user,
        "usuario.cambio_password",
        user.get("version", 1),
    )


@router.get("/usuarios")
def users(
    page_number: int = Query(1, alias="page", ge=1),
    page_size: int = Query(20, ge=1, le=100),
    user=Depends(administrator),
    db=Depends(get_db),
):
    return page(db, "usuarios", {}, page_number, page_size)


@router.post("/usuarios", status_code=201)
def create_user(body: NewUser, user=Depends(administrator), db=Depends(get_db)):
    document = body.model_dump(exclude={"password", "finca_ids"})
    document.update(
        password_hash=password_hash(body.password),
        activo=True,
        auth_version=1,
        finca_ids=farms(db, body.finca_ids),
    )
    return public(insert(db, "usuarios", document, user, "usuario.creado"))


@router.patch("/usuarios/{identifier}")
def edit_user(identifier: str, body: UserEdit, user=Depends(administrator), db=Depends(get_db)):
    previous = find(db, "usuarios", identifier)
    if previous["rol"] == "administrador" and (body.rol != "administrador" or not body.activo):
        raise HTTPException(
            409, "Las cuentas administradoras se conservan activas; requieren gestión supervisada."
        )
    changes = body.model_dump(exclude={"version", "finca_ids"})
    changes["finca_ids"] = farms(db, body.finca_ids)
    return public(
        update(db, "usuarios", previous, changes, user, "usuario.actualizado", body.version)
    )


@router.get("/fincas")
def list_farms(
    page_number: int = Query(1, alias="page", ge=1),
    page_size: int = Query(20, ge=1, le=100),
    user=Depends(current_user),
    db=Depends(get_db),
):
    query = {} if user["rol"] == "administrador" else {"_id": {"$in": user.get("finca_ids", [])}}
    return page(db, "fincas", query, page_number, page_size)


@router.post("/fincas", status_code=201)
def create_farm(body: FarmInput, user=Depends(administrator), db=Depends(get_db)):
    return public(
        insert(
            db,
            "fincas",
            {**body.model_dump(), "codigo": body.codigo.upper(), "activo": True},
            user,
            "finca.creada",
        )
    )


@router.patch("/fincas/{identifier}")
def edit_farm(identifier: str, body: FarmEdit, user=Depends(administrator), db=Depends(get_db)):
    previous = find(db, "fincas", identifier)
    changes = body.model_dump(exclude={"version"})
    changes["codigo"] = body.codigo.upper()
    return public(update(db, "fincas", previous, changes, user, "finca.actualizada", body.version))


@router.post("/parcelas", status_code=201)
def create_parcel(body: ParcelInput, user=Depends(administrator), db=Depends(get_db)):
    farm = find(db, "fincas", body.finca_id)
    if not farm.get("activo", True):
        raise HTTPException(409, "La finca está inactiva.")
    document = {
        **body.model_dump(exclude={"finca_id"}),
        "finca_id": farm["_id"],
        "codigo": body.codigo.upper(),
        "activo": True,
        "simulada": False,
    }
    return public(insert(db, "parcelas", document, user, "parcela.creada"))


@router.patch("/parcelas/{identifier}")
def edit_parcel(identifier: str, body: ParcelEdit, user=Depends(administrator), db=Depends(get_db)):
    previous = find(db, "parcelas", identifier)
    if previous.get("finca_id") != oid(body.finca_id):
        raise HTTPException(
            409, "Trasladar una parcela requiere una migración explícita de su historial."
        )
    changes = body.model_dump(exclude={"version", "finca_id"})
    changes["codigo"] = body.codigo.upper()
    return public(
        update(db, "parcelas", previous, changes, user, "parcela.actualizada", body.version)
    )


@router.get("/auditoria")
def audit(
    page_number: int = Query(1, alias="page", ge=1),
    page_size: int = Query(20, ge=1, le=100),
    user=Depends(administrator),
    db=Depends(get_db),
):
    reconcile(db)
    records = (
        db.auditoria.find()
        .sort([("fecha", -1), ("_id", -1)])
        .skip((page_number - 1) * page_size)
        .limit(page_size)
    )
    items = [
        {
            **{
                key: record[key]
                for key in ("accion", "coleccion", "actor_nombre", "fecha", "campos")
            },
            "id": str(record["_id"]),
            "actor_id": str(record["actor_id"]),
            "entidad_id": str(record["entidad_id"]),
        }
        for record in records
    ]
    return {
        "items": items,
        "total": db.auditoria.count_documents({}),
        "page": page_number,
        "page_size": page_size,
    }
