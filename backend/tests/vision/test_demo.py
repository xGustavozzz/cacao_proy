"""Contrato del comando demostrativo con archivos sintéticos temporales."""

import json

from PIL import Image

from scripts.vision_inspect import main


def test_demo_prints_analysis_as_json(tmp_path, capsys):
    path = tmp_path / "sintetica.png"
    with Image.new("RGB", (24, 16)) as image:
        image.save(path)

    assert main([str(path)]) == 0
    captured = capsys.readouterr()
    result = json.loads(captured.out)
    assert captured.err == ""
    assert result["imagen"] == {"formato": "png", "ancho": 24, "alto": 16}
    assert result["resultado"]["estado"] == "pendiente_modelo"
    assert result["resultado"]["categoria"] is None
    assert result["resultado"]["puntuacion"] is None


def test_demo_rejects_text_with_a_photo_filename(tmp_path, capsys):
    path = tmp_path / "cacao_sano.jpg"
    path.write_bytes(b"esto es texto, no una fotografia")

    assert main([str(path)]) == 1
    captured = capsys.readouterr()
    assert captured.out == ""
    assert "JPEG o PNG" in json.loads(captured.err)["error"]


def test_demo_reports_unreadable_file(tmp_path, capsys):
    assert main([str(tmp_path / "no-existe.png")]) == 2
    captured = capsys.readouterr()
    assert captured.out == ""
    assert "leer" in json.loads(captured.err)["error"]


def test_demo_rejects_oversized_file(tmp_path, capsys):
    path = tmp_path / "excesiva.png"
    path.write_bytes(b"\x00" * (5 * 1024 * 1024 + 1))

    assert main([str(path)]) == 1
    captured = capsys.readouterr()
    assert captured.out == ""
    assert "5 MiB" in json.loads(captured.err)["error"]
