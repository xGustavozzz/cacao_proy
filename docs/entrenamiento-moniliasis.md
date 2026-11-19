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

## Pendiente antes de entrenar

1. Entrenar el primer baseline de cuatro clases (`h0`, `m1`, `m2`, `m3`) con los
   mismos recortes para EfficientNet-B0 y MobileNetV3 Small. El backbone se
   congelará al inicio; la selección se hará con validación, nunca con test.
2. Evaluar una única vez el test reservado: matriz de confusión, precisión,
   recall y F1 por clase, soporte, errores, latencia y límites. Sin estas
   métricas no se declara que el modelo detecta moniliasis.
3. Solo si el resultado es aceptable, guardar checkpoint, hash, clases,
   transformaciones, versión y ficha de límites; después acordar su contrato con
   backend y frontend.

## Comando inmediato

Desde la raíz del repositorio (listo para ejecutar; aún sin resultado
registrado):

```powershell
.\vision\.venv\Scripts\python.exe vision/scripts/train_baseline.py --mode full
```

Entrena solo el cabezal de cada candidato sobre los recortes, imprime el
progreso por época, elige por `val_macro_f1` y evalúa test una única vez para
el ganador. No modifica FastAPI, Angular o MongoDB.

## Límites actuales

La aplicación sigue devolviendo `pendiente_modelo`. No emite diagnóstico,
puntuación, severidad ni clasificación de otras enfermedades. `h0` se describe
como “sin síntomas visibles”; no certifica que una mazorca esté libre de
infección. Los resultados futuros serán apoyo orientativo y deben convivir con
la revisión humana.
