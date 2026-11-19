"""Clasificación real opcional: nunca requiere torch si no hay modelo configurado."""

from io import BytesIO

import pytest
from PIL import Image

from app.vision import predictor


def _limpiar_cache():
    # defensivo: algunas pruebas reemplazan _cargar_modelo por un stub sin cache_clear.
    getattr(predictor._cargar_modelo, "cache_clear", lambda: None)()


@pytest.fixture(autouse=True)
def _limpiar_cache_modelo():
    _limpiar_cache()
    yield
    _limpiar_cache()


def _imagen_sintetica() -> bytes:
    with BytesIO() as buffer:
        with Image.new("RGB", (4, 4), (10, 20, 30)) as image:
            image.save(buffer, format="PNG")
        return buffer.getvalue()


def test_no_requiere_modelo_configurado(monkeypatch):
    monkeypatch.setattr(
        predictor, "get_settings", lambda: type("S", (), {"vision_model_path": None})()
    )
    assert predictor._cargar_modelo() is None
    resultado = predictor.analyze_image(_imagen_sintetica())
    assert resultado["resultado"]["estado"] == "pendiente_modelo"
    assert resultado["resultado"]["revision_requerida"] is True


def test_archivo_configurado_pero_inexistente_no_falla(monkeypatch, tmp_path):
    ruta = tmp_path / "no-existe.pt"
    monkeypatch.setattr(
        predictor, "get_settings", lambda: type("S", (), {"vision_model_path": ruta})()
    )
    assert predictor._cargar_modelo() is None
    resultado = predictor.analyze_image(_imagen_sintetica())
    assert resultado["resultado"]["estado"] == "pendiente_modelo"


def test_modelo_cargado_produce_resultado_clasificado(monkeypatch):
    """No usa torch: el stub de prediccion simula el contrato que expone _cargar_modelo."""

    def prediccion_falsa(image):
        assert image.mode == "RGB"
        return "m1", 0.73

    falso = predictor._ModeloCargado(predict=prediccion_falsa, version="efficientnet_b0-test")
    monkeypatch.setattr(predictor, "_cargar_modelo", lambda: falso)

    resultado = predictor.analyze_image(_imagen_sintetica())["resultado"]
    assert resultado["estado"] == "clasificado"
    assert resultado["categoria"] == "m1"
    assert resultado["puntuacion"] == 0.73
    assert resultado["modelo_version"] == "efficientnet_b0-test"
    assert resultado["orientativo"] is True
    # Nunca debe quedar en False: ningun umbral evaluado elimina el riesgo de
    # falsos negativos (ver docs/entrenamiento-moniliasis.md).
    assert resultado["revision_requerida"] is True
    assert "evaluación interna" in resultado["mensaje"]


def test_arquitectura_no_soportada_se_registra_y_cae_a_pendiente(monkeypatch, tmp_path):
    pesos = tmp_path / "modelo.pt"
    pesos.write_bytes(b"no es un checkpoint real")
    metadatos = tmp_path / "modelo.json"
    metadatos.write_text(
        '{"classes": ["h0", "m1"], "architecture": "arquitectura-inventada"}', encoding="utf-8"
    )
    monkeypatch.setattr(
        predictor, "get_settings", lambda: type("S", (), {"vision_model_path": pesos})()
    )
    assert predictor._cargar_modelo() is None
