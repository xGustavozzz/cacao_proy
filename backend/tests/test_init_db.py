"""Pruebas de la inicialización idempotente de la base de datos."""

import logging
from unittest.mock import MagicMock, patch

from pymongo.errors import ServerSelectionTimeoutError

from app.config import Settings
from scripts.init_db import (
    PARCELAS_DEMO,
    configurar_colecciones_e_indices,
    init_db,
    sembrar_parcelas_demo,
)


def test_configurar_colecciones_e_indices():
    mock_db = MagicMock()
    configurar_colecciones_e_indices(mock_db)

    # Verifica que se crea el índice único en parcelas
    mock_db.parcelas.create_index.assert_called_once()
    args, kwargs = mock_db.parcelas.create_index.call_args
    assert kwargs.get("unique") is True

    # Verifica que se crean los índices en observaciones
    assert mock_db.observaciones.create_index.call_count == 2


def test_sembrar_parcelas_demo_upsert():
    mock_db = MagicMock()
    mock_result = MagicMock()
    mock_result.upserted_id = "fake_id"
    mock_result.modified_count = 0
    mock_db.parcelas.update_one.return_value = mock_result

    modificados = sembrar_parcelas_demo(mock_db)

    assert modificados == len(PARCELAS_DEMO)
    assert mock_db.parcelas.update_one.call_count == len(PARCELAS_DEMO)
    for call in mock_db.parcelas.update_one.call_args_list:
        args, kwargs = call
        assert kwargs.get("upsert") is True


def test_init_db_success(tmp_path):
    settings = Settings(
        mongodb_uri="mongodb://fake:27017",
        mongodb_database="cacao_test",
        storage_dir=tmp_path / "images",
        _env_file=None,
    )
    with patch("scripts.init_db.MongoClient") as mock_client:
        mock_instance = MagicMock()
        mock_client.return_value.__enter__.return_value = mock_instance

        exito = init_db(settings)

        assert exito is True
        assert (tmp_path / "images").exists()


def test_init_db_failure_returns_false():
    settings = Settings(
        mongodb_uri="mongodb://fake:27017",
        mongodb_database="cacao_test",
        _env_file=None,
    )
    with patch("scripts.init_db.MongoClient") as mock_client:
        mock_client.return_value.__enter__.side_effect = ServerSelectionTimeoutError("Timeout")

        exito = init_db(settings)

        assert exito is False


def test_init_db_no_expone_credenciales_de_la_uri_en_logs(tmp_path, caplog):
    settings = Settings(
        mongodb_uri="mongodb://usuario:secreto-super@db.example.test:27017/cacao?authSource=admin",
        mongodb_database="cacao_test",
        storage_dir=tmp_path / "images",
        _env_file=None,
    )
    with caplog.at_level(logging.INFO, logger="scripts.init_db"):
        with patch("scripts.init_db.MongoClient") as mock_client:
            mock_client.return_value.__enter__.side_effect = ServerSelectionTimeoutError(
                "fallo mongodb://usuario:secreto-super@db.example.test:27017"
            )

            assert init_db(settings) is False

    assert "secreto-super" not in caplog.text
    assert "usuario" not in caplog.text
    assert "db.example.test:27017" in caplog.text
    assert "cacao_test" in caplog.text
