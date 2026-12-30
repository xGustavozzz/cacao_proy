"""Inicialización idempotente de la base de datos MongoDB y directorios de almacenamiento."""

import logging
import sys
from typing import Optional

from pymongo import ASCENDING, DESCENDING, MongoClient
from pymongo.database import Database
from pymongo.errors import PyMongoError

from app.config import Settings, get_settings

logging.basicConfig(level=logging.INFO, format="%(levelname)s: %(message)s")
logger = logging.getLogger(__name__)

PARCELAS_DEMO = [
    {
        "codigo": "PAR-001",
        "nombre": "Parcela demostrativa 1",
        "ubicacion": "Escenario simulado",
        "simulada": True,
    },
    {
        "codigo": "PAR-002",
        "nombre": "Parcela demostrativa 2",
        "ubicacion": "Escenario simulado",
        "simulada": True,
    },
    {
        "codigo": "PAR-003",
        "nombre": "Parcela demostrativa 3",
        "ubicacion": "Escenario simulado",
        "simulada": True,
    },
]


def configurar_colecciones_e_indices(db: Database) -> None:
    """Prepara índices necesarios para parcelas y observaciones."""
    # 1. Parcelas: código único para garantizar idempotencia
    db.parcelas.create_index(
        [("codigo", ASCENDING)],
        unique=True,
        name="idx_parcelas_codigo_unique",
    )
    logger.info("Índice único en 'parcelas.codigo' asegurado.")

    # 2. Observaciones:
    # - Índice para orden general por fecha descendente y desempate por _id
    db.observaciones.create_index(
        [("fecha", DESCENDING), ("_id", DESCENDING)],
        name="idx_observaciones_fecha_id_desc",
    )
    # - Índice compuesto para consultas filtradas por parcela y rango de fechas
    db.observaciones.create_index(
        [("parcela_id", ASCENDING), ("fecha", DESCENDING)],
        name="idx_observaciones_parcela_fecha",
    )
    logger.info("Índices en 'observaciones' asegurados.")


def sembrar_parcelas_demo(db: Database) -> int:
    """Inserta o actualiza las parcelas de demostración de forma idempotente."""
    modificados = 0
    for parcela in PARCELAS_DEMO:
        resultado = db.parcelas.update_one(
            {"codigo": parcela["codigo"]},
            {"$setOnInsert": parcela},
            upsert=True,
        )
        if resultado.upserted_id or resultado.modified_count > 0:
            modificados += 1
    logger.info("Parcelas simuladas sincronizadas (%d procesadas).", len(PARCELAS_DEMO))
    return modificados


def inicializar_almacenamiento(settings: Settings) -> None:
    """Asegura la existencia del directorio local para fotografías."""
    settings.storage_dir.mkdir(parents=True, exist_ok=True)
    logger.info("Directorio de almacenamiento verificado: %s", settings.storage_dir)


def host_redactado(uri: str) -> str:
    """Devuelve solo los hosts de la URI: sin usuario, contraseña, ruta ni opciones."""
    resto = uri.split("://", 1)[-1]
    hosts = resto.rsplit("@", 1)[-1].split("/", 1)[0].split("?", 1)[0]
    return hosts or "<desconocido>"


def init_db(settings: Optional[Settings] = None) -> bool:
    """Función principal de inicialización de base de datos."""
    cfg = settings or get_settings()
    host = host_redactado(cfg.mongodb_uri)
    logger.info(
        "Conectando a MongoDB en: %s, base de datos: %s",
        host,
        cfg.mongodb_database,
    )

    try:
        with MongoClient(
            cfg.mongodb_uri,
            serverSelectionTimeoutMS=2000,
            connectTimeoutMS=2000,
            socketTimeoutMS=2000,
        ) as client:
            db = client[cfg.mongodb_database]
            db.command("ping")

            configurar_colecciones_e_indices(db)
            from scripts.bootstrap_platform import configure

            configure(db)
            sembrar_parcelas_demo(db)
            inicializar_almacenamiento(cfg)

        logger.info("Inicialización completada exitosamente.")
        return True
    except PyMongoError as exc:
        # No se registra el mensaje de la excepción: puede incluir la URI con
        # credenciales. El tipo de error basta para diagnosticar.
        logger.error(
            "Error al conectar o inicializar MongoDB en %s (base de datos: %s): %s",
            host,
            cfg.mongodb_database,
            type(exc).__name__,
        )
        return False


if __name__ == "__main__":
    exito = init_db()
    if not exito:
        sys.exit(1)
