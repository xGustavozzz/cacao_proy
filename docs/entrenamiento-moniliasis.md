# Estado de entrenamiento de moniliasis

Actualizado el **16 de noviembre de 2026** (segunda revisión del día).
Responsable: Gustavo (visión y datos). Esta guía distingue el trabajo
comprobado de lo que todavía no se puede presentar como resultado del modelo.

## Hecho y comprobado

- Se eligió como fuente inicial CocoaMoniliaDataSet v2, publicado en
  [Zenodo](https://zenodo.org/records/17716661) bajo licencia CC BY 4.0.
- El ZIP oficial se descargó localmente (con `scripts/download_parallel.py`),
  verificó `6187303002` bytes y el MD5 `d3531c4a62f3aaff9c146c7a8ae39a6b`.
- Se extrajeron 1.950 rutas de fotografías originales y cuatro anotaciones COCO.
  Los archivos grandes permanecen en `data/vision/`, fuera de Git.
- El entorno independiente `vision/.venv` ejecuta PyTorch CPU y los candidatos
  EfficientNet-B0 y MobileNetV3 Small sobre datos sintéticos. No son pesos de
  cacao ni resultados de precisión.
- Una muestra visual de seis imágenes mostró que, en esos casos, las coordenadas
  COCO se alinean tras aplicar la orientación EXIF.
- Se confirmó una foto idéntica entre los listados públicos de train y test;
  por ello esos listados no serán la evaluación independiente del proyecto.
- **Auditoría completa ejecutada sobre las 1.950 imágenes**
  (`audit_dataset.py --mode full`): 85 imágenes con dimensión decodificada
  distinta a la declarada en COCO, 39 objetos `m4`, 39 grupos de duplicados
  exactos (36 contradictorios entre clases: mismo archivo con dos etiquetas
  distintas) y 63 pares casi-duplicados por dHash. Fuga confirmada también en
  los splits publicados: 12 duplicados exactos cruzando train/val/test.
- **Decisión de equipo (16 de noviembre):** excluir del baseline los objetos
  `m4` y las 72 imágenes de los 36 grupos contradictorios, por no existir forma
  objetiva de elegir cuál etiqueta es correcta cuando el archivo es idéntico.
- **Manifiesto de grupos y splits generado** (`build_manifest.py`): agrupa
  duplicados exactos del mismo rótulo y candidatos casi-duplicados para que
  ningún grupo cruce de partición, y congela un split propio 70/15/15 por
  grupo. Resultado: 2.028 de 2.162 anotaciones quedan utilizables. Reporte
  completo en `data/vision/.../reports/full/` (fuera de Git); resumen sin rutas
  en `vision/reports/manifest-2026-11-16.json`.

- **Recortes generados** (17 de noviembre, `build_crops.py`): 85 fotos no
  cuadradas confirmaron, sin excepción, que COCO registra el bbox en el
  espacio ya orientado por EXIF; se aplicó esa regla a las 1.950 fotos. Resultado:
  **2.028 recortes, 0 fallos**, repartidos 1.420/304/304 en train/val/test, uno
  por objeto mantenido en el manifiesto. Sin margen alrededor del bbox (el
  encuadre exacto no está acordado con backend/frontend).
- **Primer baseline entrenado** (18 de noviembre, `train_baseline.py`, 5
  épocas, backbone congelado): EfficientNet-B0 ganó por validación
  (`val_macro_f1` 0.781 vs 0.772 de MobileNetV3 Small). Evaluación única sobre
  test: **accuracy 75.3%, F1 macro 0.751**; F1 por clase entre 0.68 (`m1`) y
  0.83 (`m3`). Inferencia ~24 ms/imagen en CPU. Reporte completo en
  `data/vision/.../reports/full/baseline-training.json` (fuera de Git);
  resumen en `vision/reports/baseline-2026-11-18.json`.
- **Límite real encontrado, no solo numérico:** de las 72 fotos de `m1` en
  test, 22 (30.6%) el modelo las predijo `h0` (falso negativo, el peor caso
  posible en un sistema de alerta temprana). Al revisar visualmente las fotos
  con más confianza equivocada (`inspect_errors.py`), varias no muestran una
  lesión evidente ni para el ojo humano sin entrenamiento agronómico — es
  consistente con que `m1` es, por definición, el síntoma más temprano y
  sutil. No se concluye que sea un error del pipeline; se concluye que la
  frontera `h0`/`m1` es intrínsecamente difícil y necesita revisión de alguien
  con criterio agronómico real antes de confiar en el modelo ahí. Casos
  listados (sin rutas absolutas) en
  `vision/reports/m1-confundido-con-h0-2026-11-18.json`.

- **Segunda iteración: último bloque del backbone descongelado** (19 de
  noviembre, `--unfreeze-last-block`). Se comparó primero solo con validación
  (`--skip-test`): subió de 0.781 a 0.832 de `val_macro_f1` para
  EfficientNet-B0, mejora clara y no ruido. Con esa configuración elegida
  *antes* de mirar test, se hizo la evaluación final (única, como corresponde
  a una configuración nueva): **accuracy 79.3%, F1 macro 0.787**, confianza
  promedio subió de 0.745 a 0.866 (mucho mejor calibrado: al exigir 90% de
  confianza, la abstención bajaría de 75.7% a 42.1%).
- **Lo que esta iteración NO resolvió:** los falsos negativos `m1`→`h0` siguen
  en 23 de 72 (31.9%), estadísticamente igual que antes (22 de 72, 30.6% — la
  diferencia es ruido con tan pocas muestras). Mejorar la arquitectura no tocó
  ese límite específico; es evidencia de que el problema ahí es de
  información (pocos ejemplos de `m1`, o frontera visual genuinamente sutil),
  no de capacidad del modelo. Reporte completo en
  `vision/reports/baseline-2026-11-19-unfrozen.json`.

## Pendiente antes de integrar

1. Conseguir revisión de un técnico/agrónomo sobre los casos `m1`→`h0`:
   confirmar si el síntoma es real pero sutil, o si la etiqueta del dataset es
   cuestionable ahí. Descongelar capas del backbone no lo resolvió.
2. Diseñar el flujo de abstención: con esta configuración, un umbral de 90%
   de confianza dejaría pasar automáticamente ~58% de los casos y mandaría el
   resto a revisión humana. Falta acordar el umbral y el flujo con el equipo.
3. Decidir si el resultado (79.3% accuracy, con el límite conocido en `m1`) es
   *aceptable* para un primer uso con revisión humana obligatoria, o si hace
   falta más datos de `m1` antes de guardar un checkpoint.
4. Solo si el resultado se declara aceptable, guardar checkpoint, hash, clases,
   transformaciones, versión y ficha de límites; después acordar su contrato con
   backend y frontend.

## Comandos para reproducir

Desde la raíz del repositorio:

```powershell
.\vision\.venv\Scripts\python.exe vision/scripts/train_baseline.py --mode full
.\vision\.venv\Scripts\python.exe vision/scripts/inspect_errors.py
```

El primero reproduce el entrenamiento (determinista, mismo seed). El segundo
reentrena solo el ganador y lista, para cualquier par de clases
(`--true-label`/`--predicted-label`), los casos concretos con su foto fuente,
bbox y confianza. Ninguno modifica FastAPI, Angular o MongoDB.

## Límites actuales

La aplicación sigue devolviendo `pendiente_modelo`. No emite diagnóstico,
puntuación, severidad ni clasificación de otras enfermedades. `h0` se describe
como “sin síntomas visibles”; no certifica que una mazorca esté libre de
infección. Los resultados futuros serán apoyo orientativo y deben convivir con
la revisión humana.
