"""Comparar coordenadas COCO sobre píxeles originales y orientados por EXIF."""

import json

from dataset import ROOT
from PIL import Image, ImageDraw, ImageOps


def render(tree, output):
    rows = []
    for annotation in sorted(tree.rglob("instances_*.json")):
        data = json.loads(annotation.read_text(encoding="utf-8"))
        folder = annotation.stem.removeprefix("instances_")
        base = annotation.parent.parent / "cocoapods_images" / folder
        selected = [im for im in data["images"] if (base / im["file_name"]).exists()][:2]
        for entry in selected:
            with Image.open(base / entry["file_name"]) as source:
                raw = source.convert("RGB")
                oriented = ImageOps.exif_transpose(source).convert("RGB")
                orientation = source.getexif().get(274, 1)
            objects = [a for a in data["annotations"] if a["image_id"] == entry["id"]]
            panels = []
            for label, image in [("RAW", raw), ("EXIF", oriented)]:
                image.thumbnail((470, 470))
                panel = Image.new("RGB", (500, 530), "white")
                panel.paste(image, ((500 - image.width) // 2, 45))
                draw = ImageDraw.Draw(panel)
                draw.text((12, 8), f"{folder} {label} orientation={orientation}", fill="black")
                draw.text((12, 26), entry["file_name"], fill="black")
                sx = image.width / entry["width"]
                sy = image.height / entry["height"]
                dx = (500 - image.width) // 2
                for a in objects:
                    x, y, w, h = a["bbox"]
                    draw.rectangle(
                        (dx + x * sx, 45 + y * sy, dx + (x + w) * sx, 45 + (y + h) * sy),
                        outline="red",
                        width=3,
                    )
                    for polygon in a.get("segmentation", []):
                        points = [
                            (dx + polygon[i] * sx, 45 + polygon[i + 1] * sy)
                            for i in range(0, len(polygon), 2)
                        ]
                        draw.line(points + [points[0]], fill="yellow", width=2)
                panels.append(panel)
            row = Image.new("RGB", (1000, 530), "white")
            for i, panel in enumerate(panels):
                row.paste(panel, (i * 500, 0))
            rows.append(row)
    output.mkdir(parents=True, exist_ok=True)
    for index in range(0, len(rows), 2):
        sheet = Image.new("RGB", (1000, 530 * min(2, len(rows) - index)), "white")
        for offset, row in enumerate(rows[index : index + 2]):
            sheet.paste(row, (0, offset * 530))
        sheet.save(output / f"coordinates-{index // 2}.png")
    print(json.dumps({"rows": len(rows), "directory": str(output)}))


if __name__ == "__main__":
    render(ROOT / "sample", ROOT / "reports/coordinates")
