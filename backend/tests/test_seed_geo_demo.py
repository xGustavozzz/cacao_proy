"""La semilla demo identifica sus escrituras y no toca MongoDB en simulacro."""

import sys
from types import SimpleNamespace
from unittest.mock import MagicMock

from bson import ObjectId

from scripts import seed_geo_demo


def test_el_actor_de_la_semilla_es_identificable():
    """El outbox de auditoría no puede quedar con `actor_id: None`."""
    assert seed_geo_demo.ACTOR is not None
    assert seed_geo_demo.ACTOR["_id"] == ObjectId("000000000000000000000001")
    assert seed_geo_demo.ACTOR["nombre"] == "Semilla geovisor"
    assert seed_geo_demo.ACTOR["correo"] == "sistema@local"
    assert seed_geo_demo.ACTOR["rol"] == "administrador"


def test_el_simulacro_no_instancia_mongo_ni_escribe(monkeypatch):
    """Sin `--confirm`, `main()` solo lee: ni cliente Mongo real ni `update_one`."""
    monkeypatch.setattr(sys, "argv", ["seed_geo_demo"])
    monkeypatch.setattr(
        seed_geo_demo,
        "get_settings",
        lambda: SimpleNamespace(mongodb_uri="mongodb://fake:27017", mongodb_database="cacao_test"),
    )

    fake_db = MagicMock()
    fake_db.parcelas.find_one.side_effect = lambda q: (
        {"_id": ObjectId(), "codigo": "PAR-001", "version": 1} if q["codigo"] == "PAR-001" else None
    )
    fake_client = MagicMock()
    fake_client.__enter__.return_value.__getitem__.return_value = fake_db
    # Se sustituye el constructor en `app.database`: `create_mongo_client` lo
    # invoca, pero nunca se abre una conexión ni se ejecuta una escritura.
    fake_mongo_client = MagicMock(return_value=fake_client)
    fake_update = MagicMock()
    monkeypatch.setattr("app.database.MongoClient", fake_mongo_client)
    monkeypatch.setattr(seed_geo_demo, "update", fake_update)

    seed_geo_demo.main()

    assert fake_mongo_client.call_args.args == ("mongodb://fake:27017",)
    fake_update.assert_not_called()
    fake_db.parcelas.update_one.assert_not_called()
    fake_db.auditoria.update_one.assert_not_called()


def test_la_escritura_usa_el_actor_de_la_semilla(monkeypatch):
    """Cuando se confirma, el actor viaja a `store.update()` con su ObjectId."""
    fake_db = MagicMock()
    fake_db.parcelas.find_one.side_effect = lambda q: (
        {"_id": ObjectId(), "codigo": "PAR-001", "version": 1} if q["codigo"] == "PAR-001" else None
    )
    fake_update = MagicMock()
    monkeypatch.setattr(seed_geo_demo, "update", fake_update)

    seed_geo_demo.sembrar(fake_db, confirmar=True)

    assert fake_update.call_count == 1
    assert fake_update.call_args.args[4] == seed_geo_demo.ACTOR
