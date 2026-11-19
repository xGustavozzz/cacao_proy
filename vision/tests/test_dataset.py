"""Protecciones de integridad y rutas sin red ni dataset externo."""

import importlib.util
import tempfile
import unittest
import zipfile
from pathlib import Path
from unittest.mock import patch

SCRIPT = Path(__file__).resolve().parents[1] / "scripts/dataset.py"
SPEC = importlib.util.spec_from_file_location("dataset_tools", SCRIPT)
dataset = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(dataset)


TEMP_ROOT = SCRIPT.parents[2] / "tmp/vision-tests"
TEMP_ROOT.mkdir(parents=True, exist_ok=True)


class DatasetIntegrityTests(unittest.TestCase):
    def test_server_ignoring_range_is_rejected_without_reading_body(self):
        from unittest.mock import MagicMock

        response = MagicMock()
        response.__enter__.return_value = response
        response.status = 200
        with patch.object(dataset.urllib.request, "urlopen", return_value=response):
            with self.assertRaisesRegex(ValueError, "rango HTTP"):
                dataset.read_range(0, 20)
        response.read.assert_not_called()

    def test_incomplete_range_is_rejected(self):
        from unittest.mock import MagicMock

        response = MagicMock()
        response.__enter__.return_value = response
        response.status = 206
        response.headers = {"Content-Range": f"bytes 0-20/{dataset.SOURCE['size']}"}
        response.read.return_value = b"short"
        with patch.object(dataset.urllib.request, "urlopen", return_value=response):
            with self.assertRaisesRegex(ValueError, "incompleta"):
                dataset.read_range(0, 20)

    def test_reject_paths_outside_destination_on_windows_and_posix(self):
        with tempfile.TemporaryDirectory(dir=TEMP_ROOT) as temporary:
            root = Path(temporary)
            for name in ("../escape.jpg", "/escape.jpg", "C:/escape.jpg", "x\\..\\escape.jpg"):
                with self.subTest(name=name), self.assertRaises(ValueError):
                    dataset.safe_target(root, name)
            self.assertEqual(
                dataset.safe_target(root, "images/fruit.jpg"), root.resolve() / "images/fruit.jpg"
            )

    def test_crc_rejects_modified_remote_member(self):
        with tempfile.TemporaryDirectory(dir=TEMP_ROOT) as temporary:
            path = Path(temporary) / "test.zip"
            with zipfile.ZipFile(path, "w", compression=zipfile.ZIP_STORED) as archive:
                archive.writestr("images/test.jpg", b"correct image bytes")
            with zipfile.ZipFile(path) as archive:
                info = archive.getinfo("images/test.jpg")
            blob = path.read_bytes()
            with patch.object(dataset, "read_range", return_value=blob):
                self.assertEqual(dataset.remote_member(info), b"correct image bytes")
            changed = blob.replace(b"correct image bytes", b"altered image bytes")
            with patch.object(dataset, "read_range", return_value=changed):
                with self.assertRaisesRegex(ValueError, "CRC"):
                    dataset.remote_member(info)

    def test_deflated_member_has_expected_length_and_crc(self):
        with tempfile.TemporaryDirectory(dir=TEMP_ROOT) as temporary:
            path = Path(temporary) / "test.zip"
            content = b"annotation" * 1000
            with zipfile.ZipFile(path, "w", compression=zipfile.ZIP_DEFLATED) as archive:
                archive.writestr("COCO_annotations/test.json", content)
            with zipfile.ZipFile(path) as archive:
                info = archive.getinfo("COCO_annotations/test.json")
            with patch.object(dataset, "read_range", return_value=path.read_bytes()):
                self.assertEqual(dataset.remote_member(info), content)

    def test_never_overwrite_different_local_source(self):
        with tempfile.TemporaryDirectory(dir=TEMP_ROOT) as temporary:
            root = Path(temporary)
            info = zipfile.ZipInfo("images/test.jpg")
            dataset.save_member(root, info, b"original")
            with self.assertRaisesRegex(ValueError, "diferente"):
                dataset.save_member(root, info, b"changed")
            self.assertEqual((root / info.filename).read_bytes(), b"original")

    def test_partial_archive_never_marked_verified(self):
        with tempfile.TemporaryDirectory(dir=TEMP_ROOT) as temporary:
            root = Path(temporary)
            (root / "source").mkdir()
            path = root / "source" / (dataset.SOURCE["archive"] + ".part")
            path.write_bytes(b"partial")
            with self.assertRaisesRegex(ValueError, "incompleto"):
                dataset.verify_archive(root)
            self.assertFalse((root / "source/archive-verification.json").exists())


if __name__ == "__main__":
    unittest.main()
