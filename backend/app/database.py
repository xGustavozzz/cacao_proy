"""Conexión y dependencias para MongoDB."""

from typing import Generator

from fastapi import Depends
from pymongo import MongoClient
from pymongo.database import Database

from app.config import Settings, get_settings


def create_mongo_client(settings: Settings) -> MongoClient:
    return MongoClient(
        settings.mongodb_uri,
        tz_aware=True,
        serverSelectionTimeoutMS=2000,
        connectTimeoutMS=2000,
        socketTimeoutMS=2000,
    )


def get_db(settings: Settings = Depends(get_settings)) -> Generator[Database, None, None]:
    """Dependencia inyectable que provee la base de datos de MongoDB."""
    client = create_mongo_client(settings)
    try:
        yield client[settings.mongodb_database]
    finally:
        client.close()
