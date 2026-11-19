"""Agrupar duplicados y congelar splits propios; no recorta pixeles ni entrena."""

import argparse
import json
import random
from collections import defaultdict
from pathlib import PurePosixPath

from dataset import ROOT, write_json

SPLIT_RATIOS = {"train": 0.70, "val": 0.15, "test": 0.15}
SEED = 20261102


def folder_label(path):
    return PurePosixPath(path).parts[-2]


class UnionFind:
    def __init__(self, nodes):
        self.parent = {node: node for node in nodes}

    def find(self, node):
        while self.parent[node] != node:
            self.parent[node] = self.parent[self.parent[node]]
            node = self.parent[node]
        return node

    def union(self, left, right):
        left, right = self.find(left), self.find(right)
        if left != right:
            self.parent[left] = right


def load_report(root, mode):
    source = root / "reports" / mode
    audit = json.loads((source / "audit.json").read_text(encoding="utf-8"))
    instances = [
        json.loads(line)
        for line in (source / "instances.jsonl").read_text(encoding="utf-8").splitlines()
        if line.strip()
    ]
    if audit["mode"] != mode:
        raise ValueError("El reporte de auditoría no corresponde al modo solicitado.")
    return audit, instances


def find_contradictory_and_redundant(exact_duplicate_groups):
    """Separar duplicados exactos contradictorios (clases distintas) de los redundantes."""
    contradictory = set()
    redundant_drop = set()
    for group in exact_duplicate_groups:
        labels = {folder_label(path) for path in group}
        if len(labels) > 1:
            contradictory.update(group)
        else:
            canonical = sorted(group)[0]
            redundant_drop.update(path for path in group if path != canonical)
    return contradictory, redundant_drop


def classify_instances(instances, contradictory, redundant_drop):
    kept = []
    excluded = []
    for row in instances:
        path = row["image_path"]
        if row["source_label"] == "m4":
            excluded.append(
                {**row, "status": "excluded", "exclusion_reason": "m4_sin_mapeo_aprobado"}
            )
        elif path in contradictory:
            excluded.append(
                {
                    **row,
                    "status": "excluded",
                    "exclusion_reason": "duplicado_contradictorio_entre_clases",
                }
            )
        elif path in redundant_drop:
            excluded.append(
                {**row, "status": "excluded", "exclusion_reason": "duplicado_exacto_redundante"}
            )
        else:
            kept.append(row)
    return kept, excluded


def build_groups(kept_paths, near_duplicate_candidates):
    union = UnionFind(kept_paths)
    for pair in near_duplicate_candidates:
        left, right = pair["left"], pair["right"]
        if left in union.parent and right in union.parent:
            union.union(left, right)
    components = defaultdict(list)
    for path in kept_paths:
        components[union.find(path)].append(path)
    ordered = sorted(components.values(), key=lambda members: sorted(members)[0])
    group_of_path = {}
    groups = {}
    for index, members in enumerate(ordered, start=1):
        group_id = f"g{index:04d}"
        groups[group_id] = sorted(members)
        for path in members:
            group_of_path[path] = group_id
    return groups, group_of_path


def assign_splits(groups, annotations_per_path, seed=SEED):
    """Asignar cada grupo completo a un único split, balanceando por número de anotaciones."""
    group_sizes = {
        group_id: sum(annotations_per_path.get(path, 0) for path in members)
        for group_id, members in groups.items()
    }
    order = list(groups)
    random.Random(seed).shuffle(order)
    assigned = {"train": 0, "val": 0, "test": 0}
    split_of_group = {}
    for group_id in order:
        size = group_sizes[group_id]
        total_so_far = sum(assigned.values()) + size
        deficit = {
            split: SPLIT_RATIOS[split] * total_so_far - assigned[split] for split in assigned
        }
        chosen = max(deficit, key=deficit.get)
        split_of_group[group_id] = chosen
        assigned[chosen] += size
    return split_of_group, assigned


def build_manifest(root, mode="full", seed=SEED):
    audit, instances = load_report(root, mode)
    contradictory, redundant_drop = find_contradictory_and_redundant(audit["exact_duplicate_files"])
    kept, excluded = classify_instances(instances, contradictory, redundant_drop)
    kept_paths = sorted({row["image_path"] for row in kept})
    annotations_per_path = defaultdict(int)
    for row in kept:
        annotations_per_path[row["image_path"]] += 1
    groups, group_of_path = build_groups(kept_paths, audit["near_duplicate_candidates"])
    split_of_group, split_annotation_totals = assign_splits(groups, annotations_per_path, seed)

    manifest_rows = []
    for row in kept:
        group_id = group_of_path[row["image_path"]]
        manifest_rows.append(
            {
                **row,
                "group_id": group_id,
                "split": split_of_group[group_id],
                "status": "kept",
                "exclusion_reason": None,
            }
        )
    for row in excluded:
        manifest_rows.append({**row, "group_id": None, "split": None})

    per_split_per_class = defaultdict(lambda: defaultdict(int))
    for row in manifest_rows:
        if row["status"] == "kept":
            per_split_per_class[row["split"]][row["source_label"]] += 1

    summary = {
        "mode": mode,
        "seed": seed,
        "split_ratios": SPLIT_RATIOS,
        "annotations_total": len(instances),
        "annotations_kept": len(kept),
        "annotations_excluded": len(excluded),
        "excluded_by_reason": {
            reason: sum(1 for row in excluded if row["exclusion_reason"] == reason)
            for reason in sorted({row["exclusion_reason"] for row in excluded})
        },
        "images_contradictory_excluded": len(contradictory),
        "images_redundant_dropped": len(redundant_drop),
        "groups_total": len(groups),
        "groups_size_distribution": dict(
            sorted(
                {
                    size: list(len(m) for m in groups.values()).count(size)
                    for size in {len(m) for m in groups.values()}
                }.items()
            )
        ),
        "annotations_per_split_per_class": {
            split: dict(classes) for split, classes in per_split_per_class.items()
        },
        "annotations_per_split_total": {
            split: sum(classes.values()) for split, classes in per_split_per_class.items()
        },
        "limits": [
            "No garantiza balance exacto de clases entre splits, solo balance global por cantidad.",
            "Los casi-duplicados agrupados son candidatos por dHash, no identidad demostrada.",
            "No crea recortes de pixeles; solo asigna grupo y split por anotacion.",
            "Excluir m4 y duplicados contradictorios no corrige el dataset de origen,"
            " solo evita entrenar con ellos.",
        ],
    }

    destination = root / "reports" / mode
    write_json(destination / "manifest-summary.json", summary)
    write_json(destination / "groups.json", groups)
    with (destination / "manifest.jsonl").open("w", encoding="utf-8") as stream:
        for row in manifest_rows:
            stream.write(json.dumps(row, ensure_ascii=False) + "\n")
    return summary


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--mode", choices=["sample", "full"], default="full")
    parser.add_argument("--seed", type=int, default=SEED)
    args = parser.parse_args()
    try:
        summary = build_manifest(ROOT, args.mode, args.seed)
    except (OSError, ValueError, KeyError) as exc:
        parser.exit(1, f"No se pudo construir el manifiesto: {exc}\n")
    print(json.dumps(summary, indent=2, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
