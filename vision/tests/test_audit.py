"""Evitar entrenar con etiquetas de carpetas o llamar completa a una muestra."""

import importlib.util
import json
import sys
import tempfile
import unittest
from pathlib import Path

SCRIPTS = Path(__file__).resolve().parents[1] / "scripts"
sys.path.insert(0, str(SCRIPTS))
SPEC = importlib.util.spec_from_file_location("audit_tools", SCRIPTS / "audit_dataset.py")
audit = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(audit)
TEMP_ROOT = SCRIPTS.parents[1] / "tmp/vision-tests"
TEMP_ROOT.mkdir(parents=True, exist_ok=True)


def fixture(root):
    annotation_root = root / "sample/CocoaMoniliaDataSet/COCO_annotations"
    annotation_root.mkdir(parents=True)
    inventory = []
    for label in ("h0", "m1", "m2", "m3"):
        filename = f"{label}.jpg"
        image = {"id": 1, "file_name": filename, "width": 10, "height": 10}
        data = {
            "images": [image],
            "categories": [{"id": 1, "name": label}, {"id": 2, "name": "m4"}],
            "annotations": [{"id": 1, "image_id": 1, "category_id": 1, "bbox": [0, 0, 8, 8]}],
        }
        if label == "h0":
            data["annotations"].append(
                {"id": 2, "image_id": 1, "category_id": 2, "bbox": [1, 1, 4, 4]}
            )
            data["images"].append({**image, "id": 2})
        (annotation_root / f"instances_{label}.json").write_text(json.dumps(data), encoding="utf-8")
        inventory.append(
            {
                "path": f"CocoaMoniliaDataSet/cocoapods_images/{label}/{filename}",
                "size": 100,
                "crc32": f"{len(inventory):08x}",
            }
        )
    (root / "source").mkdir()
    (root / "source/zip-inventory.json").write_text(json.dumps(inventory), encoding="utf-8")


class AuditTests(unittest.TestCase):
    def test_mixed_objects_and_unknown_class_never_become_folder_labels(self):
        with tempfile.TemporaryDirectory(dir=TEMP_ROOT) as temporary:
            root = Path(temporary)
            fixture(root)
            report = audit.audit(root, "sample")
            self.assertEqual(report["annotations_per_source_label"]["m4"], 1)
            self.assertEqual(report["unmapped_annotations"][0]["source_label"], "m4")
            self.assertEqual(report["mixed_label_image_references"], 1)
            self.assertEqual(len(report["repeated_file_references"]), 1)
            self.assertEqual(report["local_images_decoded"], 0)
            self.assertEqual(report["image_references_coco"], 5)
            self.assertEqual(report["distinct_image_paths_coco"], 4)
            self.assertFalse(report["training_ready"])

    def test_full_audit_marks_missing_pixels_as_errors(self):
        with tempfile.TemporaryDirectory(dir=TEMP_ROOT) as temporary:
            root = Path(temporary)
            fixture(root)
            (root / "sample").rename(root / "raw")
            report = audit.audit(root, "full")
            missing = [
                error for error in report["errors"] if error["kind"] == "image_not_downloaded"
            ]
            self.assertEqual(len(missing), 4)
            self.assertFalse(report["training_ready"])

    def test_crc_candidate_is_not_reported_as_sha_confirmed_without_pixels(self):
        with tempfile.TemporaryDirectory(dir=TEMP_ROOT) as temporary:
            root = Path(temporary)
            listing = root / "source/published-splits"
            listing.mkdir(parents=True)
            for split, content in (("train", "a.jpg\n"), ("test", "b.jpg\n"), ("val", "")):
                (listing / f"{split}.txt").write_text(content, encoding="utf-8")
            inventory = [
                {"path": name, "size": 10, "crc32": "00000000"} for name in ("a.jpg", "b.jpg")
            ]
            report = audit.audit_published_splits(root, inventory, {})
            self.assertEqual(len(report["crc_size_cross_partition_candidates"]), 1)
            self.assertEqual(report["sha256_confirmed_cross_partition_duplicates"], [])
            self.assertEqual(report["status"], "not_proven_independent")
            verified = audit.audit_published_splits(
                root, inventory, {"a.jpg": {"sha256": "same"}, "b.jpg": {"sha256": "same"}}
            )
            self.assertEqual(verified["status"], "leakage_confirmed")

    def test_reject_bad_bounding_boxes(self):
        for box in ([-1, 0, 3, 3], [0, 0, 11, 3], [0, 0, 0, 3], [float("nan"), 0, 3, 3]):
            with self.subTest(box=box):
                self.assertFalse(audit.valid_bbox(box, 10, 10))
        self.assertTrue(audit.valid_bbox([0, 0, 10, 10], 10, 10))


if __name__ == "__main__":
    unittest.main()
