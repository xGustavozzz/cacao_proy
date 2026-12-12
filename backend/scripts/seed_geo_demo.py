"""Añadir geometría de demostración a las parcelas que ya existen.

Sustituye a `init_geo_db.py`, que no se llegó a integrar y no servía de base:
escribía en otra base de datos (`cacao_geo` en vez de la real), identificaba las
parcelas por código en vez de por `ObjectId`, inventaba una colección
`recorridos` que el modelo no tiene, y guardaba GeoJSON en `ubicacion`, que en
el modelo real es texto descriptivo. Conectarlo habría corrompido datos. De él
sobreviven las coordenadas de Quevedo y Mocache y el helper `poligono`.

Diferencias deliberadas con aquel script:

- Trabaja sobre la base de datos real, la de `Settings.mongodb_database`.
- **No crea** fincas ni parcelas: solo delimita, por código, las parcelas de
  demostración que ya estén ahí. Si falta alguna, lo dice y sigue. Sembrar entidades nuevas
  es tarea de `init_db`; mezclar las dos cosas es cómo se acaba con parcelas
  duplicadas en producción.
- Escribe a través de `store.update()`, así que respeta el versionado y deja
  rastro en la auditoría igual que si alguien las hubiera dibujado a mano.
- Sin `--confirm` hace una pasada en seco y no toca nada.

Uso:
    python -m scripts.seed_geo_demo             # simulacro
    python -m scripts.seed_geo_demo --confirm   # escribe
"""

import argparse
import logging

from app.config import get_settings
from app.database import create_mongo_client
from app.platform.geo import centroid, polygon_area_ha, validate_geometry
from app.platform.store import now, update

logging.basicConfig(level=logging.INFO, format="%(levelname)s: %(message)s")
logger = logging.getLogger(__name__)

ACTOR = {"_id": None, "nombre": "semilla geográfica"}


def poligono(esquina_suroeste, esquina_noreste):
    """GeoJSON Polygon rectangular y cerrado a partir de dos esquinas."""
    oeste, sur = esquina_suroeste
    este, norte = esquina_noreste
    return {
        "type": "Polygon",
        "coordinates": [[[oeste, sur], [este, sur], [este, norte], [oeste, norte], [oeste, sur]]],
    }


# Rectángulos en la zona cacaotera de Los Ríos, alrededor de Quevedo y
# Mocache; las coordenadas vienen del script anterior. Se mantienen contiguos y
# a escala creíble (unas 20 a 30 ha cada uno) para que el mapa de demostración
# se parezca a un predio real y no a un tablero de ajedrez.
GEOMETRIAS_DEMO = {
    "PAR-001": poligono([-79.4660, -1.0245], [-79.4600, -1.0200]),
    "PAR-002": poligono([-79.4660, -1.0200], [-79.4600, -1.0160]),
    "PAR-003": poligono([-79.4600, -1.0245], [-79.4540, -1.0200]),
    "PAR-004": poligono([-79.4600, -1.0200], [-79.4540, -1.0160]),
    "PAR-005": poligono([-79.5080, -1.0080], [-79.5020, -1.0020]),
    "PAR-006": poligono([-79.5020, -1.0080], [-79.4960, -1.0020]),
}


def sembrar(db, *, confirmar):
    aplicadas = omitidas = ausentes = 0
    for codigo, geometria in GEOMETRIAS_DEMO.items():
        parcela = db.parcelas.find_one({"codigo": codigo})
        if not parcela:
            logger.warning("%s no existe; ejecuta init_db primero. No se crea aquí.", codigo)
            ausentes += 1
            continue
        if parcela.get("geometria"):
            logger.info("%s ya está delimitada; no se sobrescribe.", codigo)
            omitidas += 1
            continue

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
        "%s: %d delimitadas, %d ya tenían geometría, %d ausentes.",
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
