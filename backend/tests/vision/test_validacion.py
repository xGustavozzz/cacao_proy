"""Fixtures sintéticas: estas imágenes no representan muestras agrícolas."""

from io import BytesIO
from struct import pack
from unittest.mock import patch
from zlib import compress, crc32

import pytest
from PIL import Image, ImageFile

from app.vision import VisionInputError, preprocesamiento, validate_image


def image_bytes(image_format="PNG", size=(24, 16)):
    with BytesIO() as buffer, Image.new("RGB", size, (100, 60, 20)) as image:
        image.save(buffer, format=image_format)
        return buffer.getvalue()


def png_chunk(kind, data):
    return pack(">I", len(data)) + kind + data + pack(">I", crc32(kind + data))


def png_with_header(width, height, pixels=None):
    """Cabecera controlada sin reservar una matriz grande de píxeles."""
    header = pack(">IIBBBBB", width, height, 8, 2, 0, 0, 0)
    data = compress(b"\x00\x10\x20\x30") if pixels is None else pixels
    return (
        b"\x89PNG\r\n\x1a\n"
        + png_chunk(b"IHDR", header)
        + png_chunk(b"IDAT", data)
        + png_chunk(b"IEND", b"")
    )


@pytest.mark.parametrize("image_format,expected", [("JPEG", "jpeg"), ("PNG", "png")])
def test_valid_image_returns_actual_format_and_dimensions(image_format, expected):
    assert validate_image(image_bytes(image_format)) == {
        "formato": expected,
        "ancho": 24,
        "alto": 16,
    }


def test_error_is_a_value_error():
    assert issubclass(VisionInputError, ValueError)


@pytest.mark.parametrize("value", [None, "foto.png", bytearray(b"datos")])
def test_only_bytes_are_accepted(value):
    with pytest.raises(VisionInputError, match="bytes"):
        validate_image(value)


def test_empty_file_is_rejected():
    with pytest.raises(VisionInputError, match="vacío"):
        validate_image(b"")


@pytest.mark.parametrize("data", [b"esto no es una foto.jpg", b"\xff\xd8\xff\xe0"])
def test_text_and_signatures_without_image_content_are_rejected(data):
    with pytest.raises(VisionInputError, match="JPEG o PNG"):
        validate_image(data)


@pytest.mark.parametrize("image_format", ["GIF", "BMP"])
def test_other_real_image_formats_are_rejected(image_format):
    with pytest.raises(VisionInputError, match="JPEG o PNG"):
        validate_image(image_bytes(image_format))


@pytest.mark.parametrize(
    "image_format,removed_bytes",
    [("JPEG", 2), ("JPEG", 40), ("PNG", 2), ("PNG", 4), ("PNG", 8), ("PNG", 12)],
)
def test_truncated_image_is_rejected(image_format, removed_bytes):
    data = image_bytes(image_format)
    with pytest.raises(VisionInputError, match="corrupto|incompleto"):
        validate_image(data[:-removed_bytes])


@pytest.mark.parametrize("chunk", [b"IDAT", b"IEND"])
def test_png_with_corrupt_checksum_is_rejected(chunk):
    data = bytearray(image_bytes())
    position = data.index(chunk)
    length = int.from_bytes(data[position - 4 : position], "big")
    data[position + 4 + length] ^= 1  # CRC incorrecto con píxeles decodificables.
    with pytest.raises(VisionInputError, match="corrupto|incompleto"):
        validate_image(bytes(data))


def test_png_with_valid_checksums_but_invalid_pixels_is_rejected():
    with pytest.raises(VisionInputError, match="corrupto|incompleto"):
        validate_image(png_with_header(1, 1, pixels=b"no es un flujo zlib"))


def test_valid_file_at_exact_five_mib_is_accepted():
    data = image_bytes()
    padded = data + b"\x00" * (5 * 1024 * 1024 - len(data))
    assert validate_image(padded) == {"formato": "png", "ancho": 24, "alto": 16}


def test_file_over_five_mib_is_rejected_before_opening_it():
    data = b"\x00" * (5 * 1024 * 1024 + 1)
    with patch.object(Image, "open", side_effect=AssertionError("No debe abrirse")):
        with pytest.raises(VisionInputError, match="5 MiB"):
            validate_image(data)


def test_pixel_limit_includes_its_exact_boundary(monkeypatch):
    # Reducir el límite para comprobar el borde con una imagen real pequeña.
    monkeypatch.setattr(preprocesamiento, "MAX_IMAGE_PIXELS", 400)
    assert validate_image(image_bytes(size=(20, 20)))["ancho"] == 20
    with pytest.raises(VisionInputError, match="píxeles"):
        validate_image(image_bytes(size=(20, 21)))


def test_more_than_twenty_million_pixels_is_rejected_before_decoding():
    data = png_with_header(5000, 4001)
    with patch.object(Image.Image, "load", side_effect=AssertionError("No debe decodificarse")):
        with pytest.raises(VisionInputError, match="píxeles"):
            validate_image(data)


@pytest.mark.parametrize("width", [100_000_000, 200_000_000])
def test_pillow_decompression_protections_become_input_errors(width):
    original_limit = Image.MAX_IMAGE_PIXELS
    original_truncated = ImageFile.LOAD_TRUNCATED_IMAGES
    with pytest.raises(VisionInputError, match="píxeles"):
        validate_image(png_with_header(width, 1))
    assert Image.MAX_IMAGE_PIXELS == original_limit
    assert ImageFile.LOAD_TRUNCATED_IMAGES == original_truncated
