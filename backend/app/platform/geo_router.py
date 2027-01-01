"""API del geovisor: territorio en GeoJSON, incidencia agregada y delimitación.

Dos decisiones gobiernan este módulo:

1. La geometría se escribe por sub-recursos `/geometria`, nunca dentro de
   `FarmEdit`/`ParcelEdit`. Esos endpoints vuelcan el cuerpo completo con
   `$set`, así que un formulario tabular que no conozca el campo lo mandaría
   como `null` y borraría el polígono sin que nadie se enterara.
2. La geometría no entra en `store.public()`. Esa lista blanca alimenta los
   listados paginados; añadirla ahí haría que cada `GET /api/fincas` devolviera
   cien polígonos a pantallas que no tienen mapa.
"""

from datetime import date

from fastapi import APIRouter, Depends, HTTPException, Query
from pymongo.errors import WriteError

from app.database import get_db
from app.platform.followup import periodo
from app.platform.geo import bounds, centroid, polygon_area_ha, validate_geometry
from app.platform.schemas import GeometryEdit, GeometryPreview
from app.platform.security import administrator, current_user, observation_scope, parcel, scope
from app.platform.store import now, oid, update

router = APIRouter(tags=["Geovisor"])

# Categorías del modelo de visión: h0 sano, m1/m2/m3 grados de síntoma.
PESOS_SEVERIDAD = {"h0": 0, "m1": 1, "m2": 2, "m3": 3}
PESO_MAXIMO = 3

# Cortes fijos, no cuantiles: con cuatro parcelas los cuantiles describen la
# muestra en vez del fenómeno, y la parcela menos enferma saldría "baja"
# aunque esté perdida.
CORTES_NIVEL = ((0.10, "bajo"), (0.25, "medio"), (0.50, "alto"))

# Un archivo puede traer hasta 200 geometrías válidas por separado; sin un
# presupuesto global, validarlas una a una puede costar millones de puntos antes
# de responder. Se cuenta antes de entrar al bucle y se corta en cuanto se supera.
MAX_VERTICES_IMPORTACION = 10000

NOTA_INCIDENCIA = (
    "Índice calculado sobre observaciones fotográficas clasificadas; es orientativo "
    "y requiere revisión humana. No es prevalencia de campo ni área afectada."
)

CAMPOS_GEOMETRIA = {
    "geometria": 1,
    "area_ha": 1,
    "centroide": 1,
    "geometria_origen": 1,
    "geometria_actualizada_en": 1,
    "codigo": 1,
    "nombre": 1,
    "ubicacion": 1,
    "finca_id": 1,
    "activo": 1,
    "version": 1,
}


def farm_scope(user):
    """Alcance de la colección `fincas`.

    No se puede usar `scope()`: filtra por `finca_id`, campo que las fincas no
    tienen — se filtraría por un campo inexistente y no devolvería nada (o,
    peor, todo). Es la misma expresión literal que `router.list_farms`.
    """
    return {} if user["rol"] == "administrador" else {"_id": {"$in": user.get("finca_ids", [])}}


def feature(document, kind):
    """Documento Mongo -> GeoJSON Feature, con una lista blanca de propiedades."""
    propiedades = {
        "id": str(document["_id"]),
        "tipo": kind,
        "codigo": document.get("codigo"),
        "nombre": document.get("nombre"),
        "ubicacion": document.get("ubicacion", ""),
        "area_ha": document.get("area_ha"),
        "origen": document.get("geometria_origen"),
        "activo": document.get("activo", True),
        "version": document.get("version", 1),
    }
    if kind == "parcela" and document.get("finca_id"):
        propiedades["finca_id"] = str(document["finca_id"])
    return {
        "type": "Feature",
        "id": str(document["_id"]),
        "geometry": document["geometria"],
        "properties": propiedades,
    }


def collection_features(db, collection, query, kind):
    documents = list(
        db[collection].find({**query, "geometria": {"$exists": True}}, CAMPOS_GEOMETRIA)
    )
    return (
        {"type": "FeatureCollection", "features": [feature(d, kind) for d in documents]},
        [d["geometria"] for d in documents],
    )


@router.get("/geo/territorio")
def territory(user=Depends(current_user), db=Depends(get_db)):
    """Fincas y parcelas delimitadas, más las que todavía no lo están.

    El alcance territorial importa más aquí que en una tabla: enseñar en un mapa
    dónde está el predio de otro productor es más revelador que enseñar su fila.
    """
    fincas, geometrias_finca = collection_features(db, "fincas", farm_scope(user), "finca")
    parcelas, geometrias_parcela = collection_features(db, "parcelas", scope(user), "parcela")

    # `$ne: False` y no `True`: en esta base la ausencia del campo significa
    # activa —`store.public()` hace `setdefault("activo", True)` y `security.parcel`
    # usa `get("activo", True)`—. Exigir que el campo exista dejaría fuera a las
    # parcelas más antiguas, que son justo las que nadie ha delimitado todavía.
    filtro_sin_geometria = {"geometria": {"$exists": False}, "activo": {"$ne": False}}
    campos_pendiente = {"codigo": 1, "nombre": 1, "ubicacion": 1, "finca_id": 1, "version": 1}
    pendientes = list(
        db.parcelas.find({**scope(user), **filtro_sin_geometria}, campos_pendiente)
        .sort("codigo")
        .limit(200)
    )
    fincas_pendientes = list(
        db.fincas.find({**farm_scope(user), **filtro_sin_geometria}, campos_pendiente)
        .sort("codigo")
        .limit(200)
    )

    def pendiente(d, *, incluir_finca_id=False):
        item = {
            "id": str(d["_id"]),
            "codigo": d.get("codigo"),
            "nombre": d.get("nombre"),
            "ubicacion": d.get("ubicacion", ""),
            # Hace falta para delimitarla: sin la version el cliente tendria
            # que adivinarla, y cualquier entidad ya editada daria un 409 en
            # el primer intento de dibujo.
            "version": d.get("version", 1),
        }
        if incluir_finca_id:
            item["finca_id"] = str(d["finca_id"]) if d.get("finca_id") else None
        return item

    return {
        "fincas": fincas,
        "parcelas": parcelas,
        "sin_geometria": [pendiente(d, incluir_finca_id=True) for d in pendientes],
        "fincas_sin_geometria": [pendiente(d) for d in fincas_pendientes],
        # Encuadre preferente sobre las parcelas: son el detalle que interesa.
        "bbox": bounds(geometrias_parcela) or bounds(geometrias_finca),
    }


def nivel(severidad):
    if severidad is None:
        return None
    for corte, etiqueta in CORTES_NIVEL:
        if severidad < corte:
            return etiqueta
    return "critico"


def derivar(conteos):
    """Métricas por parcela a partir de los conteos por categoría."""
    pendientes = conteos.get("pendiente", 0)
    observaciones = sum(conteos.values())
    clasificadas = sum(total for clave, total in conteos.items() if clave in PESOS_SEVERIDAD)
    sintomaticas = sum(
        total for clave, total in conteos.items() if PESOS_SEVERIDAD.get(clave, 0) > 0
    )
    if clasificadas == 0:
        # None, no 0: un cero se pintaría de verde "sano" y sería mentira.
        return {
            "observaciones": observaciones,
            "clasificadas": 0,
            "pendientes": pendientes,
            "sintomaticas": 0,
            "prevalencia": None,
            "severidad": None,
            "nivel": None,
            "por_categoria": {k: conteos.get(k, 0) for k in PESOS_SEVERIDAD},
        }
    peso = sum(PESOS_SEVERIDAD[k] * conteos.get(k, 0) for k in PESOS_SEVERIDAD)
    severidad = round(peso / (clasificadas * PESO_MAXIMO), 4)
    return {
        "observaciones": observaciones,
        "clasificadas": clasificadas,
        "pendientes": pendientes,
        "sintomaticas": sintomaticas,
        "prevalencia": round(sintomaticas / clasificadas, 4),
        "severidad": severidad,
        "nivel": nivel(severidad),
        "por_categoria": {k: conteos.get(k, 0) for k in PESOS_SEVERIDAD},
    }


@router.get("/geo/incidencia")
def incidence(
    fecha_desde: date | None = None,
    fecha_hasta: date | None = None,
    user=Depends(current_user),
    db=Depends(get_db),
):
    """Índice de severidad por parcela, para colorear la coropleta.

    No devuelve geometría ni hace `$lookup`: el cliente ya tiene el
    FeatureCollection y une por `parcela_id`, así que cambiar de período
    repinta el mapa sin volver a descargar los polígonos.
    """
    start, end, interval = periodo(fecha_desde, fecha_hasta)
    filas = list(
        db.observaciones.aggregate(
            [
                {"$match": {**observation_scope(db, user), "fecha": interval}},
                {
                    "$group": {
                        "_id": {"parcela": "$parcela_id", "categoria": "$resultado.categoria"},
                        "total": {"$sum": 1},
                    }
                },
                {
                    "$group": {
                        "_id": "$_id.parcela",
                        "conteos": {
                            "$push": {
                                "k": {"$ifNull": ["$_id.categoria", "pendiente"]},
                                "v": "$total",
                            }
                        },
                    }
                },
                {"$addFields": {"conteos": {"$arrayToObject": "$conteos"}}},
            ]
        )
    )
    return {
        "periodo": {"desde": start, "hasta": end, "zona": "UTC"},
        "parcelas": [
            {"parcela_id": str(fila["_id"]), **derivar(fila["conteos"])}
            for fila in filas
            if fila["_id"] is not None
        ],
        "cortes": {etiqueta: corte for corte, etiqueta in CORTES_NIVEL},
        "nota": NOTA_INCIDENCIA,
    }


def preparar(body, *, allow_point):
    """Campos a escribir (o a borrar) para una geometría. Todo derivado en servidor."""
    if body.geometria is None:
        return {}, {
            "geometria": "",
            "area_ha": "",
            "centroide": "",
            "geometria_origen": "",
            "geometria_actualizada_en": "",
        }
    geometria = validate_geometry(body.geometria, allow_point=allow_point)
    return {
        "geometria": geometria,
        "area_ha": polygon_area_ha(geometria),
        "centroide": centroid(geometria),
        "geometria_origen": body.origen,
        "geometria_actualizada_en": now(),
    }, {}


def guardar(db, collection, previous, body, user, *, allow_point, entidad):
    changes, unsets = preparar(body, allow_point=allow_point)
    accion = f"{entidad}.geometria_{'eliminada' if unsets else 'actualizada'}"
    try:
        document = update(
            db, collection, previous, changes, user, accion, body.version, unsets=unsets or None
        )
    except WriteError:
        # Red de seguridad: si una geometría se cuela pese a validate_geometry,
        # el manejador global de PyMongoError la convertiría en un 503 y el
        # usuario leería "la base de datos no está disponible" por un error suyo.
        raise HTTPException(422, "MongoDB rechazó la geometría. Revisa el trazado.") from None
    return {
        "id": str(document["_id"]),
        "version": document["version"],
        "geometria": document.get("geometria"),
        "area_ha": document.get("area_ha"),
        "centroide": document.get("centroide"),
    }


@router.patch("/parcelas/{identifier}/geometria")
def set_parcel_geometry(
    identifier: str, body: GeometryEdit, user=Depends(administrator), db=Depends(get_db)
):
    """Una parcela exige superficie: un punto no permite área ni coropleta."""
    previous = parcel(db, identifier, user, writing=True)
    return guardar(db, "parcelas", previous, body, user, allow_point=False, entidad="parcela")


@router.patch("/fincas/{identifier}/geometria")
def set_farm_geometry(
    identifier: str, body: GeometryEdit, user=Depends(administrator), db=Depends(get_db)
):
    """Una finca admite punto: a veces solo se conoce dónde está la entrada."""
    previous = db.fincas.find_one({"_id": oid(identifier), **farm_scope(user)})
    if not previous:
        raise HTTPException(404, "Finca no encontrada.")
    if not previous.get("activo", True):
        raise HTTPException(409, "La finca está inactiva.")
    return guardar(db, "fincas", previous, body, user, allow_point=True, entidad="finca")


def contar_vertices(geometria, limite=MAX_VERTICES_IMPORTACION):
    """Contar posiciones de coordenadas de un GeoJSON antes de validarlo.

    Recorre Polygon, MultiPolygon y GeometryCollection sin suponer que la
    entrada está bien formada: los errores de forma los explica después
    `validate_geometry`. Iterativo y con corte temprano para no trabajar de más
    con un archivo desproporcionado.
    """
    total = 0
    pendientes = [geometria]
    while pendientes:
        item = pendientes.pop()
        if isinstance(item, dict):
            if item.get("type") == "GeometryCollection":
                partes = item.get("geometries")
                if isinstance(partes, (list, tuple)):
                    pendientes.extend(partes)
            else:
                pendientes.append(item.get("coordinates"))
        elif isinstance(item, (list, tuple)):
            if item and isinstance(item[0], (int, float)):
                total += 1
                if total > limite:
                    return total
            else:
                pendientes.extend(item)
    return total


@router.post("/geo/importaciones")
def preview_import(
    body: GeometryPreview,
    permitir_punto: bool = Query(False),
    user=Depends(administrator),
):
    """Validar un archivo importado sin escribir nada.

    Devuelve el veredicto por geometría para que el usuario empareje cada una
    con su parcela y confirme; el guardado real pasa por los PATCH de arriba,
    con versionado y auditoría. La importación no tiene atajo de escritura.

    Deliberadamente no sugiere a qué parcela corresponde cada geometría: una
    heurística por nombre o por cercanía acertaría a veces, y un emparejamiento
    equivocado asigna los síntomas de una parcela a otra. Lo empareja la persona.
    """
    vertices = 0
    for geometria in body.geometrias:
        vertices += contar_vertices(geometria, limite=MAX_VERTICES_IMPORTACION - vertices)
        if vertices > MAX_VERTICES_IMPORTACION:
            raise HTTPException(
                422,
                "El archivo tiene demasiados vértices para importarlo de una vez. "
                "Divide el archivo o simplifica los contornos "
                f"(máximo {MAX_VERTICES_IMPORTACION} vértices).",
            )
    resultados = []
    for indice, geometria in enumerate(body.geometrias):
        try:
            normalizada = validate_geometry(geometria, allow_point=permitir_punto)
        except HTTPException as error:
            resultados.append({"indice": indice, "valida": False, "error": error.detail})
            continue
        resultados.append(
            {
                "indice": indice,
                "valida": True,
                "error": None,
                "tipo": normalizada["type"],
                "area_ha": polygon_area_ha(normalizada),
                "centroide": centroid(normalizada),
                "geometria": normalizada,
            }
        )
    return {
        "total": len(resultados),
        "validas": sum(1 for r in resultados if r["valida"]),
        "resultados": resultados,
    }
