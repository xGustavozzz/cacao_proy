"""Metricas y lectura del manifiesto sin descargar pesos ni entrenar de verdad.

Se salta por completo si torch no esta instalado (el CI ligero de datos solo
instala Pillow a proposito: "no descarga datos/pesos, entrena ni mide
precision"). Localmente, con vision/.venv, torch esta disponible y corre.
"""

import importlib.util
import json
import sys
import tempfile
import unittest
from pathlib import Path

TORCH_AVAILABLE = importlib.util.find_spec("torch") is not None

SCRIPTS = Path(__file__).resolve().parents[1] / "scripts"
TEMP_ROOT = SCRIPTS.parents[1] / "tmp/vision-tests"
TEMP_ROOT.mkdir(parents=True, exist_ok=True)

if TORCH_AVAILABLE:
    import torch
    from torch.utils.data import DataLoader, TensorDataset

    sys.path.insert(0, str(SCRIPTS))
    SPEC = importlib.util.spec_from_file_location(
        "train_baseline_tools", SCRIPTS / "train_baseline.py"
    )
    train_baseline = importlib.util.module_from_spec(SPEC)
    SPEC.loader.exec_module(train_baseline)

    class ConstantLogits(torch.nn.Module):
        """Modelo falso sin pesos ImageNet: siempre predice la misma clase."""

        def __init__(self, logits_row):
            super().__init__()
            self.logits_row = torch.tensor(logits_row, dtype=torch.float32)

        def forward(self, batch):
            return self.logits_row.unsqueeze(0).repeat(batch.size(0), 1)

    class MetricsTests(unittest.TestCase):
        def test_confusion_matrix_counts_each_pair(self):
            matrix = train_baseline.confusion_matrix([0, 0, 1, 2], [0, 1, 1, 2], num_classes=3)
            self.assertEqual(matrix, [[1, 1, 0], [0, 1, 0], [0, 0, 1]])

        def test_precision_recall_f1_known_values(self):
            # Clase 0: 2 aciertos, 1 falso positivo (de la clase 1). Clase 1: 0 aciertos.
            matrix = [[2, 1], [1, 0]]
            per_class, macro_f1, accuracy = train_baseline.precision_recall_f1(matrix, ["a", "b"])
            self.assertAlmostEqual(per_class["a"]["precision"], 2 / 3)
            self.assertAlmostEqual(per_class["a"]["recall"], 2 / 3)
            self.assertAlmostEqual(per_class["b"]["precision"], 0.0)
            self.assertAlmostEqual(accuracy, 2 / 4)
            self.assertAlmostEqual(macro_f1, (2 / 3 + 0.0) / 2)

        def test_precision_recall_f1_handles_zero_support_without_division_error(self):
            matrix = [[0, 0], [0, 5]]
            per_class, _, _ = train_baseline.precision_recall_f1(matrix, ["a", "b"])
            self.assertEqual(per_class["a"]["precision"], 0.0)
            self.assertEqual(per_class["a"]["support"], 0)

        def test_evaluate_matches_known_predictions_without_real_model(self):
            # El modelo falso siempre predice la clase 1; con dos etiquetas 1 y una 0,
            # la clase 1 debe salir con recall perfecto y la clase 0 con recall nulo.
            model = ConstantLogits([0.0, 5.0])
            images = torch.zeros(3, 1)
            labels = torch.tensor([1, 1, 0])
            loader = DataLoader(TensorDataset(images, labels), batch_size=2)
            result = train_baseline.evaluate(model, loader, classes=["h0", "m1"])
            self.assertEqual(result["confusion_matrix"], [[0, 1], [0, 2]])
            self.assertEqual(result["per_class"]["m1"]["recall"], 1.0)
            self.assertEqual(result["per_class"]["h0"]["recall"], 0.0)
            self.assertAlmostEqual(result["accuracy"], 2 / 3)

    class LoadRowsBySplitTests(unittest.TestCase):
        def fixture(self, root):
            destination = root / "reports/full"
            destination.mkdir(parents=True)
            rows = [
                {"crop_path": "train/h0/1.jpg", "source_label": "h0", "split": "train"},
                {"crop_path": "train/m1/2.jpg", "source_label": "m1", "split": "train"},
                {"crop_path": "val/h0/3.jpg", "source_label": "h0", "split": "val"},
                {"crop_path": "test/m1/4.jpg", "source_label": "m1", "split": "test"},
            ]
            with (destination / "crops-manifest.jsonl").open("w", encoding="utf-8") as stream:
                for row in rows:
                    stream.write(json.dumps(row) + "\n")

        def test_groups_by_split_and_maps_label_index(self):
            with tempfile.TemporaryDirectory(dir=TEMP_ROOT) as temporary:
                root = Path(temporary)
                self.fixture(root)
                by_split = train_baseline.load_rows_by_split(root, "full", ["h0", "m1"])
                self.assertEqual(len(by_split["train"]), 2)
                self.assertEqual(by_split["train"][0]["label_index"], 0)
                self.assertEqual(by_split["train"][1]["label_index"], 1)
                self.assertEqual(len(by_split["val"]), 1)
                self.assertEqual(len(by_split["test"]), 1)

        def test_missing_split_is_rejected(self):
            with tempfile.TemporaryDirectory(dir=TEMP_ROOT) as temporary:
                root = Path(temporary)
                destination = root / "reports/full"
                destination.mkdir(parents=True)
                rows = [{"crop_path": "train/h0/1.jpg", "source_label": "h0", "split": "train"}]
                with (destination / "crops-manifest.jsonl").open("w", encoding="utf-8") as stream:
                    for row in rows:
                        stream.write(json.dumps(row) + "\n")
                with self.assertRaises(ValueError):
                    train_baseline.load_rows_by_split(root, "full", ["h0"])
else:

    class SinTorchTests(unittest.TestCase):
        @unittest.skip("requiere torch; no instalado en este entorno")
        def test_metricas_y_lectura_de_manifiesto(self):
            pass


if __name__ == "__main__":
    unittest.main()
