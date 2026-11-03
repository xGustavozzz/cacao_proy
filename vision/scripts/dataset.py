"""Adquisición verificable de CocoaMoniliaDataSet, sin ejecutar código externo."""

import argparse
import hashlib
import io
import json
import shutil
import struct
import subprocess
import urllib.request
import zipfile
import zlib
from datetime import datetime, timezone
from pathlib import Path, PurePosixPath

REPO = Path(__file__).resolve().parents[2]
CONFIG = json.loads((REPO / "vision/configs/preparacion.json").read_text(encoding="utf-8"))
SOURCE = CONFIG["dataset"]
ROOT = REPO / "data/vision/cocoamonilia"
URL = f"https://zenodo.org/api/records/{SOURCE['record_id']}/files/{SOURCE['archive']}/content"


def write_json(path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(value, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")


def safe_target(root, name):
    """Aceptar solo rutas relativas dentro del destino, también en Windows."""
    member = PurePosixPath(name)
    if member.is_absolute() or ".." in member.parts or "\\" in name or ":" in name:
        raise ValueError(f"Ruta ZIP no permitida: {name}")
    target = (root / Path(*member.parts)).resolve()
    if not target.is_relative_to(root.resolve()):
        raise ValueError(f"Ruta fuera del destino: {name}")
    return target


def get_metadata(root):
    request = urllib.request.Request(
        f"https://zenodo.org/api/records/{SOURCE['record_id']}",
        headers={"User-Agent": "CacaoObserva-dataset-preparation/1.0"},
    )
    with urllib.request.urlopen(request, timeout=60) as response:
        record = json.load(response)
    archive = next(f for f in record["files"] if f["key"] == SOURCE["archive"])
    if archive["size"] != SOURCE["size"] or archive["checksum"] != SOURCE["checksum"]:
        raise ValueError("El archivo oficial cambió: revisar configuración, no reutilizar datos.")
    if record["metadata"].get("license", {}).get("id") != SOURCE["license"]:
        raise ValueError("La licencia oficial requiere revisión.")
    write_json(root / "source/zenodo-record.json", record)
    return record


def fetch_splits(root):
    """Conservar los splits publicados como evidencia, sin adoptarlos para entrenar."""
    record = get_metadata(root)
    for name in ("train.txt", "val.txt", "test.txt"):
        entry = next(item for item in record["files"] if item["key"] == name)
        if entry["size"] > 1024 * 1024:
            raise ValueError("Listado de partición inesperadamente grande.")
        with urllib.request.urlopen(entry["links"]["self"], timeout=60) as response:
            payload = response.read(entry["size"] + 1)
        if (
            len(payload) != entry["size"]
            or "md5:" + hashlib.md5(payload).hexdigest() != entry["checksum"]
        ):
            raise ValueError(f"Integridad incorrecta de {name}.")
        destination = root / "source/published-splits" / name
        destination.parent.mkdir(parents=True, exist_ok=True)
        if destination.exists() and destination.read_bytes() != payload:
            raise ValueError(f"Listado local alterado: {name}")
        destination.write_bytes(payload)
    return {"status": "published_splits_downloaded_not_adopted"}


def read_range(start, end):
    """Rechazar un servidor que ignore Range antes de leer un ZIP completo."""
    if not 0 <= start <= end < SOURCE["size"]:
        raise ValueError("Rango fuera del archivo.")
    request = urllib.request.Request(URL, headers={"Range": f"bytes={start}-{end}"})
    with urllib.request.urlopen(request, timeout=120) as response:
        expected = f"bytes {start}-{end}/{SOURCE['size']}"
        if response.status != 206 or response.headers.get("Content-Range") != expected:
            raise ValueError("El servidor no respetó el rango HTTP solicitado.")
        data = response.read(end - start + 2)
    if len(data) != end - start + 1:
        raise ValueError("Descarga parcial incompleta.")
    return data


class RangeArchive(io.RawIOBase):
    """Lectura aleatoria mínima para que zipfile interprete el directorio central."""

    def __init__(self):
        self.position = 0

    def seekable(self):
        return True

    def seek(self, offset, whence=0):
        bases = {0: 0, 1: self.position, 2: SOURCE["size"]}
        self.position = bases[whence] + offset
        if self.position < 0:
            raise ValueError("Posición negativa.")
        return self.position

    def tell(self):
        return self.position

    def read(self, size=-1):
        end = SOURCE["size"] if size < 0 else min(self.position + size, SOURCE["size"])
        if end <= self.position:
            return b""
        if end - self.position > 32 * 1024 * 1024:
            raise ValueError("Lectura remota excesiva del directorio ZIP.")
        data = read_range(self.position, end - 1)
        self.position = end
        return data


def remote_member(info):
    """Una petición por miembro; zipfile ya resolvió tamaños/offsets ZIP64."""
    if info.file_size > 64 * 1024 * 1024 or info.compress_size > 64 * 1024 * 1024:
        raise ValueError(f"Miembro demasiado grande para la muestra: {info.filename}")
    end = min(SOURCE["size"] - 1, info.header_offset + 30 + 131070 + info.compress_size - 1)
    blob = read_range(info.header_offset, end)
    header = struct.unpack("<4s5H3I2H", blob[:30])
    if header[0] != b"PK\x03\x04" or header[2] & 1:
        raise ValueError("Cabecera ZIP inválida o cifrada.")
    offset = 30 + header[-2] + header[-1]
    compressed = blob[offset : offset + info.compress_size]
    if info.compress_type == zipfile.ZIP_STORED:
        data = compressed
    elif info.compress_type == zipfile.ZIP_DEFLATED:
        decoder = zlib.decompressobj(-15)
        data = decoder.decompress(compressed, info.file_size + 1)
        if not decoder.eof or decoder.unconsumed_tail:
            raise ValueError("Contenido ZIP incompleto o mayor que su tamaño declarado.")
    else:
        raise ValueError("Compresión ZIP no admitida para muestra.")
    if len(data) != info.file_size or zlib.crc32(data) != info.CRC:
        raise ValueError(f"Integridad CRC/tamaño inválida: {info.filename}")
    return data


def save_member(root, info, data):
    target = safe_target(root, info.filename)
    target.parent.mkdir(parents=True, exist_ok=True)
    if target.exists() and target.read_bytes() != data:
        raise ValueError(f"Ya existe un archivo local diferente: {target}")
    target.write_bytes(data)
    return {"path": info.filename, "size": len(data), "sha256": hashlib.sha256(data).hexdigest()}


def write_inventory(root, entries):
    inventory = [
        {
            "path": entry.filename,
            "size": entry.file_size,
            "compressed_size": entry.compress_size,
            "crc32": f"{entry.CRC:08x}",
            "offset": entry.header_offset,
        }
        for entry in entries
        if not entry.is_dir()
    ]
    write_json(root / "source/zip-inventory.json", inventory)


def sample(root, per_class, include_leakage_pair=False):
    if not 1 <= per_class <= 10:
        raise ValueError("Usar de 1 a 10 muestras por carpeta de origen.")
    get_metadata(root)
    with zipfile.ZipFile(RangeArchive()) as archive:
        entries = archive.infolist()
    write_inventory(root, entries)
    annotations = [
        f
        for f in entries
        if "COCO_annotations" in PurePosixPath(f.filename).parts and f.filename.endswith(".json")
    ]
    selected = list(annotations)
    for label in CONFIG["source_classes"]:
        candidates = sorted(
            (
                f
                for f in entries
                if "cocoapods_images" in PurePosixPath(f.filename).parts
                and PurePosixPath(f.filename).parent.name == label
                and Path(f.filename).suffix.lower() in {".jpg", ".jpeg", ".png"}
            ),
            key=lambda f: f.filename,
        )
        if not candidates:
            raise ValueError(f"No hay imágenes originales en {label}: revisar inventario.")
        selected.extend(candidates[:per_class])
    if not annotations:
        raise ValueError("No se encontraron anotaciones COCO: revisar inventario.")
    if include_leakage_pair:
        published = {}
        for split in ("train", "val", "test"):
            listing = root / "source/published-splits" / f"{split}.txt"
            for name in listing.read_text(encoding="utf-8-sig").splitlines():
                published[name.strip().replace("\\", "/")] = split
        groups = {}
        for info in entries:
            if info.filename in published:
                groups.setdefault((info.file_size, info.CRC), []).append(info)
        candidates = [
            items
            for items in groups.values()
            if len({published[info.filename] for info in items}) > 1
        ]
        if not candidates:
            raise ValueError("No hay candidatos CRC/tamaño que crucen las particiones publicadas.")
        pair = min(candidates, key=lambda items: items[0].file_size)
        selected.extend(info for info in pair if info not in selected)
    records = []
    for info in selected:
        print(f"Muestra: {info.filename} ({info.file_size:,} bytes)", flush=True)
        target = safe_target(root / "sample", info.filename)
        if target.exists():
            data = target.read_bytes()
            if len(data) != info.file_size or zlib.crc32(data) != info.CRC:
                raise ValueError(f"Muestra local alterada: {target}")
        else:
            data = remote_member(info)
        records.append(save_member(root / "sample", info, data))
        write_json(
            root / "source/sample-manifest.json",
            {
                "status": "partial_sample_not_training_ready",
                "record_id": SOURCE["record_id"],
                "checked_at": datetime.now(timezone.utc).isoformat(),
                "files": records,
                "integrity": "CRC32 por miembro y SHA256 local; no MD5 del ZIP completo",
            },
        )
    return {"status": "partial_sample_not_training_ready", "files": len(records)}


def verify_archive(root):
    archive = root / "source" / SOURCE["archive"]
    partial = archive.with_suffix(archive.suffix + ".part")
    candidate = archive if archive.exists() else partial
    if candidate.stat().st_size != SOURCE["size"]:
        raise ValueError("ZIP incompleto; reanudar descarga antes de verificar.")
    hashes = {name: hashlib.new(name) for name in ("md5", "sha256")}
    with candidate.open("rb") as stream:
        for block in iter(lambda: stream.read(4 * 1024 * 1024), b""):
            for digest in hashes.values():
                digest.update(block)
    if "md5:" + hashes["md5"].hexdigest() != SOURCE["checksum"]:
        raise ValueError("MD5 incorrecto; no usar el archivo como dataset verificado.")
    if candidate != archive:
        candidate.rename(archive)
    result = {
        "status": "complete_archive_verified",
        "size": SOURCE["size"],
        **{name: digest.hexdigest() for name, digest in hashes.items()},
    }
    write_json(root / "source/archive-verification.json", result)
    return result


def download(root):
    get_metadata(root)
    archive = root / "source" / SOURCE["archive"]
    if archive.exists():
        return verify_archive(root)
    partial = archive.with_suffix(archive.suffix + ".part")
    existing_size = partial.stat().st_size if partial.exists() else 0
    if existing_size == SOURCE["size"]:
        return verify_archive(root)
    if existing_size > SOURCE["size"]:
        raise ValueError("El archivo parcial supera el tamaño oficial; requiere revisión.")
    if shutil.disk_usage(root).free < SOURCE["size"] - existing_size + 1024**3:
        raise ValueError("Espacio insuficiente para completar la descarga y su verificación.")
    curl = shutil.which("curl.exe") or shutil.which("curl")
    if not curl:
        raise ValueError("Instalar curl para permitir descargas reanudables.")
    subprocess.run(
        [
            curl,
            "-fL",
            "--retry",
            "3",
            "--connect-timeout",
            "30",
            "-C",
            "-",
            "-o",
            str(archive) + ".part",
            URL,
        ],
        check=True,
    )
    return verify_archive(root)


def extract(root):
    """Extraer solo originales y COCO, tras verificar el ZIP completo."""
    verify_archive(root)
    count = 0
    with zipfile.ZipFile(root / "source" / SOURCE["archive"]) as archive:
        entries = archive.infolist()
        write_inventory(root, entries)
        selected = [
            f
            for f in entries
            if not f.is_dir()
            and {"cocoapods_images", "COCO_annotations"} & set(PurePosixPath(f.filename).parts)
        ]
        if shutil.disk_usage(root).free < sum(f.file_size for f in selected) + 1024**3:
            raise ValueError("Espacio insuficiente para extraer originales y COCO.")
        for info in selected:
            if info.file_size > 64 * 1024 * 1024:
                raise ValueError(f"Miembro demasiado grande: {info.filename}")
            save_member(root / "raw", info, archive.read(info))
            count += 1
    return {"status": "originals_and_coco_extracted_not_audited", "files": count}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "command", choices=["metadata", "splits", "sample", "download", "verify", "extract"]
    )
    parser.add_argument("--per-class", type=int, default=1)
    parser.add_argument("--include-leakage-pair", action="store_true")
    args = parser.parse_args()
    try:
        ROOT.mkdir(parents=True, exist_ok=True)
        actions = {
            "metadata": lambda: {"record_id": get_metadata(ROOT)["id"]},
            "splits": lambda: fetch_splits(ROOT),
            "sample": lambda: sample(ROOT, args.per_class, args.include_leakage_pair),
            "download": lambda: download(ROOT),
            "verify": lambda: verify_archive(ROOT),
            "extract": lambda: extract(ROOT),
        }
        print(json.dumps(actions[args.command](), ensure_ascii=False, indent=2))
    except (
        OSError,
        ValueError,
        KeyError,
        StopIteration,
        zipfile.BadZipFile,
        subprocess.CalledProcessError,
        zlib.error,
    ) as exc:
        parser.exit(1, f"Preparación interrumpida: {exc}\n")


if __name__ == "__main__":
    main()
