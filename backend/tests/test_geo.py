"""Geometría y derivación de incidencia: lo que no debe pasar nunca a MongoDB.

Estos tests no necesitan base de datos. Cubren las dos cosas que, si fallan en
silencio, hacen daño: una geometría inválida que Mongo rechazaría con un 503
engañoso, y una parcela sin analizar pintada como si estuviera sana.
"""

import json
import math
from pathlib import Path

import pytest
from bson import ObjectId
from fastapi import HTTPException
from pydantic import ValidationError

from app.platform.geo import (
    MAX_VERTICES_POR_ANILLO,
    RADIO_TIERRA_M,
    bounds,
    centroid,
    polygon_area_ha,
    rings_self_intersect,
    validate_geometry,
)
from app.platform.geo_router import (
    MAX_VERTICES_IMPORTACION,
    contar_vertices,
    derivar,
    farm_scope,
    nivel,
    preview_import,
    territory,
)
from app.platform.schemas import GeometryEdit, GeometryPreview

CASOS_AREA = json.loads(
    (Path(__file__).resolve().parents[2] / "specs/015-geovisor/casos-area.json").read_text(
        encoding="utf-8"
    )
)

# El Oro, junto a Machala: la provincia del proyecto. La fórmula del
# área depende de la latitud, así que se prueba donde se va a usar.
LON, LAT = -79.9145, -3.2891
LADO = 0.0009


def cuadrado(lon=LON, lat=LAT, lado=LADO):
    return {
        "type": "Polygon",
        "coordinates": [
            [
                [lon, lat],
                [lon + lado, lat],
                [lon + lado, lat + lado],
                [lon, lat + lado],
                [lon, lat],
            ]
        ],
    }


CORBATIN = [
    [LON, LAT],
    [LON + LADO, LAT + LADO],
    [LON + LADO, LAT],
    [LON, LAT + LADO],
    [LON, LAT],
]


# ---------- Área ----------


@pytest.mark.parametrize("caso", CASOS_AREA["casos"], ids=lambda c: c["nombre"])
def test_area_coincide_con_el_fixture_compartido_con_el_frontend(caso):
    """Mismo número en el servidor y en el área en vivo del dibujo del cliente."""
    calculada = polygon_area_ha(validate_geometry(caso["geometria"]))
    assert abs(calculada - caso["area_ha"]) <= CASOS_AREA["tolerancia_ha"]


def test_area_concuerda_con_el_valor_esferico_exacto():
    """Un rectángulo lat/lon tiene área cerrada conocida: R² · Δlon · Δsin(lat).

    Es la comprobación independiente de la fórmula; el fixture solo congela
    resultados, este test dice que esos resultados son correctos.
    """
    exacta = (
        RADIO_TIERRA_M**2
        * math.radians(LADO)
        * (math.sin(math.radians(LAT + LADO)) - math.sin(math.radians(LAT)))
        / 10000
    )
    calculada = polygon_area_ha(validate_geometry(cuadrado()))
    assert abs(calculada - exacta) / exacta < 1e-4


def test_el_hueco_resta_area_y_la_orientacion_no_la_cambia():
    hueco = {
        "type": "Polygon",
        "coordinates": [
            cuadrado()["coordinates"][0],
            [
                [LON + 0.0003, LAT + 0.0003],
                [LON + 0.0003, LAT + 0.0006],
                [LON + 0.0006, LAT + 0.0006],
                [LON + 0.0006, LAT + 0.0003],
                [LON + 0.0003, LAT + 0.0003],
            ],
        ],
    }
    completo = polygon_area_ha(validate_geometry(cuadrado()))
    perforado = polygon_area_ha(validate_geometry(hueco))
    assert 0 < perforado < completo

    invertido = {"type": "Polygon", "coordinates": [list(reversed(cuadrado()["coordinates"][0]))]}
    assert polygon_area_ha(validate_geometry(invertido)) == completo


def test_un_punto_no_tiene_area():
    punto = validate_geometry({"type": "Point", "coordinates": [LON, LAT]}, allow_point=True)
    assert polygon_area_ha(punto) is None


# ---------- Validación ----------


@pytest.mark.parametrize(
    ("geometria", "fragmento"),
    [
        ({"type": "Polygon", "coordinates": [cuadrado()["coordinates"][0][:-1]]}, "cerrarse"),
        ({"type": "Polygon", "coordinates": [[[LON, LAT], [LON + LADO, LAT], [LON, LAT]]]}, "tres"),
        ({"type": "Polygon", "coordinates": [[[LAT, LON]] * 4]}, "fuera de Ecuador"),
        ({"type": "Polygon", "coordinates": [[[LON, LAT, 12.5]] * 4]}, "par [longitud"),
        ({"type": "Polygon", "coordinates": [[[float("nan"), LAT]] * 4]}, "finitos"),
        ({"type": "Polygon", "coordinates": [[[float("inf"), LAT]] * 4]}, "finitos"),
        ({"type": "Polygon", "coordinates": [[["-79.46", LAT]] * 4]}, "números"),
        ({"type": "Polygon", "coordinates": [[[True, LAT]] * 4]}, "números"),
        ({"type": "Polygon", "coordinates": [CORBATIN]}, "se cruza consigo mismo"),
        ({"type": "LineString", "coordinates": [[LON, LAT]]}, "no admitido"),
        ({"type": "Polygon", "coordinates": []}, "anillo exterior"),
        ({"type": "MultiPolygon", "coordinates": []}, "al menos un polígono"),
        ("no soy un objeto", "objeto GeoJSON"),
    ],
)
def test_rechaza_con_un_422_explicando_el_motivo(geometria, fragmento):
    """Cada rechazo es un 422 legible, nunca el 503 que daría el WriteError."""
    with pytest.raises(HTTPException) as fallo:
        validate_geometry(geometria)
    assert fallo.value.status_code == 422
    assert fragmento in fallo.value.detail


def test_rechaza_anillos_demasiado_grandes():
    enorme = [[LON, LAT]] * (MAX_VERTICES_POR_ANILLO + 1)
    with pytest.raises(HTTPException) as fallo:
        validate_geometry({"type": "Polygon", "coordinates": [enorme]})
    assert str(MAX_VERTICES_POR_ANILLO) in fallo.value.detail


def test_un_punto_solo_se_admite_donde_se_pide_explicitamente():
    """La parcela exige superficie; sin ella no hay área ni coropleta posible."""
    punto = {"type": "Point", "coordinates": [LON, LAT]}
    with pytest.raises(HTTPException):
        validate_geometry(punto, allow_point=False)
    assert validate_geometry(punto, allow_point=True) == punto


def test_normaliza_la_orientacion_segun_rfc_7946():
    horario = {"type": "Polygon", "coordinates": [list(reversed(cuadrado()["coordinates"][0]))]}
    assert validate_geometry(horario)["coordinates"][0] == cuadrado()["coordinates"][0]


def test_detecta_el_corbatin_y_no_marca_un_cuadrado():
    assert rings_self_intersect(CORBATIN) is True
    assert rings_self_intersect(cuadrado()["coordinates"][0]) is False


def test_un_anillo_con_vertices_repetidos_no_cuenta_como_cruce():
    """Un dedo que toca dos veces el mismo punto es tolerancia de dibujo."""
    anillo = [
        [LON, LAT],
        [LON + LADO, LAT],
        [LON + LADO, LAT],
        [LON + LADO, LAT + LADO],
        [LON, LAT],
    ]
    assert rings_self_intersect(anillo) is False


# ---------- Centroide y encuadre ----------


def test_el_centroide_de_un_cuadrado_es_su_centro():
    punto = centroid(validate_geometry(cuadrado()))
    assert punto["coordinates"] == pytest.approx([LON + LADO / 2, LAT + LADO / 2], abs=1e-6)


def test_el_centroide_no_pierde_precision_lejos_del_meridiano():
    """Sin desplazar al origen, los productos cruzados se cancelan.

    Una parcela en El Oro tiene coordenadas de orden 80 y un área de orden
    1e-7: la resta se lleva casi todas las cifras significativas. Medido antes
    del arreglo, el centroide se iba unos 14 cm. Aquí se exige precisión de
    centímetro en varias longitudes, incluida la de Galápagos.
    """
    for lon in (-75.0, -79.9145, -92.0):
        punto = centroid(validate_geometry(cuadrado(lon=lon)))
        esperado = [lon + LADO / 2, LAT + LADO / 2]
        # 1e-7 grados son unos 11 mm; es la precisión a la que se redondea.
        assert punto["coordinates"] == pytest.approx(esperado, abs=2e-7)


def test_el_centroide_no_depende_de_la_orientacion():
    horario = {"type": "Polygon", "coordinates": [list(reversed(cuadrado()["coordinates"][0]))]}
    assert centroid(validate_geometry(horario)) == centroid(validate_geometry(cuadrado()))


def test_bounds_envuelve_todas_las_geometrias_e_ignora_las_ausentes():
    lejano = cuadrado(lon=LON + 0.01, lat=LAT + 0.01)
    caja = bounds([validate_geometry(cuadrado()), None, validate_geometry(lejano)])
    assert caja == [LON, LAT, LON + 0.01 + LADO, LAT + 0.01 + LADO]
    assert bounds([]) is None
    assert bounds([None]) is None


# ---------- Incidencia ----------


def test_una_parcela_sin_clasificar_no_sale_sana():
    """El fallo más caro posible: 50 fotos sin analizar pintadas de verde."""
    fila = derivar({"pendiente": 50})
    assert fila["severidad"] is None
    assert fila["nivel"] is None
    assert fila["prevalencia"] is None
    assert fila["pendientes"] == 50
    assert fila["clasificadas"] == 0


def test_los_pendientes_quedan_fuera_del_denominador():
    """Dos sintomáticas de dos clasificadas son el 100 %, aunque falten 98 fotos."""
    fila = derivar({"m2": 2, "pendiente": 98})
    assert fila["clasificadas"] == 2
    assert fila["prevalencia"] == 1.0
    assert fila["pendientes"] == 98
    assert fila["observaciones"] == 100


def test_severidad_recorre_toda_la_escala():
    assert derivar({"h0": 10})["severidad"] == 0.0
    assert derivar({"m3": 10})["severidad"] == 1.0
    assert derivar({"h0": 1, "m3": 1})["severidad"] == 0.5
    # m1=1, m2=2, m3=3 sobre 3 observaciones: (1+2+3)/(3·3)
    assert derivar({"m1": 1, "m2": 1, "m3": 1})["severidad"] == pytest.approx(6 / 9, abs=1e-4)


def test_una_categoria_desconocida_no_contamina_el_indice():
    """Si el modelo gana una clase nueva, el índice no debe moverse a ciegas."""
    fila = derivar({"h0": 4, "m9_inventada": 100})
    assert fila["observaciones"] == 104
    assert fila["clasificadas"] == 4
    assert fila["severidad"] == 0.0


def test_los_niveles_siguen_cortes_fijos_no_cuantiles():
    assert nivel(0.0) == "bajo"
    assert nivel(0.0999) == "bajo"
    assert nivel(0.10) == "medio"
    assert nivel(0.2499) == "medio"
    assert nivel(0.25) == "alto"
    assert nivel(0.4999) == "alto"
    assert nivel(0.50) == "critico"
    assert nivel(1.0) == "critico"
    assert nivel(None) is None


# ---------- Edición de geometría ----------


def test_geometry_edit_exige_geometria_explicita():
    """Ausencia (422) no es lo mismo que `null` explícito (borrado autorizado)."""
    with pytest.raises(ValidationError):
        GeometryEdit.model_validate({"version": 1})
    assert GeometryEdit.model_validate({"version": 1, "geometria": None}).geometria is None
    assert (
        GeometryEdit.model_validate({"version": 1, "geometria": cuadrado()}).geometria == cuadrado()
    )


# ---------- Alcance territorial ----------


def test_el_alcance_de_fincas_filtra_por_id_no_por_finca_id():
    """`scope()` filtra por `finca_id`, campo que las fincas no tienen.

    Usarlo aquí devolvería la lista vacía o, según el documento, todas: en un
    mapa eso significa enseñar dónde está el predio de otro productor.
    """
    assert farm_scope({"rol": "administrador"}) == {}
    assert farm_scope({"rol": "productor", "finca_ids": [1, 2]}) == {"_id": {"$in": [1, 2]}}
    assert farm_scope({"rol": "tecnico"}) == {"_id": {"$in": []}}


# ---------- Presupuesto total de vértices en la importación ----------


def test_contar_vertices_cuenta_poligonos_y_geometries_sin_reventar():
    """El recuento previo es defensivo: la validación es quien da el motivo."""
    assert contar_vertices(cuadrado()) == 5
    assert (
        contar_vertices({"type": "MultiPolygon", "coordinates": [cuadrado()["coordinates"]] * 2})
        == 10
    )
    coleccion = {"type": "GeometryCollection", "geometries": [cuadrado(), cuadrado()]}
    assert contar_vertices(coleccion) == 10
    assert contar_vertices({"type": "Polygon", "coordinates": None}) == 0
    assert contar_vertices("no soy un objeto") == 0


def test_la_importacion_rechaza_el_presupuesto_total_de_vertices():
    """Cada anillo cabe por separado, pero el archivo completo no.

    21 anillos de 500 vértices superan MAX_VERTICES_IMPORTACION antes de
    recorrer el bucle de validación.
    """
    anillo = [[LON, LAT]] * MAX_VERTICES_POR_ANILLO
    geometrias = [{"type": "Polygon", "coordinates": [anillo]}] * 21
    assert len(geometrias) <= 200
    with pytest.raises(HTTPException) as fallo:
        preview_import(GeometryPreview.model_validate({"geometrias": geometrias}))
    assert fallo.value.status_code == 422
    assert "El archivo tiene demasiados vértices para importarlo de una vez" in fallo.value.detail
    assert str(MAX_VERTICES_IMPORTACION) in fallo.value.detail

    # Justo en el límite (20 × 500 = 10000) sigue pasando.
    en_el_limite = preview_import(GeometryPreview.model_validate({"geometrias": geometrias[:20]}))
    assert en_el_limite["total"] == 20


def test_una_importacion_pequena_pasa_el_presupuesto():
    geojson_corbatin = {"type": "Polygon", "coordinates": [CORBATIN]}
    respuesta = preview_import(
        GeometryPreview.model_validate({"geometrias": [cuadrado(), geojson_corbatin]})
    )
    assert respuesta["total"] == 2
    assert respuesta["validas"] == 1
    assert respuesta["resultados"][0]["area_ha"] == pytest.approx(0.9999, abs=0.001)
    assert "cruza" in respuesta["resultados"][1]["error"]


# ---------- Territorio: pendientes de delimitar ----------


def coincide(documento, filtro):
    """Aplica los operadores que `territory` usa en sus consultas a Mongo."""
    for campo, condicion in filtro.items():
        if isinstance(condicion, dict):
            for operador, valor in condicion.items():
                if operador == "$exists":
                    if (campo in documento) != valor:
                        return False
                elif operador == "$ne":
                    if documento.get(campo) == valor:
                        return False
                elif operador == "$in":
                    if documento.get(campo) not in valor:
                        return False
                else:
                    raise AssertionError(f"Operador no contemplado: {operador}")
        elif documento.get(campo) != condicion:
            return False
    return True


def aplicar_proyeccion(documento, proyeccion):
    """Aplica la proyección de MongoDB a un documento.

    Las claves con valor 1 o True se incluyen; el `_id` se excluye solo si
    la proyección lo pone en 0; el `_id` por defecto se incluye.
    """
    if proyeccion is None:
        return dict(documento)
    resultado = {}
    for campo, condicion in proyeccion.items():
        if campo == "_id":
            if condicion in (0, False):
                continue
            if campo in documento:
                resultado[campo] = documento[campo]
        elif condicion in (1, True) and campo in documento:
            resultado[campo] = documento[campo]
    if "_id" not in proyeccion and "_id" in documento:
        resultado["_id"] = documento["_id"]
    return resultado


class CursorFalso:
    def __init__(self, documentos, filtro, proyeccion=None):
        self.documentos = [
            aplicar_proyeccion(d, proyeccion) for d in documentos if coincide(d, filtro)
        ]

    def sort(self, campo):
        self.documentos.sort(key=lambda d: d.get(campo, ""))
        return self

    def limit(self, cantidad):
        self.documentos = self.documentos[:cantidad]
        return self

    def __iter__(self):
        return iter(self.documentos)


class ColeccionFalsa:
    def __init__(self, documentos):
        self.documentos = documentos

    def find(self, filtro, proyeccion=None):
        return CursorFalso(self.documentos, filtro, proyeccion)


class DbFalso:
    """Suficiente para `territory`: expone colecciones por atributo y por clave."""

    def __init__(self, fincas=(), parcelas=()):
        self.fincas = ColeccionFalsa(list(fincas))
        self.parcelas = ColeccionFalsa(list(parcelas))

    def __getitem__(self, nombre):
        return getattr(self, nombre)


def test_ColeccionFalsa_respeta_la_proyeccion():
    coleccion = ColeccionFalsa(
        [
            {"_id": 1, "codigo": "A", "nombre": "A", "version": 1},
            {"_id": 2, "codigo": "B", "nombre": "B", "version": 2},
        ]
    )
    # El `_id` se incluye por defecto; solo las claves con valor 1 o True.
    cursor = coleccion.find({}, {"codigo": 1})
    assert list(cursor) == [{"_id": 1, "codigo": "A"}, {"_id": 2, "codigo": "B"}]
    # Una proyección que pone `_id: 0` lo excluye.
    cursor = coleccion.find({}, {"codigo": 1, "_id": 0})
    assert list(cursor) == [{"codigo": "A"}, {"codigo": "B"}]


def test_fincas_sin_geometria_respetan_alcance_activo_y_version():
    """Las fincas sin contorno se ofrecen igual que las parcelas, sin `finca_id`."""
    finca_propia = ObjectId()
    finca_ajena = ObjectId()
    finca_delimitada = ObjectId()
    db = DbFalso(
        fincas=[
            {
                "_id": finca_propia,
                "codigo": "FIN-01",
                "nombre": "Finca Alta",
                "ubicacion": "El Oro",
                "version": 4,
            },
            {"_id": ObjectId(), "codigo": "FIN-02", "activo": False},
            {
                "_id": finca_delimitada,
                "codigo": "FIN-03",
                "geometria": cuadrado(),
                "version": 2,
            },
            {"_id": finca_ajena, "codigo": "FIN-04", "version": 3},
        ],
        parcelas=[
            {
                "_id": ObjectId(),
                "codigo": "PAR-01",
                "nombre": "Parcela Uno",
                "ubicacion": "junto al estero",
                "finca_id": finca_propia,
                "version": 3,
            },
            {"_id": ObjectId(), "codigo": "PAR-02", "finca_id": finca_ajena},
        ],
    )

    cuerpo = territory({"rol": "administrador"}, db)
    pendientes = cuerpo["fincas_sin_geometria"]
    assert [f["codigo"] for f in pendientes] == ["FIN-01", "FIN-04"]
    assert pendientes[0] == {
        "id": str(finca_propia),
        "codigo": "FIN-01",
        "nombre": "Finca Alta",
        "ubicacion": "El Oro",
        "version": 4,
    }
    assert all("finca_id" not in f for f in pendientes)
    # Las delimitadas siguen en el FeatureCollection, no se repiten como pendientes.
    assert [f["properties"]["codigo"] for f in cuerpo["fincas"]["features"]] == ["FIN-03"]

    # Regresión: `sin_geometria` sigue siendo la lista de parcelas, con `finca_id`.
    assert [p["codigo"] for p in cuerpo["sin_geometria"]] == ["PAR-01", "PAR-02"]
    assert cuerpo["sin_geometria"][0]["finca_id"] == str(finca_propia)
    assert cuerpo["sin_geometria"][0]["version"] == 3

    productor = {"rol": "productor", "finca_ids": [finca_propia]}
    alcance = territory(productor, db)
    assert [f["codigo"] for f in alcance["fincas_sin_geometria"]] == ["FIN-01"]
    assert [p["codigo"] for p in alcance["sin_geometria"]] == ["PAR-01"]


def test_fincas_sin_geometria_ordenadas_por_codigo_y_hasta_200():
    fincas = [{"_id": str(i), "codigo": f"FIN-{i:03d}", "version": 1} for i in range(205, 0, -1)]
    codigos = [
        f["codigo"]
        for f in territory({"rol": "administrador"}, DbFalso(fincas=fincas))["fincas_sin_geometria"]
    ]
    assert len(codigos) == 200
    assert codigos == sorted(codigos)
    assert codigos[0] == "FIN-001"
    assert codigos[-1] == "FIN-200"
