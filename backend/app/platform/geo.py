"""Validación y cálculo de geometrías GeoJSON, sin dependencias nativas.

Este módulo existe sobre todo para evitar un fallo concreto: una geometría
inválida escrita en una colección con índice 2dsphere provoca un `WriteError`
de MongoDB, que el manejador global de `app.main` traduce a 503 "La base de
datos no está disponible". Al usuario que solo dibujó mal un polígono eso le
miente. Validando antes, el error es un 422 accionable.

El área se calcula por excedente esférico (Chamberlain & Duquette, 2007) en
vez de proyectar con shapely/pyproj: para parcelas de unas pocas hectáreas el
error es inferior al 0,01 %, y no se arrastran ~60 MB de binarios nativos por
veinte líneas de trigonometría.
"""

import math

from fastapi import HTTPException

# Radio medio autorizado por la IUGG, el mismo que usa la fórmula original.
RADIO_TIERRA_M = 6371008.8

M2_POR_HECTAREA = 10000.0

# Ecuador continental más Galápagos, con margen. No es un control de seguridad:
# es un cortafuegos contra coordenadas invertidas (lat,lon en vez de lon,lat),
# que es el error más común al importar y el más difícil de ver en un mapa.
BBOX_ECUADOR = (-92.5, -5.5, -74.0, 2.5)

MAX_VERTICES_POR_ANILLO = 500
MAX_ANILLOS = 10
MAX_POLIGONOS = 20

TIPOS_AREA = ("Polygon", "MultiPolygon")
TIPOS_VALIDOS = ("Point", *TIPOS_AREA)


def _error(mensaje):
    raise HTTPException(422, mensaje)


def _numero(value):
    # bool es subclase de int en Python; un True colado como coordenada
    # pasaría silenciosamente a Mongo como 1.
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        _error("Las coordenadas deben ser números.")
    value = float(value)
    if not math.isfinite(value):
        _error("Las coordenadas deben ser números finitos.")
    return value


def _posicion(value):
    if not isinstance(value, (list, tuple)) or len(value) != 2:
        _error("Cada coordenada debe ser un par [longitud, latitud].")
    lon, lat = _numero(value[0]), _numero(value[1])
    oeste, sur, este, norte = BBOX_ECUADOR
    if not (oeste <= lon <= este and sur <= lat <= norte):
        _error(
            "La coordenada queda fuera de Ecuador. Revisa si longitud y latitud están invertidas."
        )
    return [lon, lat]


def _anillo(value):
    if not isinstance(value, (list, tuple)):
        _error("Cada anillo debe ser una lista de coordenadas.")
    if len(value) > MAX_VERTICES_POR_ANILLO:
        _error(f"Un anillo no puede superar {MAX_VERTICES_POR_ANILLO} vértices.")
    posiciones = [_posicion(item) for item in value]
    if len(posiciones) < 4:
        _error("Un polígono necesita al menos tres vértices distintos.")
    if posiciones[0] != posiciones[-1]:
        _error("El anillo del polígono debe cerrarse en su primer vértice.")
    if len({tuple(posicion) for posicion in posiciones[:-1]}) < 3:
        _error("Un polígono necesita al menos tres vértices distintos.")
    return posiciones


def _poligono(value):
    if not isinstance(value, (list, tuple)) or not value:
        _error("Un polígono necesita al menos un anillo exterior.")
    if len(value) > MAX_ANILLOS:
        _error(f"Un polígono no puede tener más de {MAX_ANILLOS} anillos.")
    anillos = [_anillo(item) for item in value]
    for indice, anillo in enumerate(anillos):
        if rings_self_intersect(anillo):
            parte = "El contorno" if indice == 0 else f"El hueco {indice}"
            _error(f"{parte} del polígono se cruza consigo mismo.")
    return [_orientar(anillos[0], antihorario=True)] + [
        _orientar(anillo, antihorario=False) for anillo in anillos[1:]
    ]


def validate_geometry(value, *, allow_point=False):
    """Devolver la geometría normalizada o lanzar un 422 explicando el motivo."""
    if not isinstance(value, dict):
        _error("La geometría debe ser un objeto GeoJSON.")
    tipo = value.get("type")
    permitidos = TIPOS_VALIDOS if allow_point else TIPOS_AREA
    if tipo not in permitidos:
        _error("Tipo de geometría no admitido aquí: usa " + " o ".join(permitidos) + ".")
    coordenadas = value.get("coordinates")

    if tipo == "Point":
        return {"type": "Point", "coordinates": _posicion(coordenadas)}
    if tipo == "Polygon":
        return {"type": "Polygon", "coordinates": _poligono(coordenadas)}

    if not isinstance(coordenadas, (list, tuple)) or not coordenadas:
        _error("Un MultiPolygon necesita al menos un polígono.")
    if len(coordenadas) > MAX_POLIGONOS:
        _error(f"Un MultiPolygon no puede tener más de {MAX_POLIGONOS} polígonos.")
    return {"type": "MultiPolygon", "coordinates": [_poligono(item) for item in coordenadas]}


# ---------- Geometría plana auxiliar ----------


def _area_firmada(anillo):
    """Área firmada en grados²; el signo indica la orientación del anillo."""
    total = 0.0
    for (x1, y1), (x2, y2) in zip(anillo, anillo[1:]):
        total += x1 * y2 - x2 * y1
    return total / 2.0


def _orientar(anillo, *, antihorario):
    """RFC 7946: contorno antihorario, huecos horarios.

    MongoDB lo tolera en polígonos pequeños; los clientes de teselas no siempre.
    """
    if (_area_firmada(anillo) > 0) != antihorario:
        return list(reversed(anillo))
    return anillo


def _se_cruzan(p1, p2, p3, p4):
    def orientacion(a, b, c):
        valor = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
        if abs(valor) < 1e-14:
            return 0
        return 1 if valor > 0 else -1

    o1, o2 = orientacion(p1, p2, p3), orientacion(p1, p2, p4)
    o3, o4 = orientacion(p3, p4, p1), orientacion(p3, p4, p2)
    # Los casos colineales se dejan pasar: dos aristas alineadas que se tocan
    # son una tolerancia de dibujo, no el "corbatín" que rompe el índice.
    return o1 != o2 and o3 != o4 and 0 not in (o1, o2, o3, o4)


def rings_self_intersect(anillo):
    """¿El anillo se cruza consigo mismo? Las aristas contiguas se ignoran."""
    aristas = list(zip(anillo, anillo[1:]))
    total = len(aristas)
    for i in range(total):
        for j in range(i + 2, total):
            if i == 0 and j == total - 1:
                continue  # la primera y la última comparten el vértice de cierre
            if _se_cruzan(*aristas[i], *aristas[j]):
                return True
    return False


# ---------- Magnitudes derivadas ----------


def _area_anillo_m2(anillo):
    """Excedente esférico del anillo, en metros cuadrados."""
    total = 0.0
    for (lon1, lat1), (lon2, lat2) in zip(anillo, anillo[1:]):
        total += math.radians(lon2 - lon1) * (
            2 + math.sin(math.radians(lat1)) + math.sin(math.radians(lat2))
        )
    return abs(total * RADIO_TIERRA_M * RADIO_TIERRA_M / 2.0)


def polygon_area_ha(geometry):
    """Hectáreas de un Polygon/MultiPolygon, restando los huecos. None si es Point."""
    tipo = geometry["type"]
    if tipo == "Point":
        return None
    poligonos = [geometry["coordinates"]] if tipo == "Polygon" else geometry["coordinates"]
    total = 0.0
    for anillos in poligonos:
        total += _area_anillo_m2(anillos[0])
        for hueco in anillos[1:]:
            total -= _area_anillo_m2(hueco)
    return round(max(total, 0.0) / M2_POR_HECTAREA, 4)


def _anillos_exteriores(geometry):
    if geometry["type"] == "Polygon":
        return [geometry["coordinates"][0]]
    return [anillos[0] for anillos in geometry["coordinates"]]


def centroid(geometry):
    """Punto representativo: centroide ponderado por área de los contornos.

    No es el centroide exacto de un MultiPolygon con huecos, pero sí un punto
    estable para colocar el pin y centrar el mapa.

    Los cálculos se hacen relativos al primer vértice y el origen se suma al
    final. Sin ese desplazamiento, los productos cruzados de una parcela en El
    Oro rondan 79,9 × 3,3 ≈ 263 mientras su área ronda 1e-7, así que la resta
    cancela casi todas las cifras significativas: medido, el centroide se
    desviaba unos 14 cm. No rompe nada visible, pero es precisión que se pierde
    gratis y que empeora cuanto más lejos del meridiano cero esté el predio.
    """
    if geometry["type"] == "Point":
        return {"type": "Point", "coordinates": list(geometry["coordinates"])}

    anillos = _anillos_exteriores(geometry)
    origen_x, origen_y = anillos[0][0]

    suma_x = suma_y = peso_total = 0.0
    for anillo in anillos:
        local = [(x - origen_x, y - origen_y) for x, y in anillo]
        firmada = _area_firmada(local)
        if firmada == 0:
            continue
        cx = cy = 0.0
        for (x1, y1), (x2, y2) in zip(local, local[1:]):
            cruz = x1 * y2 - x2 * y1
            cx += (x1 + x2) * cruz
            cy += (y1 + y2) * cruz
        peso = abs(firmada)
        suma_x += (cx / (firmada * 6.0)) * peso
        suma_y += (cy / (firmada * 6.0)) * peso
        peso_total += peso

    if peso_total == 0:
        # Anillo degenerado (vértices casi alineados): media simple de vértices.
        puntos = anillos[0][:-1]
        suma_x = sum(punto[0] - origen_x for punto in puntos)
        suma_y = sum(punto[1] - origen_y for punto in puntos)
        peso_total = len(puntos)

    return {
        "type": "Point",
        "coordinates": [
            round(origen_x + suma_x / peso_total, 7),
            round(origen_y + suma_y / peso_total, 7),
        ],
    }


def bounds(geometries):
    """Caja envolvente [oeste, sur, este, norte] de varias geometrías, o None.

    Se calcula en servidor para que un teléfono lento no recorra todas las
    coordenadas solo para encuadrar el mapa.
    """
    oeste = sur = este = norte = None
    for geometry in geometries:
        if not geometry:
            continue
        if geometry["type"] == "Point":
            posiciones = [geometry["coordinates"]]
        else:
            posiciones = [
                posicion for anillo in _anillos_exteriores(geometry) for posicion in anillo
            ]
        for lon, lat in posiciones:
            oeste = lon if oeste is None else min(oeste, lon)
            este = lon if este is None else max(este, lon)
            sur = lat if sur is None else min(sur, lat)
            norte = lat if norte is None else max(norte, lat)
    return None if oeste is None else [oeste, sur, este, norte]
