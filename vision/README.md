# Preparar el clasificador de Cacao Observa

Estado al **16 de noviembre de 2026**: entorno CPU comprobado, ZIP oficial
verificado y originales/COCO extraídos localmente. **No hay un modelo entrenado
para cacao**. La auditoría completa, la curación y las particiones propias siguen
pendientes; los datos locales no sirven todavía para medir precisión.

Leer los [hallazgos](../docs/preparacion-clasificador.md), la
[especificación](../specs/007-preparacion-clasificador/spec.md) y el
[alcance del producto](../docs/vision-y-alcance.md).

## Organización

- `scripts/dataset.py`: metadatos/licencia, splits publicados, muestra por rangos
  HTTP, descarga reanudable, MD5 del ZIP completo y extracción segura.
- `scripts/audit_dataset.py`: manifiestos por objeto/imagen, geometría básica,
  categorías sin mapeo, referencias repetidas, SHA-256, candidatos dHash y fugas
  entre particiones publicadas. No crea grupos ni particiones automáticamente.
- `scripts/check_environment.py`: inferencia y retropropagación sintéticas con los
  candidatos; no guarda checkpoints agrícolas.
- `scripts/inspect_annotations.py`: genera láminas para comparar recuadros y
  polígonos COCO con píxeles originales y orientados por EXIF. Se usó solo como
  revisión visual preliminar de seis imágenes.
- `configs/preparacion.json`: procedencia, etiquetas de origen y candidatos.
- `reports/preparacion-2026-11-02.json`: evidencia resumida sin fotografías.
- `tests/`: protecciones de integridad, rutas, etiquetas y límites del informe.

Entorno en `vision/.venv/`; descargas, pesos y resultados detallados en
`data/vision/`. Ambos quedan fuera de Git. Hacer `git pull` no copia estos datos.
No se ejecutan notebooks externos ni se modifica la API, Angular o MongoDB.

## Entorno separado del backend

Desde la raíz del repo, en PowerShell. El entorno ya existe en este equipo; los
primeros dos comandos permiten recrearlo en otro equipo compatible:

```powershell
.\backend\.venv\Scripts\python.exe -m venv vision/.venv
.\vision\.venv\Scripts\python.exe -m pip install -r vision/requirements-cpu.lock.txt
.\vision\.venv\Scripts\python.exe vision/scripts/check_environment.py --pretrained
```

Comprobado: Windows x64, Python 3.13.1, PyTorch `2.15.0+cpu`, Torchvision
`0.29.2+cpu`, Pillow `13.0.0`. El bloqueo usa el índice oficial CPU; no es una
configuración CUDA/Colab. `--pretrained` descarga pesos **ImageNet**, no de moniliasis.
Las cuatro salidas se inicializan al azar para la prueba y se descartan.
Para auditar sin PyTorch basta instalar `vision/requirements-data.txt` en un entorno
Python. El backend actual ya tiene el Pillow necesario para los scripts de datos.

## Reproducir muestra y auditoría

```powershell
.\vision\.venv\Scripts\python.exe vision/scripts/dataset.py splits
.\vision\.venv\Scripts\python.exe vision/scripts/dataset.py sample --per-class 1 --include-leakage-pair
.\vision\.venv\Scripts\python.exe vision/scripts/audit_dataset.py --mode sample
```

Descarga las cuatro anotaciones y cuatro fotos iniciales más un par para comprobar
duplicación. Se valida CRC/tamaño por miembro y SHA-256 local: **no es el MD5 del ZIP
completo**. Las primeras fotos por carpeta son una muestra de inspección, no una
selección representativa; las etiquetas proceden de los objetos COCO.

Resultados en `data/vision/cocoamonilia/reports/sample/`: `audit.json`, `images.json`,
`images.csv`, `instances.jsonl` y `mixed-labels.json`. Los IDs COCO se conservan junto
con `source` porque pueden repetirse entre JSON. `group_id` y `split` siguen vacíos.

La auditoría termina con código **2** si hay errores estructurales o clases sin
mapeo aprobado, **1** si no logra terminar y **0** en otro caso. Actualmente detecta
39 objetos `m4`. Código 0 no autoriza entrenar: `training_ready` continúa `false`
hasta documentar curación, grupos, particiones y revisión visual.

## Estado local de los datos y auditoría siguiente

En este equipo se completó y verificó el ZIP v2 mediante:

```powershell
.\vision\.venv\Scripts\python.exe vision/scripts/dataset.py verify
.\vision\.venv\Scripts\python.exe vision/scripts/dataset.py extract
```

La salida verificada conserva el tamaño `6187303002` y MD5
`d3531c4a62f3aaff9c146c7a8ae39a6b`. No se versionan el ZIP, las fotografías,
recortes, informes visuales ni pesos. El próximo paso, antes de cualquier
entrenamiento, es:

```powershell
.\vision\.venv\Scripts\python.exe vision/scripts/audit_dataset.py --mode full
```

Para repetir la inspección visual preliminar de las imágenes de muestra:

```powershell
.\vision\.venv\Scripts\python.exe vision/scripts/inspect_annotations.py
```

Solo después de revisar el informe completo se podrán definir grupos, excluir o
aclarar `m4` y generar recortes. No usar los `train.txt`, `val.txt` y `test.txt`
publicados como evaluación independiente: ya se comprobó una copia exacta entre
sus rutas de entrenamiento y prueba.

## Descargar o recuperar los datos en otro equipo

```powershell
.\vision\.venv\Scripts\python.exe vision/scripts/dataset.py download
.\vision\.venv\Scripts\python.exe vision/scripts/dataset.py extract
.\vision\.venv\Scripts\python.exe vision/scripts/audit_dataset.py --mode full
```

La descarga reanuda `.zip.part` y solo quita `.part` tras verificar tamaño y MD5
oficial. Puede interrumpirse con Ctrl+C y reanudarse repitiendo el comando. La
transferencia completa se pausó por su lentitud; no queda ejecutándose al terminar.
`extract` verifica nuevamente el ZIP y extrae originales/COCO, sin máscaras ni
recortes. Un archivo local diferente provoca un error. Reservar unos 15 GB para
ZIP, extracción y margen, además del entorno y experimentos.

En modo completo, una imagen esperada sin descargar se registra como error. dHash
señala pares para revisar; no demuestra identidad de planta o mazorca.

## Próximo trabajo, en orden

1. Ejecutar y revisar la auditoría de todos los píxeles extraídos, conservando originales.
2. Aclarar `m4` o documentar exclusiones de esos objetos; no inventar su significado.
3. Resolver referencias repetidas y agrupar copias entre carpetas y capturas similares.
   Buscar IDs de planta, mazorca y sesión; documentar los límites si no existen.
4. Revisar recuadros COCO frente a EXIF: las seis fotos tienen orientación 6 y son
   cuadradas. Ancho/alto iguales no prueban que las coordenadas estén bien orientadas.
5. Congelar `train/val/test` por grupos. No adoptar como prueba independiente los
   listados publicados, después de la fuga confirmada.
6. Crear recortes por mazorca con origen, bbox, etiqueta y grupo. Revisar objetos
   parciales/ocultos y acordar un encuadre equivalente en la app.
7. Comparar EfficientNet-B0 y MobileNetV3 Small con iguales particiones y presupuesto
   documentado; comenzar con el backbone congelado. Elegir usando validación.
8. Medir recall, precisión y F1 por clase/etapa, matriz de confusión, errores,
   abstención y tiempos. Reservar test para evaluación final; no ajustar sobre él.
9. Probar entradas ajenas al dominio y fotos locales revisadas por un técnico.
   Una puntuación softmax alta no garantiza certeza ni rechaza todo lo desconocido.
10. Integrar un checkpoint evaluado con clases, transformaciones, versión y hash,
    acordando contrato y pantallas con Vladimir y José.

Conservar h0/m1/m2/m3 para evaluar. La elección entre entrenar cuatro clases o un
objetivo binario sigue pendiente. `h0` significa **sin síntomas visibles**;
“inconcluso” es una política de abstención por validar, no una etiqueta del dataset.

## Verificar herramientas

```powershell
.\vision\.venv\Scripts\python.exe -m unittest discover -s vision/tests -v
.\backend\.venv\Scripts\python.exe -m ruff check vision
.\backend\.venv\Scripts\python.exe -m ruff format --check vision
```

CI tiene un trabajo ligero con Pillow y estas pruebas. No descarga datos/pesos,
entrena ni mide precisión. La prueba de modelos se ejecuta localmente de forma explícita.

## Atribución

CocoaMoniliaDataSet v2, Joan Francisco Alvarado Molina, Juan F. Restrepo-Arias,
David Velásquez, John Willian Branch Bedoya y Mikel Maiza, publicado el 25 de noviembre
de 2025. [DOI y descarga oficial](https://zenodo.org/records/17716661),
[repositorio de los autores](https://github.com/joanfco30/CocoaMoniliaDataSet),
[licencia CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
Las fotos descargadas no se modificaron. Los informes derivan de las anotaciones y
el inventario; los futuros recortes deben conservar atribución y declarar la transformación.
