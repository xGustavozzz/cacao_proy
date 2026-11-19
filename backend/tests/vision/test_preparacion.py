"""Orientación y colores comprobados con imágenes sintéticas, sin datos agrícolas."""

from io import BytesIO

import pytest
from PIL import Image

from app.vision import VisionInputError, analyze_image, preprocesamiento, validate_image
from app.vision.preprocesamiento import prepare_image

COLORS = [
    (255, 0, 0),
    (0, 255, 0),
    (0, 0, 255),
    (255, 255, 0),
    (0, 255, 255),
    (255, 0, 255),
]


def encode(image, image_format="PNG", **options):
    with BytesIO() as buffer:
        image.save(buffer, format=image_format, **options)
        return buffer.getvalue()


def oriented_image(orientation, image_format="PNG"):
    with Image.new("RGB", (3, 2)) as image:
        image.putdata(COLORS)
        exif = Image.Exif()
        exif[274] = orientation
        return encode(image, image_format, exif=exif)


@pytest.mark.parametrize(
    "orientation,size,indexes",
    [
        (1, (3, 2), [0, 1, 2, 3, 4, 5]),
        (2, (3, 2), [2, 1, 0, 5, 4, 3]),
        (3, (3, 2), [5, 4, 3, 2, 1, 0]),
        (4, (3, 2), [3, 4, 5, 0, 1, 2]),
        (5, (2, 3), [0, 3, 1, 4, 2, 5]),
        (6, (2, 3), [3, 0, 4, 1, 5, 2]),
        (7, (2, 3), [5, 2, 4, 1, 3, 0]),
        (8, (2, 3), [2, 5, 1, 4, 0, 3]),
    ],
)
def test_all_exif_orientations_move_pixels_and_metadata(orientation, size, indexes):
    image, metadata = prepare_image(oriented_image(orientation))
    with image:
        assert image.mode == "RGB"
        assert image.size == size
        assert list(image.get_flattened_data()) == [COLORS[index] for index in indexes]
        assert image.getexif().get(274, 1) == 1
        assert metadata == {"formato": "png", "ancho": size[0], "alto": size[1]}


def test_jpeg_analysis_reports_oriented_dimensions_without_changing_validator_contract():
    data = oriented_image(6, "JPEG")
    assert validate_image(data) == {"formato": "jpeg", "ancho": 3, "alto": 2}
    assert analyze_image(data)["imagen"] == {"formato": "jpeg", "ancho": 2, "alto": 3}


@pytest.mark.parametrize("image_format", ["JPEG", "PNG"])
def test_preparation_keeps_rgb_dimensions_without_resizing(image_format):
    with Image.new("RGB", (24, 16), (50, 50, 50)) as source:
        data = encode(source, image_format)
    image, metadata = prepare_image(data)
    with image:
        assert image.mode == "RGB"
        assert image.size == (24, 16)
        assert metadata["ancho"] == 24
        assert metadata["alto"] == 16
        # La imagen sigue siendo utilizable después de cerrar los buffers de entrada.
        assert image.getpixel((0, 0)) == (50, 50, 50)


def test_grayscale_is_prepared_as_rgb():
    with Image.new("L", (2, 1), 72) as source:
        data = encode(source)
    image, _ = prepare_image(data)
    with image:
        assert image.mode == "RGB"
        assert image.getpixel((0, 0)) == (72, 72, 72)


@pytest.mark.parametrize(
    "pixel,expected",
    [
        ((10, 20, 30, 255), (10, 20, 30)),
        ((10, 20, 30, 0), (255, 255, 255)),
        ((255, 0, 0, 128), (255, 127, 127)),
    ],
)
def test_rgba_is_composited_on_white(pixel, expected):
    with Image.new("RGBA", (1, 1), pixel) as source:
        data = encode(source)
    image, _ = prepare_image(data)
    with image:
        assert image.mode == "RGB"
        assert image.getpixel((0, 0)) == expected


def test_grayscale_alpha_is_composited_on_white():
    with Image.new("LA", (1, 1), (70, 128)) as source:
        data = encode(source)
    image, _ = prepare_image(data)
    with image:
        assert image.getpixel((0, 0)) == (162, 162, 162)


def test_palette_transparency_is_composited_on_white():
    with Image.new("P", (2, 1)) as source:
        source.putpalette([0, 255, 0, 255, 0, 0])
        source.putdata([0, 1])
        data = encode(source, transparency=0)
    image, _ = prepare_image(data)
    with image:
        assert list(image.get_flattened_data()) == [(255, 255, 255), (255, 0, 0)]


def test_rgb_color_key_transparency_is_composited_on_white():
    with Image.new("RGB", (1, 1), (10, 20, 30)) as source:
        data = encode(source, transparency=(10, 20, 30))
    image, _ = prepare_image(data)
    with image:
        assert image.getpixel((0, 0)) == (255, 255, 255)


def test_animated_png_prepares_only_the_initial_image():
    with Image.new("RGB", (2, 1), (255, 0, 0)) as first:
        with Image.new("RGB", (2, 1), (0, 255, 0)) as second:
            data = encode(first, save_all=True, append_images=[second], duration=100)
    image, metadata = prepare_image(data)
    with image:
        assert image.getpixel((0, 0)) == (255, 0, 0)
        assert metadata == {"formato": "png", "ancho": 2, "alto": 1}


def test_analysis_returns_exact_pending_contract_and_independent_results():
    with Image.new("RGB", (24, 16)) as source:
        data = encode(source)
    expected = {
        "imagen": {"formato": "png", "ancho": 24, "alto": 16},
        "resultado": {
            "estado": "pendiente_modelo",
            "categoria": None,
            "puntuacion": None,
            "modelo_version": None,
            "mensaje": "Imagen validada. Modelo de detección pendiente de integrar.",
            "orientativo": True,
            "revision_requerida": True,
        },
    }
    assert analyze_image(data) == expected
    previous = analyze_image(data)
    previous["resultado"]["categoria"] = "valor cambiado por el llamador"
    previous["imagen"]["ancho"] = 999
    assert analyze_image(data) == expected


@pytest.mark.parametrize(
    "data",
    [b"", b"no es una imagen", b"\x00" * (5 * 1024 * 1024 + 1)],
    ids=["vacio", "texto", "exceso-bytes"],
)
def test_analysis_preserves_validation_errors(data):
    with pytest.raises(VisionInputError):
        analyze_image(data)


def test_analysis_preserves_pixel_limit(monkeypatch):
    with Image.new("RGB", (8, 8)) as source:
        data = encode(source)
    monkeypatch.setattr(preprocesamiento, "MAX_IMAGE_PIXELS", 63)
    with pytest.raises(VisionInputError, match="píxeles"):
        analyze_image(data)
