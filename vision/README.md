# Preparar el clasificador de Cacao Observa

Estado al **16 de noviembre de 2026**: entorno CPU comprobado, ZIP oficial
verificado, originales/COCO extraídos y auditoría completa ejecutada sobre las
1.950 fotografías. Se generó un manifiesto propio de grupos y splits que excluye
`m4` y los duplicados contradictorios entre clases. **No hay un modelo entrenado
para cacao**. Faltan los recortes por mazorca con orientación EXIF aplicada antes
de que estos datos sirvan para entrenar o medir precisión.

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
- `scripts/download_parallel.py`: descarga el ZIP oficial por bloques reanudables
  en paralelo y verifica su MD5 completo antes de aceptarlo. Es lo que se usó
  para completar la descarga de 5.8 GB; `dataset.py download` sigue siendo la
  vía secuencial de referencia.
- `scripts/build_manifest.py`: a partir del reporte de auditoría completo,
  excluye `m4` y los duplicados contradictorios entre clases, agrupa duplicados
  exactos/casi-duplicados para que ninguna copia cruce de partición y congela un
  split propio `train/val/test`. No recorta píxeles ni entrena.
- `configs/preparacion.json`: procedencia, etiquetas de origen y candidatos.
- `scripts/build_crops.py`: a partir del manifiesto, recorta cada objeto COCO
  mantenido sobre la imagen ya orientada por EXIF (confirmado al 100% en los
  casos no ambiguos: COCO registra el bbox en el espacio orientado, no en el
  del sensor). No reescala ni aumenta la imagen.
- `scripts/train_baseline.py`: entrena solo el cabezal (backbone EfficientNet-B0
  o MobileNetV3 Small congelado) sobre los recortes, compara ambos candidatos
  con validación y evalúa el ganador una única vez sobre test.
- `reports/preparacion-2026-11-02.json`: evidencia resumida de la muestra inicial.
- `reports/manifest-2026-11-16.json`: resumen (sin rutas de archivo) del
  manifiesto de grupos/splits generado sobre el dataset completo.
- `reports/crops-2026-11-17.json`: resumen de los recortes generados por
  split/clase.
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

## Agrupar duplicados y congelar splits propios

La auditoría completa sobre las 1.950 fotografías encontró 39 objetos `m4`, 39
grupos de duplicados exactos (36 contradictorios entre clases: el mismo archivo
etiquetado con dos clases distintas) y 63 pares casi-duplicados por dHash. Se
decidió, por acuerdo explícito del equipo, **excluir del baseline los objetos
`m4` y las 72 imágenes de los 36 grupos contradictorios**: no hay forma objetiva
de elegir cuál etiqueta es correcta cuando el archivo es idéntico, y adivinar
introduciría ruido real en un problema de diagnóstico.

```powershell
.\vision\.venv\Scripts\python.exe vision/scripts/build_manifest.py --mode full
```

Genera, en `data/vision/cocoamonilia/reports/full/` (fuera de Git):

- `manifest.jsonl`: una fila por anotación con `group_id`, `split` y, si quedó
  fuera, el motivo (`m4_sin_mapeo_aprobado`, `duplicado_contradictorio_entre_clases`
  o `duplicado_exacto_redundante`).
- `groups.json`: rutas que comparten grupo (duplicado exacto del mismo rótulo o
  candidato casi-duplicado); ningún grupo cruza de partición.
- `manifest-summary.json`: conteos por split/clase; copia sin rutas versionada
  en `vision/reports/manifest-2026-11-16.json`.

Resultado actual: 2.028 de 2.162 anotaciones quedan utilizables, repartidas
70/15/15 por grupo (no por anotación individual) en train/val/test. Los
casi-duplicados se agrupan como candidatos preventivos; no se demuestra que
sean la misma mazorca.

## Generar los recortes por mazorca

```powershell
.\vision\.venv\Scripts\python.exe vision/scripts/build_crops.py --mode full
```

Para cada anotación mantenida en el manifiesto: abre la foto, aplica
`ImageOps.exif_transpose`, recorta con el bbox COCO tal cual (sin margen,
`--margin` por defecto `0.0`) y guarda en
`data/vision/cocoamonilia/crops/full/<split>/<clase>/<annotation_id>.jpg`
(fuera de Git). Ejecutado el 17 de noviembre: **2.028 recortes generados, 0
fallos**, repartidos 1.420/304/304 en train/val/test. El encuadre exacto
(margen 0) todavía no está acordado con backend/frontend como el que usará la
app; puede cambiar antes de entrenar el baseline.

## Entrenar el primer baseline (backbone congelado)

```powershell
.\vision\.venv\Scripts\python.exe vision/scripts/train_baseline.py --mode full
```

Para EfficientNet-B0 y MobileNetV3 Small (pesos ImageNet ya en
`data/vision/torch-cache/`, sin red): congela el backbone, entrena solo el
cabezal (`Linear` nuevo de 4 salidas) sobre `train`, evalúa en `val` cada época
e imprime el progreso. Elige el candidato con mejor `val_macro_f1` y **evalúa
test una única vez**, solo para ese candidato: matriz de confusión, precisión,
recall y F1 por clase, soporte, latencia de inferencia en CPU y diagnósticos de
abstención exploratorios (no es una política acordada). Parámetros opcionales:
`--epochs` (5), `--lr` (1e-3), `--batch-size` (16). Reporte completo en
`data/vision/cocoamonilia/reports/full/baseline-training.json` (fuera de Git).

Esto todavía no es un checkpoint evaluado para integrar en la app: falta
decidir, con el resultado real en mano, si es aceptable antes de guardarlo con
hash, clases, transformaciones y ficha de límites.

Ejecutado el 18 de noviembre: ganó **EfficientNet-B0** por validación;
**accuracy 75.3%, F1 macro 0.751** en test, ~24 ms/imagen en CPU. El hallazgo
más relevante no es la cifra: 22 de 72 fotos de `m1` en test se predijeron
como `h0` (falso negativo). Revisar casos concretos con:

```powershell
.\vision\.venv\Scripts\python.exe vision/scripts/inspect_errors.py
```

Reentrena el ganador de forma determinista y lista, para el par de clases que
se le indique (por defecto `m1` predicho como `h0`), la foto fuente, el bbox
y la confianza de cada caso — útil para pedirle a alguien con criterio
agronómico que revise fotos concretas, no solo una cifra agregada. Resumen
sin rutas absolutas en
`vision/reports/m1-confundido-con-h0-2026-11-18.json`.

## Segunda iteración y decisión de no integrar (19 de noviembre)

```powershell
.\vision\.venv\Scripts\python.exe vision/scripts/train_baseline.py --unfreeze-last-block --skip-test
.\vision\.venv\Scripts\python.exe vision/scripts/calibrate_and_checkpoint.py --unfreeze-last-block
```

El primero compara descongelar el último bloque del backbone contra el
congelado, mirando solo validación (`--skip-test`, para no gastar la única
evaluación de test en cada experimento). Mejoró `val_macro_f1` de 0.781 a
0.832; con esa configuración elegida, la evaluación única de test dio
accuracy 79.3% y F1 macro 0.787 — mejor en general, pero el problema
específico `m1`→`h0` no se movió (sigue en ~32%).

El segundo (`calibrate_and_checkpoint.py`) reentrena esa configuración,
mide cuántos `m1` reales quedarían aceptados automáticamente (sin revisión)
y mal etiquetados como `h0` para 10 umbrales de confianza, y guarda el
checkpoint en `data/vision/cocoamonilia/checkpoints/` (fuera de Git).
Resultado: ese número no baja de 6 de 72 (8.3%) ni al 95% de confianza —
el modelo está seguro y se equivoca en esos casos; ningún umbral los filtra.

**Decisión: no se integra este modelo en la aplicación.** El checkpoint queda
como evidencia de investigación reproducible, no como artefacto de
producción. Resúmenes sin rutas absolutas en
`vision/reports/baseline-2026-11-19-unfrozen.json`,
`vision/reports/threshold-tradeoff-2026-11-19.json` y
`vision/reports/checkpoint-2026-11-19.json`.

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

1. ~~Ejecutar y revisar la auditoría de todos los píxeles extraídos.~~ Hecho el
   16 de noviembre: 85 `dimensions_disagree`, 39 `m4`, 39 grupos de duplicados
   exactos y 63 casi-duplicados por dHash.
2. ~~Aclarar `m4` o documentar exclusiones de esos objetos.~~ Excluido del
   baseline; no se investigó su significado agronómico.
3. ~~Resolver referencias repetidas y agrupar copias.~~ Hecho con
   `build_manifest.py`: contradictorios excluidos, duplicados exactos
   deduplicados, casi-duplicados agrupados. No se identificaron IDs de planta,
   mazorca o sesión en los metadatos COCO.
4. Revisar recuadros COCO frente a EXIF **a escala completa**: solo se
   comprobaron seis fotos (orientación 6, cuadradas). Ancho/alto iguales no
   prueban que las 1.950 imágenes estén bien orientadas.
5. ~~Congelar `train/val/test` por grupos.~~ Hecho con `build_manifest.py`
   (70/15/15 por grupo). Sigue sin usarse el split publicado, por la fuga
   confirmada.
6. Crear recortes por mazorca con origen, bbox, etiqueta, grupo y split
   (aplicando primero la corrección EXIF del punto 4). Revisar objetos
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
