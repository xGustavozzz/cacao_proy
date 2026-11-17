"""Recortar cada objeto del manifiesto aplicando EXIF; no entrena ni reescala."""

import argparse
import json
import math

from dataset import ROOT, safe_target, write_json
from PIL import Image, ImageOps


def load_manifest(root, mode):
    path = root / "reports" / mode / "manifest.jsonl"
    with path.open(encoding="utf-8") as stream:
        return [json.loads(line) for line in stream if line.strip()]


def clamp_box(bbox_xywh, width, height):
    x, y, w, h = bbox_xywh
    left = max(0.0, x)
    top = max(0.0, y)
    right = min(float(width), x + w)
    bottom = min(float(height), y + h)
    if right <= left or bottom <= top:
        raise ValueError("Caja vacía tras recortar a los límites de la imagen.")
    return (math.floor(left), math.floor(top), math.ceil(right), math.ceil(bottom))


def crop_one(root, row, destination_root, margin):
    source = safe_target(root / "raw", row["image_path"])
    with Image.open(source) as original:
        oriented = ImageOps.exif_transpose(original).convert("RGB")
        x, y, w, h = row["bbox_xywh"]
        if margin:
            dx, dy = w * margin, h * margin
            x, y, w, h = x - dx, y - dy, w + 2 * dx, h + 2 * dy
        box = clamp_box((x, y, w, h), oriented.width, oriented.height)
        crop = oriented.crop(box)
        relative = f"{row['split']}/{row['source_label']}/{row['annotation_id']}.jpg"
        target = destination_root / relative
        target.parent.mkdir(parents=True, exist_ok=True)
        crop.save(target, "JPEG", quality=95)
        return relative, crop.size


def build_crops(root, mode="full", margin=0.0):
    manifest = load_manifest(root, mode)
    destination_root = root / "crops" / mode
    rows = []
    errors = []
    for row in manifest:
        if row["status"] != "kept":
            continue
        try:
            relative, size = crop_one(root, row, destination_root, margin)
        except (OSError, ValueError) as exc:
            errors.append({"annotation_id": row["annotation_id"], "reason": str(exc)})
            continue
        rows.append(
            {
                "annotation_id": row["annotation_id"],
                "image_id": row["image_id"],
                "source_image_path": row["image_path"],
                "crop_path": relative,
                "source_label": row["source_label"],
                "group_id": row["group_id"],
                "split": row["split"],
                "bbox_xywh": row["bbox_xywh"],
                "margin": margin,
                "crop_width": size[0],
                "crop_height": size[1],
            }
        )
    per_split_per_class = {}
    for crop in rows:
        per_split_per_class.setdefault(crop["split"], {}).setdefault(crop["source_label"], 0)
        per_split_per_class[crop["split"]][crop["source_label"]] += 1
    summary = {
        "mode": mode,
        "margin": margin,
        "crops_generated": len(rows),
        "crops_failed": len(errors),
        "errors": errors,
        "crops_per_split_per_class": per_split_per_class,
        "attribution": (
            "Derivado de CocoaMoniliaDataSet v2 (CC BY 4.0): recorte por objeto COCO "
            "tras corregir orientacion EXIF. No reescala ni aumenta la imagen."
        ),
        "limits": [
            "El encuadre exacto (margen 0) no esta acordado con backend/frontend como",
            "encuadre equivalente de la app; puede cambiar antes de entrenar.",
        ],
    }
    report_root = root / "reports" / mode
    write_json(report_root / "crops-manifest-summary.json", summary)
    with (report_root / "crops-manifest.jsonl").open("w", encoding="utf-8") as stream:
        for crop in rows:
            stream.write(json.dumps(crop, ensure_ascii=False) + "\n")
    return summary


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--mode", choices=["sample", "full"], default="full")
    parser.add_argument("--margin", type=float, default=0.0)
    args = parser.parse_args()
    try:
        summary = build_crops(ROOT, args.mode, args.margin)
    except (OSError, ValueError, KeyError) as exc:
        parser.exit(1, f"No se pudieron generar los recortes: {exc}\n")
    print(json.dumps(summary, indent=2, ensure_ascii=False))
    return 1 if summary["crops_failed"] else 0


if __name__ == "__main__":
    raise SystemExit(main())
