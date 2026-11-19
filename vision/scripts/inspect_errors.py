"""Reentrenar de forma determinista y listar errores concretos de test por par de clases."""

import argparse
import json

import torch
from dataset import CONFIG, REPO, ROOT, write_json
from torch.utils.data import DataLoader
from train_baseline import CANDIDATES, CropDataset, train_candidate


def load_full_rows(root, mode):
    manifest_path = root / "reports" / mode / "crops-manifest.jsonl"
    with manifest_path.open(encoding="utf-8") as stream:
        return [json.loads(line) for line in stream if line.strip()]


def build_rows_by_split(root, mode, classes):
    label_index = {name: index for index, name in enumerate(classes)}
    by_split = {"train": [], "val": [], "test": []}
    for row in load_full_rows(root, mode):
        by_split[row["split"]].append(
            {
                **row,
                "path": root / "crops" / mode / row["crop_path"],
                "label_index": label_index[row["source_label"]],
            }
        )
    return by_split


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--mode", choices=["sample", "full"], default="full")
    parser.add_argument(
        "--model", default="efficientnet_b0", choices=[name for name, _, _ in CANDIDATES]
    )
    parser.add_argument("--epochs", type=int, default=5)
    parser.add_argument("--lr", type=float, default=1e-3)
    parser.add_argument("--batch-size", type=int, default=16)
    parser.add_argument("--unfreeze-last-block", action="store_true")
    parser.add_argument("--true-label", default="m1")
    parser.add_argument("--predicted-label", default="h0")
    args = parser.parse_args()

    torch.set_num_threads(4)
    torch.hub.set_dir(str(REPO / "data/vision/torch-cache"))
    classes = CONFIG["source_classes"]
    rows_by_split = build_rows_by_split(ROOT, args.mode, classes)
    build, weights = next(
        (candidate_build, candidate_weights)
        for name, candidate_build, candidate_weights in CANDIDATES
        if name == args.model
    )

    print(f"Reentrenando {args.model} de forma determinista (mismo seed que train_baseline)...")
    plain_rows = {
        split: [{"path": row["path"], "label_index": row["label_index"]} for row in rows]
        for split, rows in rows_by_split.items()
    }
    model, _history, _best_val_f1, transform, _trainable_count = train_candidate(
        build,
        weights,
        plain_rows,
        classes,
        args.epochs,
        args.lr,
        args.batch_size,
        CONFIG["seed"],
        args.unfreeze_last_block,
    )

    test_rows = rows_by_split["test"]
    test_loader = DataLoader(
        CropDataset(plain_rows["test"], transform), batch_size=args.batch_size, shuffle=False
    )
    predictions = []
    with torch.inference_mode():
        for images, _labels in test_loader:
            probabilities = torch.softmax(model(images), dim=1)
            predictions.extend(
                zip(
                    probabilities.argmax(dim=1).tolist(),
                    probabilities.max(dim=1).values.tolist(),
                    strict=True,
                )
            )

    all_results = []
    for row, (predicted_index, confidence) in zip(test_rows, predictions, strict=True):
        all_results.append(
            {
                "annotation_id": row["annotation_id"],
                "source_image_path": row["source_image_path"],
                "crop_path": str((ROOT / "crops" / args.mode / row["crop_path"])),
                "bbox_xywh": row["bbox_xywh"],
                "true_label": row["source_label"],
                "predicted_label": classes[predicted_index],
                "confidence": confidence,
            }
        )

    write_json(ROOT / "reports" / args.mode / "test-predictions.json", all_results)
    matches = [
        result
        for result in all_results
        if result["true_label"] == args.true_label
        and result["predicted_label"] == args.predicted_label
    ]
    matches.sort(key=lambda result: result["confidence"], reverse=True)
    print(
        f"\n{len(matches)} casos con etiqueta real '{args.true_label}' predichos como "
        f"'{args.predicted_label}' (de {len(test_rows)} en test):\n"
    )
    print(json.dumps(matches, indent=2, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
