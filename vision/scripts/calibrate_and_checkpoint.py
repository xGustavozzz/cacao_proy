"""Medir el costo de cada umbral de confianza en test y guardar el checkpoint elegido.

Reentrena de forma determinista (mismo seed) la configuracion indicada y
evalua test una sola vez aqui: esto se corre una unica vez por configuracion
ya decidida, no para comparar configuraciones (eso se hace con
train_baseline.py --skip-test, mirando solo validacion).
"""

import argparse
import json
from datetime import UTC, datetime

import torch
from dataset import CONFIG, REPO, ROOT, write_json
from torch.utils.data import DataLoader
from train_baseline import CANDIDATES, CropDataset, load_rows_by_split, train_candidate


def per_sample_predictions(model, rows, transform, batch_size):
    loader = DataLoader(CropDataset(rows, transform), batch_size=batch_size, shuffle=False)
    samples = []
    with torch.inference_mode():
        for images, labels in loader:
            probabilities = torch.softmax(model(images), dim=1)
            confidences = probabilities.max(dim=1).values
            predicted = probabilities.argmax(dim=1)
            samples.extend(
                zip(labels.tolist(), predicted.tolist(), confidences.tolist(), strict=True)
            )
    return samples


def threshold_tradeoff(samples, classes, thresholds, watch_true, watch_predicted_as):
    watch_true_index = classes.index(watch_true)
    watch_predicted_index = classes.index(watch_predicted_as)
    watch_total = sum(1 for true_index, _, _ in samples if true_index == watch_true_index)
    rows = []
    for threshold in thresholds:
        accepted = [sample for sample in samples if sample[2] >= threshold]
        correct = sum(1 for true_index, pred_index, _ in accepted if true_index == pred_index)
        watch_accepted = [sample for sample in accepted if sample[0] == watch_true_index]
        watch_accepted_as_predicted = sum(
            1 for _, pred_index, _ in watch_accepted if pred_index == watch_predicted_index
        )
        watch_key = f"{watch_true}_accepted_and_predicted_{watch_predicted_as}"
        rows.append(
            {
                "threshold": threshold,
                "coverage": len(accepted) / len(samples),
                "accuracy_if_accepted": correct / len(accepted) if accepted else None,
                f"{watch_true}_total": watch_total,
                f"{watch_true}_sent_to_review": watch_total - len(watch_accepted),
                watch_key: watch_accepted_as_predicted,
            }
        )
    return rows


def save_checkpoint(model, transform, classes, config_name, extra_metadata):
    destination = ROOT / "checkpoints"
    destination.mkdir(parents=True, exist_ok=True)
    weights_path = destination / f"{config_name}.pt"
    torch.save(model.state_dict(), weights_path)
    metadata = {
        "config_name": config_name,
        "classes": classes,
        "preprocessing": repr(transform),
        "created_at": datetime.now(UTC).isoformat(),
        "weights_file": weights_path.name,
        "status": "experimental_no_integrado",
        "note": "No es un checkpoint evaluado para produccion. No se integro en"
        " backend/frontend ni se acordo contrato. No subir weights_file a Git.",
        **extra_metadata,
    }
    write_json(destination / f"{config_name}.json", metadata)
    return weights_path, metadata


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
    parser.add_argument("--augment", action="store_true")
    parser.add_argument("--watch-true", default="m1")
    parser.add_argument("--watch-predicted-as", default="h0")
    args = parser.parse_args()

    torch.set_num_threads(4)
    torch.hub.set_dir(str(REPO / "data/vision/torch-cache"))
    classes = CONFIG["source_classes"]
    rows_by_split = load_rows_by_split(ROOT, args.mode, classes)
    build, weights = next(
        (candidate_build, candidate_weights)
        for name, candidate_build, candidate_weights in CANDIDATES
        if name == args.model
    )

    print(f"Reentrenando {args.model} de forma determinista (mismo seed que train_baseline)...")
    model, _history, best_val_f1, transform, trainable_count = train_candidate(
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

    samples = per_sample_predictions(model, rows_by_split["test"], transform, args.batch_size)
    thresholds = [round(0.5 + 0.05 * step, 2) for step in range(10)]
    tradeoff = threshold_tradeoff(
        samples, classes, thresholds, args.watch_true, args.watch_predicted_as
    )

    config_name = (
        f"{args.model}{'-unfrozen-last-block' if args.unfreeze_last_block else '-frozen'}"
        f"{'-augment' if args.augment else ''}"
    )
    weights_path, metadata = save_checkpoint(
        model,
        transform,
        classes,
        config_name,
        {
            "architecture": args.model,
            "unfreeze_last_block": args.unfreeze_last_block,
            "augment": args.augment,
            "epochs": args.epochs,
            "lr": args.lr,
            "batch_size": args.batch_size,
            "trainable_parameter_tensors": trainable_count,
            "best_val_macro_f1": best_val_f1,
        },
    )

    report = {
        "checked_at": datetime.now(UTC).isoformat(),
        "config_name": config_name,
        "watch_true": args.watch_true,
        "watch_predicted_as": args.watch_predicted_as,
        "test_size": len(samples),
        "threshold_tradeoff": tradeoff,
        "checkpoint": {
            "weights_file": str(weights_path),
            "metadata_file": str(weights_path.with_suffix(".json")),
        },
        "limits": [
            "coverage y accuracy_if_accepted se miden una unica vez sobre el mismo test ya usado;",
            "no repetir esta corrida cambiando hiperparametros, eso lo invalidaria.",
            "El umbral recomendado aqui es una propuesta con evidencia, no una politica acordada.",
            "El checkpoint guardado es experimental; no esta integrado en backend ni frontend.",
        ],
    }
    destination = ROOT / "reports" / args.mode
    write_json(destination / f"threshold-tradeoff-{config_name}.json", report)
    print(json.dumps(report, indent=2, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
