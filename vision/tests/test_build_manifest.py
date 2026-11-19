"""Excluir m4 y duplicados contradictorios; agrupar casi-duplicados sin fuga de grupo."""

import importlib.util
import json
import sys
import tempfile
import unittest
from pathlib import Path

SCRIPTS = Path(__file__).resolve().parents[1] / "scripts"
sys.path.insert(0, str(SCRIPTS))
SPEC = importlib.util.spec_from_file_location("build_manifest_tools", SCRIPTS / "build_manifest.py")
build_manifest = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(build_manifest)
TEMP_ROOT = SCRIPTS.parents[1] / "tmp/vision-tests"
TEMP_ROOT.mkdir(parents=True, exist_ok=True)


def fixture(root, mode="full"):
    destination = root / "reports" / mode
    destination.mkdir(parents=True)
    audit = {
        "mode": mode,
        # h0/a.jpg y m3/a.jpg: mismo archivo, clases distintas -> contradictorio.
        # h0/b.jpg y h0/c.jpg: mismo archivo, misma clase -> redundante, se queda b.jpg.
        "exact_duplicate_files": [
            ["h0/a.jpg", "m3/a.jpg"],
            ["h0/b.jpg", "h0/c.jpg"],
        ],
        # m1/d.jpg y m1/e.jpg: visualmente similares -> mismo grupo/split.
        "near_duplicate_candidates": [
            {"left": "m1/d.jpg", "right": "m1/e.jpg", "dhash_distance": 2}
        ],
    }
    instances = [
        {
            "annotation_id": 1,
            "image_id": 1,
            "image_path": "h0/a.jpg",
            "source_label": "h0",
            "bbox_xywh": [0, 0, 1, 1],
        },
        {
            "annotation_id": 2,
            "image_id": 2,
            "image_path": "m3/a.jpg",
            "source_label": "m3",
            "bbox_xywh": [0, 0, 1, 1],
        },
        {
            "annotation_id": 3,
            "image_id": 3,
            "image_path": "h0/b.jpg",
            "source_label": "h0",
            "bbox_xywh": [0, 0, 1, 1],
        },
        {
            "annotation_id": 4,
            "image_id": 4,
            "image_path": "h0/c.jpg",
            "source_label": "h0",
            "bbox_xywh": [0, 0, 1, 1],
        },
        {
            "annotation_id": 5,
            "image_id": 5,
            "image_path": "m1/d.jpg",
            "source_label": "m1",
            "bbox_xywh": [0, 0, 1, 1],
        },
        {
            "annotation_id": 6,
            "image_id": 6,
            "image_path": "m1/e.jpg",
            "source_label": "m1",
            "bbox_xywh": [0, 0, 1, 1],
        },
        {
            "annotation_id": 7,
            "image_id": 7,
            "image_path": "h0/f.jpg",
            "source_label": "m4",
            "bbox_xywh": [0, 0, 1, 1],
        },
    ]
    (destination / "audit.json").write_text(json.dumps(audit), encoding="utf-8")
    with (destination / "instances.jsonl").open("w", encoding="utf-8") as stream:
        for row in instances:
            stream.write(json.dumps(row) + "\n")
    return destination


class BuildManifestTests(unittest.TestCase):
    def test_contradictory_duplicates_and_m4_are_excluded(self):
        with tempfile.TemporaryDirectory(dir=TEMP_ROOT) as temporary:
            root = Path(temporary)
            fixture(root)
            summary = build_manifest.build_manifest(root, "full")
            self.assertEqual(summary["images_contradictory_excluded"], 2)
            self.assertEqual(summary["excluded_by_reason"]["m4_sin_mapeo_aprobado"], 1)
            self.assertEqual(
                summary["excluded_by_reason"]["duplicado_contradictorio_entre_clases"], 2
            )
            self.assertEqual(summary["excluded_by_reason"]["duplicado_exacto_redundante"], 1)
            self.assertEqual(summary["annotations_kept"], 3)

    def test_redundant_same_label_duplicate_keeps_one_canonical_copy(self):
        with tempfile.TemporaryDirectory(dir=TEMP_ROOT) as temporary:
            root = Path(temporary)
            fixture(root)
            build_manifest.build_manifest(root, "full")
            manifest = (
                (root / "reports/full/manifest.jsonl").read_text(encoding="utf-8").splitlines()
            )
            kept_paths = {
                json.loads(line)["image_path"]
                for line in manifest
                if json.loads(line)["status"] == "kept"
            }
            self.assertIn("h0/b.jpg", kept_paths)
            self.assertNotIn("h0/c.jpg", kept_paths)

    def test_near_duplicates_never_split_across_train_and_test(self):
        with tempfile.TemporaryDirectory(dir=TEMP_ROOT) as temporary:
            root = Path(temporary)
            fixture(root)
            build_manifest.build_manifest(root, "full")
            manifest = [
                json.loads(line)
                for line in (root / "reports/full/manifest.jsonl")
                .read_text(encoding="utf-8")
                .splitlines()
            ]
            by_path = {row["image_path"]: row for row in manifest if row["status"] == "kept"}
            self.assertEqual(by_path["m1/d.jpg"]["group_id"], by_path["m1/e.jpg"]["group_id"])
            self.assertEqual(by_path["m1/d.jpg"]["split"], by_path["m1/e.jpg"]["split"])

    def test_excluded_rows_have_no_group_or_split(self):
        with tempfile.TemporaryDirectory(dir=TEMP_ROOT) as temporary:
            root = Path(temporary)
            fixture(root)
            build_manifest.build_manifest(root, "full")
            manifest = [
                json.loads(line)
                for line in (root / "reports/full/manifest.jsonl")
                .read_text(encoding="utf-8")
                .splitlines()
            ]
            for row in manifest:
                if row["status"] == "excluded":
                    self.assertIsNone(row["group_id"])
                    self.assertIsNone(row["split"])

    def test_mode_mismatch_is_rejected(self):
        with tempfile.TemporaryDirectory(dir=TEMP_ROOT) as temporary:
            root = Path(temporary)
            destination = fixture(root, mode="full")
            audit = json.loads((destination / "audit.json").read_text(encoding="utf-8"))
            audit["mode"] = "sample"
            (destination / "audit.json").write_text(json.dumps(audit), encoding="utf-8")
            with self.assertRaises(ValueError):
                build_manifest.load_report(root, "full")


if __name__ == "__main__":
    unittest.main()
