"""Entrenar solo el cabezal (backbone congelado) y evaluar test una única vez."""

import argparse
import copy
import json
import statistics
import time
from collections import defaultdict
from datetime import UTC, datetime

import torch
import torchvision.transforms as T
from dataset import CONFIG, REPO, ROOT, write_json
from PIL import Image
from torch.utils.data import DataLoader, Dataset
from torchvision.models import (
    EfficientNet_B0_Weights,
    MobileNet_V3_Small_Weights,
    efficientnet_b0,
    mobilenet_v3_small,
)

CANDIDATES = [
    ("efficientnet_b0", efficientnet_b0, EfficientNet_B0_Weights.IMAGENET1K_V1),
    ("mobilenet_v3_small", mobilenet_v3_small, MobileNet_V3_Small_Weights.IMAGENET1K_V1),
]


class CropDataset(Dataset):
    def __init__(self, rows, transform):
        self.rows = rows
        self.transform = transform

    def __len__(self):
        return len(self.rows)

    def __getitem__(self, index):
        row = self.rows[index]
        with Image.open(row["path"]) as image:
            tensor = self.transform(image.convert("RGB"))
        return tensor, row["label_index"]


def load_rows_by_split(root, mode, classes):
    """Leer crops-manifest.jsonl; no asume que exista una fila por split."""
    manifest_path = root / "reports" / mode / "crops-manifest.jsonl"
    label_index = {name: index for index, name in enumerate(classes)}
    by_split = defaultdict(list)
    with manifest_path.open(encoding="utf-8") as stream:
        for line in stream:
            if not line.strip():
                continue
            row = json.loads(line)
            by_split[row["split"]].append(
                {
                    "path": root / "crops" / mode / row["crop_path"],
                    "label_index": label_index[row["source_label"]],
                }
            )
    for split in ("train", "val", "test"):
        if not by_split[split]:
            raise ValueError(f"No hay recortes para el split '{split}'.")
    return by_split


def confusion_matrix(y_true, y_pred, num_classes):
    matrix = [[0] * num_classes for _ in range(num_classes)]
    for true_index, predicted_index in zip(y_true, y_pred, strict=True):
        matrix[true_index][predicted_index] += 1
    return matrix


def precision_recall_f1(matrix, classes):
    num_classes = len(matrix)
    per_class = {}
    f1_scores = []
    for index, name in enumerate(classes):
        true_positive = matrix[index][index]
        false_positive = sum(matrix[row][index] for row in range(num_classes)) - true_positive
        false_negative = sum(matrix[index]) - true_positive
        support = sum(matrix[index])
        precision = (
            true_positive / (true_positive + false_positive)
            if (true_positive + false_positive)
            else 0.0
        )
        recall = (
            true_positive / (true_positive + false_negative)
            if (true_positive + false_negative)
            else 0.0
        )
        f1 = 2 * precision * recall / (precision + recall) if (precision + recall) else 0.0
        per_class[name] = {
            "precision": precision,
            "recall": recall,
            "f1": f1,
            "support": support,
        }
        f1_scores.append(f1)
    accuracy = sum(matrix[i][i] for i in range(num_classes)) / max(
        1, sum(sum(row) for row in matrix)
    )
    macro_f1 = sum(f1_scores) / num_classes if num_classes else 0.0
    return per_class, macro_f1, accuracy


def evaluate(model, loader, classes, measure_latency=False):
    y_true, y_pred, max_probs, latencies = [], [], [], []
    with torch.inference_mode():
        for images, labels in loader:
            start = time.perf_counter() if measure_latency else None
            logits = model(images)
            if measure_latency:
                elapsed_ms = 1000 * (time.perf_counter() - start)
                latencies.append(elapsed_ms / images.size(0))
            probabilities = torch.softmax(logits, dim=1)
            y_true.extend(labels.tolist())
            y_pred.extend(probabilities.argmax(dim=1).tolist())
            max_probs.extend(probabilities.max(dim=1).values.tolist())
    matrix = confusion_matrix(y_true, y_pred, len(classes))
    per_class, macro_f1, accuracy = precision_recall_f1(matrix, classes)
    result = {
        "confusion_matrix": matrix,
        "per_class": per_class,
        "macro_f1": macro_f1,
        "accuracy": accuracy,
        "max_prob_mean": statistics.mean(max_probs) if max_probs else None,
        "abstention_rate_if_threshold": {
            str(threshold): sum(1 for p in max_probs if p < threshold) / len(max_probs)
            for threshold in (0.5, 0.7, 0.9)
        }
        if max_probs
        else {},
    }
    if measure_latency and latencies:
        result["inference_latency_ms_per_image"] = {
            "mean": statistics.mean(latencies),
            "median": statistics.median(latencies),
        }
    return result


def train_candidate(
    build,
    weights,
    rows_by_split,
    classes,
    epochs,
    lr,
    batch_size,
    seed,
    unfreeze_last_block=False,
    augment=False,
):
    torch.manual_seed(seed)
    model = build(weights=weights)
    for parameter in model.parameters():
        parameter.requires_grad_(False)
    model.classifier[-1] = torch.nn.Linear(model.classifier[-1].in_features, len(classes))
    if unfreeze_last_block:
        for parameter in model.features[-1].parameters():
            parameter.requires_grad_(True)
    model.eval()
    transform = weights.transforms()
    train_transform = (
        T.Compose(
            [
                T.RandomHorizontalFlip(),
                T.RandomRotation(10),
                T.ColorJitter(brightness=0.2, contrast=0.2, saturation=0.2),
                transform,
            ]
        )
        if augment
        else transform
    )
    train_loader = DataLoader(
        CropDataset(rows_by_split["train"], train_transform),
        batch_size=batch_size,
        shuffle=True,
        generator=torch.Generator().manual_seed(seed),
    )
    val_loader = DataLoader(CropDataset(rows_by_split["val"], transform), batch_size=batch_size)
    trainable_parameters = [p for p in model.parameters() if p.requires_grad]
    optimizer = torch.optim.Adam(trainable_parameters, lr=lr)
    history = []
    best_state, best_val_f1 = None, -1.0
    for epoch in range(1, epochs + 1):
        model.classifier.train()
        if unfreeze_last_block:
            model.features[-1].train()
        running_loss, seen = 0.0, 0
        for images, labels in train_loader:
            optimizer.zero_grad()
            logits = model(images)
            loss = torch.nn.functional.cross_entropy(logits, labels)
            loss.backward()
            optimizer.step()
            running_loss += loss.item() * images.size(0)
            seen += images.size(0)
        model.eval()
        val_result = evaluate(model, val_loader, classes)
        entry = {
            "epoch": epoch,
            "train_loss": running_loss / seen,
            "val_macro_f1": val_result["macro_f1"],
            "val_accuracy": val_result["accuracy"],
        }
        history.append(entry)
        print(f"  {entry}", flush=True)
        if val_result["macro_f1"] > best_val_f1:
            best_val_f1 = val_result["macro_f1"]
            best_state = copy.deepcopy(model.state_dict())
    model.load_state_dict(best_state)
    model.eval()
    return model, history, best_val_f1, transform, len(trainable_parameters)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--mode", choices=["sample", "full"], default="full")
    parser.add_argument("--epochs", type=int, default=5)
    parser.add_argument("--lr", type=float, default=1e-3)
    parser.add_argument("--batch-size", type=int, default=16)
    parser.add_argument(
        "--unfreeze-last-block",
        action="store_true",
        help="Descongela el ultimo bloque del backbone ademas del cabezal (experimental).",
    )
    parser.add_argument(
        "--augment",
        action="store_true",
        help="Aumenta datos de entrenamiento (flip horizontal, rotacion leve, color jitter)."
        " No se aplica a val/test.",
    )
    parser.add_argument(
        "--skip-test",
        action="store_true",
        help="No evaluar test. Usar mientras se experimenta con epocas/descongelado,"
        " para no gastar la unica mirada valida a test en cada intento.",
    )
    args = parser.parse_args()

    torch.set_num_threads(4)
    torch.hub.set_dir(str(REPO / "data/vision/torch-cache"))
    classes = CONFIG["source_classes"]
    rows_by_split = load_rows_by_split(ROOT, args.mode, classes)
    budget = {
        "epochs": args.epochs,
        "lr": args.lr,
        "batch_size": args.batch_size,
        "seed": CONFIG["seed"],
        "unfreeze_last_block": args.unfreeze_last_block,
        "augment": args.augment,
        "split_sizes": {split: len(rows) for split, rows in rows_by_split.items()},
        "optimizer": "Adam sobre los parametros con requires_grad=True"
        + (
            " (cabezal + ultimo bloque del backbone)."
            if args.unfreeze_last_block
            else " (solo cabezal; backbone congelado)."
        ),
    }

    per_candidate = {}
    trained = {}
    for name, build, weights in CANDIDATES:
        scope = (
            "cabezal + ultimo bloque" if args.unfreeze_last_block else "cabezal, backbone congelado"
        )
        scope += " + augment" if args.augment else ""
        print(f"Entrenando {name} ({scope})...", flush=True)
        model, history, best_val_f1, transform, trainable_count = train_candidate(
            build,
            weights,
            rows_by_split,
            classes,
            args.epochs,
            args.lr,
            args.batch_size,
            CONFIG["seed"],
            args.unfreeze_last_block,
            args.augment,
        )
        per_candidate[name] = {
            "history": history,
            "best_val_macro_f1": best_val_f1,
            "trainable_parameter_tensors": trainable_count,
        }
        trained[name] = (model, transform)
        print(json.dumps({name: per_candidate[name]}, indent=2, ensure_ascii=False), flush=True)

    winner = max(per_candidate, key=lambda name: per_candidate[name]["best_val_macro_f1"])
    report = {
        "checked_at": datetime.now(UTC).isoformat(),
        "classes": classes,
        "budget": budget,
        "candidates": per_candidate,
        "selected_by_validation": winner,
        "test_evaluation_single_use": None,
        "limits": [
            "Seleccion y entrenamiento usan solo train/val; test se evalua una unica vez, no en"
            " cada experimento.",
            "max_prob_mean y abstention_rate_if_threshold son diagnosticos exploratorios,",
            "no una politica de abstencion acordada con el equipo.",
            "Una evaluacion interna en este equipo no demuestra funcionamiento en campo.",
            "h0 significa sin sintomas visibles; no certifica ausencia de infeccion.",
        ],
    }
    if not args.skip_test:
        model, transform = trained[winner]
        test_loader = DataLoader(
            CropDataset(rows_by_split["test"], transform), batch_size=args.batch_size
        )
        report["test_evaluation_single_use"] = evaluate(
            model, test_loader, classes, measure_latency=True
        )

    destination = ROOT / "reports" / args.mode
    suffix = "-skip-test" if args.skip_test else ""
    write_json(destination / f"baseline-training{suffix}.json", report)
    print(json.dumps(report, indent=2, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
