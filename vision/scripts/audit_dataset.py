"""Auditar COCO e imágenes locales; no crear particiones ni recortes automáticamente."""

import argparse
import csv
import hashlib
import json
import math
from collections import Counter, defaultdict
from datetime import UTC, datetime
from pathlib import PurePosixPath

from dataset import CONFIG, ROOT, safe_target, write_json
from PIL import Image, ImageOps


def difference_hash(image):
    with image.convert("L") as gray, gray.resize((9, 8)) as thumb:
        pixels = list(thumb.get_flattened_data())
    value = 0
    for y in range(8):
        for x in range(8):
            value = (value << 1) | (pixels[y * 9 + x] > pixels[y * 9 + x + 1])
    return value


def valid_bbox(box, width, height):
    if not isinstance(box, list) or len(box) != 4:
        return False
    if not all(isinstance(n, (int, float)) and math.isfinite(n) for n in box):
        return False
    x, y, w, h = box
    tolerance = 0.01
    return (
        x >= -tolerance
        and y >= -tolerance
        and w > 0
        and h > 0
        and x + w <= width + tolerance
        and y + h <= height + tolerance
    )


def audit_published_splits(root, inventory, image_records):
    listings = root / "source/published-splits"
    if not all((listings / f"{split}.txt").is_file() for split in ("train", "val", "test")):
        return {"status": "not_downloaded_not_verified"}
    members = {item["path"]: item for item in inventory}
    partitions = {}
    groups = defaultdict(list)
    for split in ("train", "val", "test"):
        rows = [
            line.strip().replace("\\", "/")
            for line in (listings / f"{split}.txt").read_text(encoding="utf-8-sig").splitlines()
            if line.strip()
        ]
        partitions[split] = {"rows": len(rows), "distinct_paths": len(set(rows))}
        for path in rows:
            member = members.get(path)
            if member:
                groups[(member["size"], member["crc32"])].append({"split": split, "path": path})
    candidates = [rows for rows in groups.values() if len({r["split"] for r in rows}) > 1]
    verified = []
    for group in candidates:
        hashes = defaultdict(list)
        for row in group:
            checksum = image_records.get(row["path"], {}).get("sha256")
            if checksum:
                hashes[checksum].append(row)
        for checksum, rows in hashes.items():
            if len({row["split"] for row in rows}) > 1:
                verified.append({"sha256": checksum, "entries": rows})
    return {
        "status": "leakage_confirmed" if verified else "not_proven_independent",
        "partitions": partitions,
        "crc_size_cross_partition_candidates": candidates,
        "sha256_confirmed_cross_partition_duplicates": verified,
        "note": "CRC/tamaño señala candidatos; SHA256 se calcula solo en archivos descargados.",
    }


def audit(root, mode):
    tree = root / ("sample" if mode == "sample" else "raw")
    annotations = sorted(tree.rglob("instances_*.json"))
    if len(annotations) != 4:
        raise ValueError("Se requieren las cuatro anotaciones COCO descargadas.")
    inventory = json.loads((root / "source/zip-inventory.json").read_text(encoding="utf-8"))
    inventory_paths = {
        row["path"] for row in inventory if "cocoapods_images" in PurePosixPath(row["path"]).parts
    }
    instances = []
    image_records = {}
    errors = []
    unknown = []
    mixed = []
    repeated_references = []
    biological_keys = set()
    for path in annotations:
        data = json.loads(path.read_text(encoding="utf-8"))
        categories = {c["id"]: c["name"] for c in data["categories"]}
        images = {}
        annotations_by_image = defaultdict(list)
        annotation_ids = set()
        for image in data["images"]:
            if image["id"] in images:
                errors.append(
                    {"kind": "duplicate_image_id", "source": path.name, "image_id": image["id"]}
                )
            images[image["id"]] = image
        for instance in data["annotations"]:
            if instance["id"] in annotation_ids:
                errors.append(
                    {
                        "kind": "duplicate_annotation_id",
                        "source": path.name,
                        "annotation_id": instance["id"],
                    }
                )
            annotation_ids.add(instance["id"])
            if instance["image_id"] not in images:
                errors.append(
                    {
                        "kind": "missing_image_id",
                        "source": path.name,
                        "annotation_id": instance["id"],
                    }
                )
                continue
            annotations_by_image[instance["image_id"]].append(instance)
        folder = path.stem.removeprefix("instances_")
        base = path.parent.parent / "cocoapods_images" / folder
        by_file = defaultdict(list)
        for image_id, image in images.items():
            filename = image["file_name"]
            target = safe_target(base, filename)
            relative = target.relative_to(tree.resolve()).as_posix()
            by_file[relative].append(image_id)
            if relative not in inventory_paths:
                errors.append({"kind": "image_absent_from_zip", "path": relative})
            metadata = {
                "path": relative,
                "width_coco": image["width"],
                "height_coco": image["height"],
                "available_locally": target.is_file(),
                "source": path.name,
            }
            if relative in image_records and any(
                image_records[relative][key] != metadata[key]
                for key in ("width_coco", "height_coco")
            ):
                errors.append({"kind": "conflicting_dimensions", "path": relative})
            image_records[relative] = metadata
            for key in image:
                if any(
                    token in key.lower() for token in ("plant", "pod", "tree", "session", "farm")
                ):
                    biological_keys.add(key)
            labels = {
                categories.get(a["category_id"], "unknown_id")
                for a in annotations_by_image[image_id]
            }
            if len(labels) > 1:
                mixed.append(
                    {
                        "source": path.name,
                        "image_id": image_id,
                        "path": relative,
                        "labels": sorted(labels),
                    }
                )
            for instance in annotations_by_image[image_id]:
                label = categories.get(instance["category_id"], "unknown_id")
                record = {
                    "source": path.name,
                    "image_id": image_id,
                    "annotation_id": instance["id"],
                    "image_path": relative,
                    "source_label": label,
                    "bbox_xywh": instance.get("bbox"),
                    "group_id": None,
                    "split": None,
                }
                instances.append(record)
                if label not in CONFIG["source_classes"]:
                    unknown.append(record)
                if not valid_bbox(instance.get("bbox"), image["width"], image["height"]):
                    errors.append({"kind": "invalid_bbox", **record})
        repeated_references.extend(
            {"source": path.name, "path": name, "image_ids": identifiers}
            for name, identifiers in by_file.items()
            if len(identifiers) > 1
        )

    sha_groups = defaultdict(list)
    available = []
    for relative, record in sorted(image_records.items()):
        target = safe_target(tree, relative)
        if not target.is_file():
            if mode == "full":
                errors.append({"kind": "image_not_downloaded", "path": relative})
            continue
        try:
            payload = target.read_bytes()
            with Image.open(target) as image:
                image.verify()
            with Image.open(target) as image:
                image.load()
                raw_dimensions = image.size
                orientation = image.getexif().get(274, 1)
                with ImageOps.exif_transpose(image) as oriented:
                    dhash = difference_hash(oriented)
                    oriented_dimensions = oriented.size
            if raw_dimensions != (record["width_coco"], record["height_coco"]):
                errors.append(
                    {"kind": "dimensions_disagree", "path": relative, "decoded": raw_dimensions}
                )
            record.update(
                {
                    "size_bytes": len(payload),
                    "sha256": hashlib.sha256(payload).hexdigest(),
                    "exif_orientation": orientation,
                    "oriented_dimensions": oriented_dimensions,
                    "dhash64": f"{dhash:016x}",
                    "exceeds_app_bytes": len(payload) > 5 * 1024 * 1024,
                    "exceeds_app_pixels": raw_dimensions[0] * raw_dimensions[1] > 20_000_000,
                }
            )
            sha_groups[record["sha256"]].append(relative)
            available.append((relative, dhash))
        except (OSError, ValueError, Image.DecompressionBombError) as exc:
            errors.append({"kind": "invalid_image", "path": relative, "reason": str(exc)})

    near_duplicates = []
    for index, (left, left_hash) in enumerate(available):
        for right, right_hash in available[index + 1 :]:
            distance = (left_hash ^ right_hash).bit_count()
            if distance <= 4:
                near_duplicates.append(
                    {"left": left, "right": right, "dhash_distance": distance, "reviewed": False}
                )
    labels = Counter(row["source_label"] for row in instances)
    report = {
        "checked_at": datetime.now(UTC).isoformat(),
        "mode": mode,
        "training_ready": False,
        "image_references_coco": sum(
            len(json.loads(p.read_text(encoding="utf-8"))["images"]) for p in annotations
        ),
        "distinct_image_paths_coco": len(image_records),
        "original_image_entries_zip": len(inventory_paths),
        "local_images_decoded": len(available),
        "annotations_total": len(instances),
        "annotations_per_source_label": dict(labels),
        "mixed_label_image_references": len(mixed),
        "repeated_file_references": repeated_references,
        "unmapped_annotations": unknown,
        "errors": errors,
        "exact_duplicate_files": [names for names in sha_groups.values() if len(names) > 1],
        "near_duplicate_candidates": near_duplicates,
        "published_splits": audit_published_splits(root, inventory, image_records),
        "biological_identity_keys_found": sorted(biological_keys),
        "limits": [
            "La muestra no permite comprobar todos los pixeles o duplicados del dataset.",
            "No se asignan grupos biologicos ni particiones por nombres de archivo.",
            "dHash detecta candidatos, no demuestra identidad de una planta/mazorca.",
            "Sin revisar categorias no documentadas, no se habilita entrenamiento.",
            "Un recorte requiere revisar coordenadas originales y orientacion EXIF.",
        ],
        "next_gates": [
            "Completar descarga, MD5 y auditoria de todas las imagenes.",
            "Documentar decision de m4 y referencias repetidas sin relabeling arbitrario.",
            "Revisar anotaciones visualmente y definir grupos de captura/unidad.",
            "Congelar train/val/test por grupo antes de recortar o aumentar.",
        ],
    }
    destination = root / "reports" / mode
    write_json(destination / "audit.json", report)
    write_json(destination / "images.json", list(image_records.values()))
    write_json(destination / "mixed-labels.json", mixed)
    destination.mkdir(parents=True, exist_ok=True)
    with (destination / "instances.jsonl").open("w", encoding="utf-8") as stream:
        for row in instances:
            stream.write(json.dumps(row, ensure_ascii=False) + "\n")
    with (destination / "images.csv").open("w", encoding="utf-8", newline="") as stream:
        fields = ["path", "source", "width_coco", "height_coco", "available_locally", "sha256"]
        writer = csv.DictWriter(stream, fieldnames=fields, extrasaction="ignore")
        writer.writeheader()
        writer.writerows(image_records.values())
    return report


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--mode", choices=["sample", "full"], default="sample")
    args = parser.parse_args()
    try:
        report = audit(ROOT, args.mode)
        summary_keys = (
            "mode",
            "training_ready",
            "image_references_coco",
            "distinct_image_paths_coco",
            "original_image_entries_zip",
            "local_images_decoded",
            "annotations_total",
            "annotations_per_source_label",
            "mixed_label_image_references",
            "biological_identity_keys_found",
        )
        print(json.dumps({key: report[key] for key in summary_keys}, indent=2))
        print(
            f"Errores estructurales: {len(report['errors'])}; "
            f"objetos sin mapeo aprobado: {len(report['unmapped_annotations'])}"
        )
        return 2 if report["errors"] or report["unmapped_annotations"] else 0
    except (OSError, ValueError, KeyError) as exc:
        parser.exit(1, f"Auditoría interrumpida: {exc}\n")


if __name__ == "__main__":
    raise SystemExit(main())
