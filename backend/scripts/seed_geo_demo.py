"""Añadir geometría de demostración a las parcelas que ya existen.

Sustituye a `init_geo_db.py`, que no se llegó a integrar y no servía de base:
escribía en otra base de datos (`cacao_geo` en vez de la real), identificaba las
parcelas por código en vez de por `ObjectId`, inventaba una colección
`recorridos` que el modelo no tiene, y guardaba GeoJSON en `ubicacion`, que en
el modelo real es texto descriptivo. Conectarlo habría corrompido datos. De él
solo sobrevive el helper `poligono`; sus coordenadas, no.

Diferencias deliberadas con aquel script:

- Trabaja sobre la base de datos real, la de `Settings.mongodb_database`.
- **No crea** fincas ni parcelas: solo delimita, por código, las parcelas de
  demostración que ya estén ahí. Repetirlo actualiza su propia geometría, pero
  nunca toca un contorno dibujado a mano ni importado de un archivo. Si falta
  alguna, lo dice y sigue. Sembrar entidades nuevas es tarea de `init_db`;
  mezclar las dos cosas es cómo se acaba con parcelas duplicadas en producción.
- Escribe a través de `store.update()`, así que respeta el versionado y deja
  rastro en la auditoría igual que si alguien las hubiera dibujado a mano.
- Sin `--confirm` hace una pasada en seco y no toca nada.

Uso:
    python -m scripts.seed_geo_demo             # simulacro
    python -m scripts.seed_geo_demo --confirm   # escribe
"""

import argparse
import logging

from bson import ObjectId

from app.config import get_settings
from app.database import create_mongo_client
from app.platform.geo import centroid, polygon_area_ha, validate_geometry
from app.platform.store import now, update

logging.basicConfig(level=logging.INFO, format="%(levelname)s: %(message)s")
logger = logging.getLogger(__name__)

# `store.update()` escribe `actor_id` en el outbox de auditoría: un `_id: None`
# dejaría los cambios de la semilla sin autor identificable. Se usa un ObjectId
# fijo y un correo del sistema, no un usuario real (el actor no inicia sesión).
ACTOR = {
    "_id": ObjectId("000000000000000000000001"),
    "nombre": "Semilla geovisor",
    "correo": "sistema@local",
    "rol": "administrador",
}


def poligono(esquina_suroeste, esquina_noreste):
    """GeoJSON Polygon rectangular y cerrado a partir de dos esquinas."""
    oeste, sur = esquina_suroeste
    este, norte = esquina_noreste
    return {
        "type": "Polygon",
        "coordinates": [[[oeste, sur], [este, sur], [este, norte], [oeste, norte], [oeste, sur]]],
    }


def cuadro(centro, lado_grados=0.0045):
    """Rectángulo centrado en un punto; ~25 ha con el lado por defecto."""
    lon, lat = centro
    mitad = lado_grados / 2
    return poligono([lon - mitad, lat - mitad], [lon + mitad, lat + mitad])


# Zona cacaotera de El Oro: Machala, El Guabo, Pasaje y Santa Rosa. Son las
# coordenadas que Vladimir usó en `feat/geovisor-territorial`, y son las
# correctas: es la provincia del proyecto y de la universidad. Las que traía
# `init_geo_db.py` apuntaban a Los Ríos, a unos 250 km, porque venían de un
# script generado que nadie revisó contra el terreno real.
#
# Allí son puntos y aquí polígonos porque una parcela sin superficie no permite
# calcular área ni colorear una coropleta; el centro de cada uno es su punto.
CENTROS_DEMO = {
    "PAR-001": [-79.9145, -3.2891],  # Machala Sur, junto a la UTMACH
    "PAR-002": [-79.8250, -3.2295],  # El Guabo — Barbones
    "PAR-003": [-79.8070, -3.3256],  # Pasaje — Loma de Franco
    "PAR-004": [-79.8325, -3.2420],  # El Guabo
    "PAR-005": [-79.7980, -3.3325],  # Pasaje
    "PAR-006": [-79.9615, -3.4485],  # Santa Rosa
}

GEOMETRIAS_DEMO = {codigo: cuadro(centro) for codigo, centro in CENTROS_DEMO.items()}


def sembrar(db, *, confirmar):
    aplicadas = omitidas = ausentes = 0
    for codigo, geometria in GEOMETRIAS_DEMO.items():
        parcela = db.parcelas.find_one({"codigo": codigo})
        if not parcela:
            logger.warning("%s no existe; ejecuta init_db primero. No se crea aquí.", codigo)
            ausentes += 1
            continue
        # Solo se reescribe lo que puso esta misma semilla. Un contorno
        # dibujado a mano o importado de un archivo representa trabajo de una
        # persona sobre terreno real, y ningún script de demostración tiene
        # por qué pisarlo; en cambio, actualizar sus propios datos de ejemplo
        # —al corregir las coordenadas, por ejemplo— es exactamente su tarea.
        if parcela.get("geometria") and parcela.get("geometria_origen") != "semilla":
            logger.info(
                "%s está delimitada a mano (origen: %s); no se toca.",
                codigo,
                parcela.get("geometria_origen", "desconocido"),
            )
            omitidas += 1
            continue
        if parcela.get("geometria"):
            logger.info("%s se actualiza: ya tenía geometría de semilla.", codigo)

        validada = validate_geometry(geometria)
        area = polygon_area_ha(validada)
        if not confirmar:
            logger.info("[simulacro] %s -> %.4f ha", codigo, area)
            aplicadas += 1
            continue

        update(
            db,
            "parcelas",
            parcela,
            {
                "geometria": validada,
                "area_ha": area,
                "centroide": centroid(validada),
                "geometria_origen": "semilla",
                "geometria_actualizada_en": now(),
            },
            ACTOR,
            "parcela.geometria_actualizada",
            parcela.get("version", 1),
        )
        logger.info("%s delimitada: %.4f ha", codigo, area)
        aplicadas += 1

    logger.info(
        "%s: %d delimitadas o actualizadas, %d delimitadas a mano (intactas), %d ausentes.",
        "Hecho" if confirmar else "Simulacro",
        aplicadas,
        omitidas,
        ausentes,
    )
    return aplicadas


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--confirm", action="store_true", help="escribir de verdad; sin él solo informa"
    )
    args = parser.parse_args()
    settings = get_settings()
    with create_mongo_client(settings) as client:
        if not args.confirm:
            logger.info(
                "Simulacro sobre '%s'. Añade --confirm para escribir.", settings.mongodb_database
            )
        sembrar(client[settings.mongodb_database], confirmar=args.confirm)


if __name__ == "__main__":
    main()
