"""Convierte fotografías a WebP optimizado para la web.

Uso:
    python frontend/tools/optimizar-imagenes.py entrada/*.png

Deja los resultados en frontend/public/images/ con el mismo nombre base y
extensión .webp. Redimensiona a un ancho máximo razonable para pantalla,
elimina metadatos y ajusta la calidad buscando un peso objetivo.

Requiere Pillow (está en backend/.venv).
"""

import sys
from pathlib import Path

from PIL import Image

DESTINO = Path(__file__).resolve().parents[1] / "public/images"

# Ancho máximo según orientación. Más allá de esto no se gana nitidez
# percibida en pantalla y el peso crece rápido.
ANCHO_MAX_HORIZONTAL = 1920
ANCHO_MAX_VERTICAL = 1280

PESO_OBJETIVO_KB = 220
CALIDAD_INICIAL = 82
CALIDAD_MINIMA = 62


def optimizar(origen: Path) -> None:
    with Image.open(origen) as imagen:
        imagen = imagen.convert("RGB")
        ancho, alto = imagen.size
        limite = ANCHO_MAX_HORIZONTAL if ancho >= alto else ANCHO_MAX_VERTICAL

        if ancho > limite:
            nuevo_alto = round(alto * limite / ancho)
            imagen = imagen.resize((limite, nuevo_alto), Image.LANCZOS)

        DESTINO.mkdir(parents=True, exist_ok=True)
        salida = DESTINO / f"{origen.stem}.webp"

        calidad = CALIDAD_INICIAL
        while True:
            imagen.save(salida, "WEBP", quality=calidad, method=6)
            peso_kb = salida.stat().st_size / 1024
            if peso_kb <= PESO_OBJETIVO_KB or calidad <= CALIDAD_MINIMA:
                break
            calidad -= 5

        print(
            f"{origen.name:34} -> {salida.name:30} "
            f"{imagen.width}x{imagen.height}  {peso_kb:6.1f} KB  (q{calidad})"
        )


def main(argumentos: list[str]) -> int:
    if not argumentos:
        print(__doc__)
        return 1

    rutas = [Path(a) for patron in argumentos for a in sorted(Path().glob(patron))] or [
        Path(a) for a in argumentos
    ]
    faltantes = [r for r in rutas if not r.is_file()]
    if faltantes:
        print("No se encontraron:", ", ".join(str(f) for f in faltantes))
        return 1

    for ruta in rutas:
        optimizar(ruta)
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
