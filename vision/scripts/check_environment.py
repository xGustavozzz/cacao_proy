"""Comprobar transferencia de aprendizaje en CPU; no diagnostica moniliasis."""

import argparse
import json
import platform
import statistics
import time
from datetime import UTC, datetime
from pathlib import Path

import torch
import torchvision
from PIL import Image
from torchvision.models import (
    EfficientNet_B0_Weights,
    MobileNet_V3_Small_Weights,
    efficientnet_b0,
    mobilenet_v3_small,
)

REPO = Path(__file__).resolve().parents[2]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--pretrained", action="store_true", help="Descarga pesos ImageNet oficiales."
    )
    args = parser.parse_args()
    config = json.loads((REPO / "vision/configs/preparacion.json").read_text(encoding="utf-8"))
    torch.manual_seed(config["seed"])
    torch.set_num_threads(4)
    torch.hub.set_dir(str(REPO / "data/vision/torch-cache"))
    report = {
        "checked_at": datetime.now(UTC).isoformat(),
        "python": platform.python_version(),
        "platform": platform.platform(),
        "torch": torch.__version__,
        "torchvision": torchvision.__version__,
        "device": "cpu",
        "threads": torch.get_num_threads(),
        "input": "Imagen RGB sintetica gris. No son fotografias de cacao.",
        "pretrained": args.pretrained,
        "agricultural_model_trained": False,
        "agricultural_metrics": None,
        "models": [],
    }
    candidates = [
        ("efficientnet_b0", efficientnet_b0, EfficientNet_B0_Weights.IMAGENET1K_V1),
        ("mobilenet_v3_small", mobilenet_v3_small, MobileNet_V3_Small_Weights.IMAGENET1K_V1),
    ]
    for name, build, weights in candidates:
        print(f"Comprobando {name}, pesos ImageNet={args.pretrained}...", flush=True)
        model = build(weights=weights if args.pretrained else None)
        for parameter in model.parameters():
            parameter.requires_grad_(False)
        model.classifier[-1] = torch.nn.Linear(model.classifier[-1].in_features, 4)
        model.eval()
        with Image.new("RGB", (320, 320), color=(128, 128, 128)) as image:
            tensor = weights.transforms()(image).unsqueeze(0)
        times = []
        with torch.inference_mode():
            model(tensor)  # Calentamiento fuera de la medición.
            for _ in range(5):
                start = time.perf_counter()
                logits = model(tensor)
                times.append(1000 * (time.perf_counter() - start))
        if tuple(logits.shape) != (1, 4) or not torch.isfinite(logits).all():
            raise RuntimeError(f"Salida inválida de {name}.")
        # Comprobar un paso de optimización con etiquetas artificiales.
        # El backbone permanece eval(); no actualizar estadísticas BN con una muestra.
        model.classifier.train()
        optimizer = torch.optim.SGD(model.classifier[-1].parameters(), lr=0.001)
        optimizer.zero_grad()
        loss = torch.nn.functional.cross_entropy(model(tensor), torch.tensor([0]))
        if not torch.isfinite(loss):
            raise RuntimeError(f"Pérdida no finita en {name}.")
        loss.backward()
        if not all(
            p.grad is not None and torch.isfinite(p.grad).all()
            for p in model.classifier[-1].parameters()
        ):
            raise RuntimeError(f"Gradientes inválidos en {name}.")
        optimizer.step()
        report["models"].append(
            {
                "name": name,
                "base_weights": str(weights) if args.pretrained else None,
                "head": "4 salidas inicializadas al azar; clases futuras h0/m1/m2/m3",
                "preprocessing": repr(weights.transforms()),
                "input_shape": list(tensor.shape),
                "output_shape": list(logits.shape),
                "parameters": sum(p.numel() for p in model.parameters()),
                "synthetic_inference_median_ms": round(statistics.median(times), 2),
                "synthetic_optimizer_step": "passed_not_agricultural_training",
            }
        )
        del model, optimizer, logits, loss
    path = REPO / "data/vision/environment-check.json"
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(report, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(json.dumps(report, indent=2, ensure_ascii=False))


if __name__ == "__main__":
    main()
