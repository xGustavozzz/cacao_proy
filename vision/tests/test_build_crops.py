"""El recorte debe usar el bbox COCO sobre la imagen ya orientada por EXIF."""

import importlib.util
import json
import sys
import tempfile
import unittest
from pathlib import Path

from PIL import Image, ImageOps

SCRIPTS = Path(__file__).resolve().parents[1] / "scripts"
sys.path.insert(0, str(SCRIPTS))
SPEC = importlib.util.spec_from_file_location("build_crops_tools", SCRIPTS / "build_crops.py")
build_crops = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(build_crops)
TEMP_ROOT = SCRIPTS.parents[1] / "tmp/vision-tests"
TEMP_ROOT.mkdir(parents=True, exist_ok=True)


def save_rotated(path, size, orientation):
    image = Image.new("RGB", size, "white")
    image.putpixel((0, 0), (255, 0, 0))
    exif = image.getexif()
    exif[274] = orientation
    path.parent.mkdir(parents=True, exist_ok=True)
    image.save(path, "JPEG", exif=exif)


def fixture(root):
    (root / "raw/a").mkdir(parents=True)
    # Sensor en horizontal (120x80); orientacion 6 la gira a vertical (80x120),
    # que es el espacio donde COCO ya registra el bbox (hallazgo de la auditoria).
    save_rotated(root / "raw/a/pod.jpg", (120, 80), orientation=6)
    report = root / "reports/full"
    report.mkdir(parents=True)
    manifest = [
        {
            "annotation_id": 1,
            "image_id": 1,
            "image_path": "a/pod.jpg",
            "source_label": "h0",
            "bbox_xywh": [0, 0, 10, 20],
            "group_id": "g0001",
            "split": "train",
            "status": "kept",
            "exclusion_reason": None,
        },
        {
            "annotation_id": 2,
            "image_id": 1,
            "image_path": "a/pod.jpg",
            "source_label": "m4",
            "bbox_xywh": [0, 0, 1, 1],
            "group_id": None,
            "split": None,
            "status": "excluded",
            "exclusion_reason": "m4_sin_mapeo_aprobado",
        },
    ]
    with (report / "manifest.jsonl").open("w", encoding="utf-8") as stream:
        for row in manifest:
            stream.write(json.dumps(row) + "\n")
    return report


class BuildCropsTests(unittest.TestCase):
    def test_crop_uses_oriented_space_not_raw_sensor_space(self):
        with tempfile.TemporaryDirectory(dir=TEMP_ROOT) as temporary:
            root = Path(temporary)
            fixture(root)
            summary = build_crops.build_crops(root, "full")
            self.assertEqual(summary["crops_generated"], 1)
            self.assertEqual(summary["crops_failed"], 0)
            crop_path = root / "crops/full/train/h0/1.jpg"
            self.assertTrue(crop_path.is_file())
            # Calculado de forma independiente con PIL, no reimplementando build_crops.
            with Image.open(root / "raw/a/pod.jpg") as raw:
                oriented_expected = ImageOps.exif_transpose(raw).convert("RGB").crop((0, 0, 10, 20))
            with Image.open(root / "raw/a/pod.jpg") as raw:
                # Mismo bbox pero SIN orientar: si build_crops dejara de aplicar
                # EXIF, el recorte real coincidiria con este en vez del orientado.
                raw_space = raw.convert("RGB").crop((0, 0, 10, 20))
            with Image.open(crop_path) as crop:
                crop_pixels = list(crop.getdata())
                self.assertEqual(crop.size, oriented_expected.size)
                self.assertEqual(crop_pixels, list(oriented_expected.getdata()))
                self.assertNotEqual(crop_pixels, list(raw_space.getdata()))

    def test_excluded_rows_are_never_cropped(self):
        with tempfile.TemporaryDirectory(dir=TEMP_ROOT) as temporary:
            root = Path(temporary)
            fixture(root)
            build_crops.build_crops(root, "full")
            self.assertFalse((root / "crops/full/train/m4").exists())

    def test_box_is_clamped_to_image_bounds(self):
        self.assertEqual(build_crops.clamp_box((-5, -5, 20, 20), 10, 10), (0, 0, 10, 10))

    def test_empty_box_after_clamp_raises(self):
        with self.assertRaises(ValueError):
            build_crops.clamp_box((50, 50, 5, 5), 10, 10)


if __name__ == "__main__":
    unittest.main()
