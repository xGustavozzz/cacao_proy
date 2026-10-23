"""Demostración local: python -m scripts.vision_inspect RUTA, desde backend."""

import argparse
import json
import sys
from pathlib import Path

from app.vision import VisionInputError, analyze_image
from app.vision.preprocesamiento import MAX_IMAGE_BYTES


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Validar y preparar una imagen JPEG o PNG.")
    parser.add_argument("imagen", type=Path, help="Ruta del archivo de imagen.")
    args = parser.parse_args(argv)

    try:
        with args.imagen.open("rb") as file:
            image_bytes = file.read(MAX_IMAGE_BYTES + 1)
    except OSError:
        print(
            json.dumps({"error": "No se pudo leer el archivo de imagen."}, ensure_ascii=False),
            file=sys.stderr,
        )
        return 2

    try:
        result = analyze_image(image_bytes)
    except VisionInputError as error:
        print(json.dumps({"error": str(error)}, ensure_ascii=False), file=sys.stderr)
        return 1

    print(json.dumps(result, ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
