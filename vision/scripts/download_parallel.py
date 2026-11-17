"""Descargar el ZIP oficial por bloques reanudables y verificar su MD5 completo."""

import argparse
import concurrent.futures
import hashlib
import json
import shutil
import time
import urllib.error
import urllib.request
from pathlib import Path

from dataset import ROOT, SOURCE, URL, get_metadata, verify_archive, write_json


def download(root: Path, workers=8, chunk_size=32 * 1024 * 1024):
    get_metadata(root)
    archive = root / "source" / SOURCE["archive"]
    if archive.exists():
        return verify_archive(root)
    partial = archive.with_suffix(".zip.part")
    cache = root / "source" / "download-chunks"
    cache.mkdir(parents=True, exist_ok=True)
    size = SOURCE["size"]
    ranges = [(start, min(size, start + chunk_size)) for start in range(0, size, chunk_size)]
    if shutil.disk_usage(root).free < size * 2 + 1024**3:
        raise ValueError(
            "Se requieren espacio para bloques y ensamblado, sin borrar la descarga previa."
        )
    if partial.exists():
        with partial.open("rb") as stream:
            for start, end in ranges:
                target = cache / f"{start:012d}.bin"
                if end > partial.stat().st_size:
                    break
                if target.exists():
                    continue
                stream.seek(start)
                target.write_bytes(stream.read(end - start))

    def fetch(pair):
        start, end = pair
        target = cache / f"{start:012d}.bin"
        for attempt in range(6):
            have = target.stat().st_size if target.exists() else 0
            if have == end - start:
                return have
            if have > end - start:
                raise ValueError(f"Bloque local demasiado grande: {target.name}")
            request = urllib.request.Request(
                URL,
                headers={
                    "Range": f"bytes={start + have}-{end - 1}",
                    "User-Agent": "CacaoObserva-training/1.0",
                },
            )
            try:
                with urllib.request.urlopen(request, timeout=60) as response:
                    expected = f"bytes {start + have}-{end - 1}/{size}"
                    if response.status != 206 or response.headers.get("Content-Range") != expected:
                        raise ValueError("El servidor no respetó el rango; no se mezcla contenido.")
                    with target.open("ab") as stream:
                        while block := response.read(256 * 1024):
                            stream.write(block)
                if target.stat().st_size == end - start:
                    return end - start
            except (OSError, urllib.error.URLError):
                if attempt == 5:
                    raise
                time.sleep(min(30, 2**attempt))
        raise ValueError("Bloque incompleto tras reintentos.")

    start_time = time.monotonic()
    done = 0
    with concurrent.futures.ThreadPoolExecutor(max_workers=workers) as executor:
        futures = [executor.submit(fetch, pair) for pair in ranges]
        for future in concurrent.futures.as_completed(futures):
            done += future.result()
            elapsed = time.monotonic() - start_time
            print(
                json.dumps(
                    {
                        "downloaded_MB": round(done / 1e6),
                        "total_MB": round(size / 1e6),
                        "elapsed_s": round(elapsed),
                        "MB_s": round(done / max(1, elapsed) / 1e6, 2),
                    }
                ),
                flush=True,
            )
    assembled = root / "source" / (SOURCE["archive"] + ".assembling")
    with assembled.open("wb") as destination:
        for start, end in ranges:
            source = cache / f"{start:012d}.bin"
            if source.stat().st_size != end - start:
                raise ValueError("Bloque incompleto al ensamblar.")
            with source.open("rb") as stream:
                shutil.copyfileobj(stream, destination, 4 * 1024 * 1024)
    # Conservar el .part anterior hasta que el ensamblado supere el MD5 oficial.
    digest = hashlib.md5()
    with assembled.open("rb") as stream:
        for block in iter(lambda: stream.read(4 * 1024 * 1024), b""):
            digest.update(block)
    if "md5:" + digest.hexdigest() != SOURCE["checksum"]:
        write_json(
            root / "source/download-error.json",
            {"error": "MD5 incorrecto", "md5": digest.hexdigest()},
        )
        raise ValueError("El archivo ensamblado no coincide con el MD5 oficial.")
    assembled.rename(archive)
    return verify_archive(root)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--workers", type=int, choices=range(1, 9), default=8)
    args = parser.parse_args()
    print(json.dumps(download(ROOT, args.workers), indent=2), flush=True)
