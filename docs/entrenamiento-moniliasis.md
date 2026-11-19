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

- **Calibración de umbral de confianza** (19 de noviembre,
  `calibrate_and_checkpoint.py`): se midió, para 10 umbrales entre 0.50 y
  0.95, cuántos `m1` reales quedarían aceptados automáticamente (sin revisión)
  y mal etiquetados como `h0`. **El número no baja de 6 de 72 (8.3%) ni
  exigiendo 95% de confianza** — hay un grupo de casos donde el modelo está
  seguro y se equivoca; ningún umbral de confianza los atrapa. Checkpoint
  guardado localmente (`data/vision/.../checkpoints/`, fuera de Git) con
  metadatos; resumen en `vision/reports/threshold-tradeoff-2026-11-19.json` y
  `vision/reports/checkpoint-2026-11-19.json`.

## Decisión (19 de noviembre, Gustavo)

**No se integra este modelo en la aplicación.** Un umbral de confianza no es
suficiente red de seguridad: demostramos que deja pasar sin alerta ~8% de
casos de síntoma temprano como si fueran sanos. Para un sistema de detección
temprana, ese riesgo no es aceptable incluso con revisión humana parcial.

Se cierra esta ronda de experimentación de arquitectura (congelado y último
bloque descongelado no tocan este límite). El checkpoint queda guardado como
evidencia de investigación reproducible, no como artefacto listo para
backend/frontend.

- **Revisión visual de los 6 casos "piso"** (19 de noviembre, no experta, por
  Claude): identificó que `annotation_id` 237 y 238 son **la misma mazorca**
  fotografiada dos veces con 1 segundo de diferencia — de los 6 casos son en
  realidad 5 mazorcas distintas. Esa mazorca tiene una cicatriz marrón visible
  que el modelo ignoró por completo (99% de confianza en "sano"); queda
  pendiente que alguien con criterio agronómico confirme si es daño
  mecánico/de insecto o síntoma real. Otras 3 (204, 650, 127) no muestran
  ninguna lesión visible a simple vista. Una (268) tiene la foto borrosa y mal
  encuadrada, lo que complica cualquier evaluación por calidad de imagen antes
  que por el síntoma. Detalle completo, con rutas, en
  `vision/reports/revision-visual-casos-criticos-2026-11-19.json`. Esta
  revisión es descriptiva, no un diagnóstico — no reemplaza criterio
  agronómico real.

## Tercera iteración: aumento de datos (19 de noviembre, noche)

Se agregó `--augment` (flip horizontal, rotación leve, color jitter sobre
`train` únicamente) a `train_baseline.py` y `calibrate_and_checkpoint.py`.
Comparado primero solo con validación: `val_macro_f1` subió de 0.832 a
**0.843** para EfficientNet-B0, sin la señal de sobreajuste que aparecía
antes en la época 5. Con esa configuración elegida, la evaluación final de
test dio **accuracy ≈83.9%** (a 98% de cobertura) — mejor que la iteración
anterior (79.3%).

Más relevante: el piso de `m1`→`h0` que ningún umbral de confianza filtraba
**bajó de 6 a 4 de 72 (5.6%)**, con cobertura del 56% a ese umbral (0.95). Es
una mejora real y medible con una técnica legítima, no una corrección
cosmética. **No elimina el problema**: a ese nivel de confianza, 4 de cada 72
`m1` reales seguirían pasando como "sano" sin ninguna alerta, y solo algo más
de la mitad de los casos totales quedarían cubiertos automáticamente.

Checkpoint final de esta ronda:
`efficientnet_b0-unfrozen-last-block-augment.pt` (local, fuera de Git).
Resúmenes en `vision/reports/baseline-2026-11-19-augment-val.json` y
`vision/reports/threshold-tradeoff-2026-11-19-augment.json`.

## Decisión actualizada (19 de noviembre, noche)

Gustavo asumió la decisión de esta etapa. El modelo mejoró con una técnica
legítima (aumento de datos) y queda como el mejor checkpoint disponible,
documentado y reproducible. **El riesgo de falsos negativos silenciosos en
`m1` se redujo pero no desapareció** (4 de 72, 5.6%, incluso al 95% de
confianza) — esta documentación lo deja explícito para que cualquier uso
futuro del checkpoint se haga con ese límite conocido, no asumiendo precisión
perfecta.

## Integración al backend (19 de noviembre, noche)

`backend/app/vision/predictor.py` ya puede cargar este checkpoint y
clasificar de verdad, **pero queda apagado por defecto**: solo se activa si
se configura `VISION_MODEL_PATH` (ver `.env.example` del backend) y se
instala `torch`/`torchvision` en ese entorno — sin eso, el comportamiento es
exactamente el de antes (`pendiente_modelo`), así que ningún despliegue
existente cambia solo. El contrato de la API gana el campo
`revision_requerida`, que es **siempre `true`** (con o sin modelo real): el
código mismo documenta que ninguna evaluación elimina el riesgo. Detalle del
contrato en [backend-api-guide.md](backend-api-guide.md).

Esto es código funcional y probado (incluida una verificación real contra el
checkpoint, aparte de las pruebas con mocks), no una decisión de que esté
listo para usuarios reales. Sigue pendiente lo de abajo.

## Pendiente antes de activarlo en producción

1. Conseguir más fotos etiquetadas de `m1`, o revisión de un técnico/agrónomo
   sobre los casos confundidos — sigue siendo la única vía para cerrar el
   5.6% restante; ajustar el modelo ya no está dando más margen fácil.
2. Específicamente: confirmar si la marca visible en el ejemplar 237/238 es
   moniliasis o daño no relacionado (posible etiqueta cuestionable del
   dataset de origen).
3. Acordar con José cómo se muestra `revision_requerida` en pantalla — el
   backend ya lo expone, pero nada en el frontend lo usa todavía.
4. Decidir con el equipo si el 5.6% residual es un riesgo aceptable para una
   primera versión con revisión humana obligatoria antes de activar
   `VISION_MODEL_PATH` en un entorno que usuarios reales puedan ver.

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
