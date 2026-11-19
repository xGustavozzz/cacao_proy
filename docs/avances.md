# Registro de avances

## 19 de noviembre de 2026 (noche, más tarde aún) — Integración al backend, apagada por defecto (Gustavo pidió integrar)

`backend/app/vision/predictor.py` carga el checkpoint real
(`efficientnet_b0-unfrozen-last-block-augment`) y clasifica cuando
`VISION_MODEL_PATH` está configurado y `torch`/`torchvision` instalados en
ese entorno; sin eso, el comportamiento es idéntico al de antes
(`pendiente_modelo`) y las pruebas existentes no cambian. El contrato gana
`revision_requerida: true` (siempre, con o sin modelo), documentado en
[backend-api-guide.md](backend-api-guide.md). Se verificó la carga real del
checkpoint (no solo con mocks) contra una foto de test real. Se evaluó
primero usar un reimplementación con PIL/numpy puro para evitar instalar
`torch` en el backend, pero no coincidía exactamente con el preprocesamiento
de entrenamiento (diferencia de hasta 1.19 en píxeles normalizados) — se
descartó para no arriesgar precisión real por ahorrar una dependencia.

**No está activo en ningún entorno real todavía** — falta decidir con el
equipo si el 5.6% residual es aceptable, y con José cómo se muestra
`revision_requerida` en pantalla. Ver
[estado de entrenamiento](entrenamiento-moniliasis.md).

## 19 de noviembre de 2026 (noche, más tarde) — Aumento de datos: mejor checkpoint (Gustavo pidió usar mejor criterio técnico disponible)

Se agregó `--augment` (flip horizontal, rotación leve, color jitter sobre
`train`) a `train_baseline.py` y `calibrate_and_checkpoint.py`. Elegido con
validación (`val_macro_f1` 0.832 → 0.843, sin sobreajuste), la evaluación
final de test dio accuracy ≈83.9% (antes 79.3%) y el piso de `m1`→`h0` que
ningún umbral filtra bajó de 6 a **4 de 72 (5.6%)**. Mejora real, no
cosmética — pero no elimina el riesgo: a ese umbral (0.95) la cobertura
automática es solo 56%.

Checkpoint final: `efficientnet_b0-unfrozen-last-block-augment.pt` (local).
Gustavo asume la decisión sobre esta etapa; la documentación deja explícito
el 5.6% residual para que ningún uso futuro del checkpoint asuma precisión
perfecta. Ver [estado de entrenamiento](entrenamiento-moniliasis.md).

## 19 de noviembre de 2026 (noche) — Revisión visual de los 6 casos críticos (Claude, a pedido de Gustavo)

Revisión visual descriptiva (no experta, no sustituye criterio agronómico) de
los 6 casos donde el modelo final deja pasar `m1` como `h0` con ≥95% de
confianza. Hallazgo: `annotation_id` 237 y 238 son la misma mazorca,
fotografiada dos veces con 1 segundo de diferencia — de los 6 casos son en
realidad 5 mazorcas distintas. Esa mazorca tiene una cicatriz marrón visible
que el modelo ignoró completamente; queda pendiente confirmar si es daño
mecánico/insecto (posible etiqueta cuestionable) o síntoma real. Otras 3 no
muestran lesión visible, consistente con el hallazgo anterior de síntoma
sutil. Una tiene la foto borrosa, lo que complica evaluarla por calidad de
imagen. Detalle en
`vision/reports/revision-visual-casos-criticos-2026-11-19.json`. No cambia la
decisión de no integrar; aclara qué parte del problema es dato cuestionable
vs. síntoma genuinamente sutil. Ver
[estado de entrenamiento](entrenamiento-moniliasis.md).

## 19 de noviembre de 2026 (tarde) — Calibración de umbral y decisión de no integrar (Gustavo)

Se agregó `vision/scripts/calibrate_and_checkpoint.py`: reentrena de forma
determinista la configuración elegida (EfficientNet-B0, último bloque
descongelado), mide en test, para 10 umbrales de confianza entre 0.50 y 0.95,
cuántos casos reales de `m1` quedarían aceptados automáticamente y mal
etiquetados como `h0`, y guarda el checkpoint resultante localmente (fuera de
Git, marcado como experimental).

Resultado: el número de `m1` peligrosos que pasan sin alerta no baja de 6 de
72 (8.3%) ni exigiendo 95% de confianza — hay casos donde el modelo está
seguro y se equivoca, y ningún umbral los atrapa. **Decisión: no se integra
este modelo en la aplicación.** El riesgo de falsos negativos silenciosos en
detección temprana no es aceptable, ni siquiera con un umbral alto como red
de seguridad. Se cierra esta ronda de experimentación de arquitectura; el
camino para seguir es conseguir más datos o etiquetas revisadas de `m1`, no
seguir ajustando el modelo. Ver
[estado de entrenamiento](entrenamiento-moniliasis.md).

## 19 de noviembre de 2026 — Segunda iteración: descongelar el último bloque (Gustavo)

Se agregaron `--unfreeze-last-block` y `--skip-test` a `train_baseline.py`
para poder experimentar comparando solo con validación, sin gastar la única
mirada válida a test en cada intento. Descongelar el último bloque del
backbone (además del cabezal) subió `val_macro_f1` de 0.781 a 0.832 para
EfficientNet-B0; esa configuración se eligió con validación antes de evaluar
test. Evaluación final: **accuracy 79.3%, F1 macro 0.787**, confianza
promedio 0.866 (antes 0.745) — con mejor calibración, la abstención al 90%
de confianza bajaría de 75.7% a 42.1%.

El límite encontrado el 18 de noviembre no se movió: los falsos negativos
`m1`→`h0` siguen en ~32% (23 de 72), igual dentro del margen de ruido que
antes. Se concluye que mejorar la arquitectura no resuelve ese problema
específico; probablemente haga falta más datos de `m1` o revisión experta.
Ver [estado de entrenamiento](entrenamiento-moniliasis.md).

## 18 de noviembre de 2026 — Primer baseline entrenado y revisado (Gustavo)

Se agregó `vision/scripts/train_baseline.py`: entrena solo el cabezal
(backbone EfficientNet-B0 o MobileNetV3 Small congelado) sobre los recortes,
compara ambos candidatos con validación y evalúa el ganador una única vez
sobre test. Resultado: EfficientNet-B0 ganó por validación; en test,
**accuracy 75.3%, F1 macro 0.751**, inferencia ~24 ms/imagen en CPU.

Se agregó `vision/scripts/inspect_errors.py` para listar casos concretos de
error. Se revisaron visualmente los 22 casos (de 72) donde `m1` se predijo
como `h0` — el peor tipo de falso negativo para un sistema de alerta
temprana. Varias de esas fotos no muestran una lesión evidente a simple
vista, consistente con que `m1` es el síntoma más temprano y sutil. Se
concluye que la frontera `h0`/`m1` necesita revisión de un técnico/agrónomo
antes de decidir si este resultado es aceptable para un primer uso con
revisión humana obligatoria. No se guardó checkpoint ni se integró nada en
backend/frontend. Ver [estado de entrenamiento](entrenamiento-moniliasis.md).

## 17 de noviembre de 2026 — Recortes por mazorca (Gustavo)

Se confirmó, con los 85 casos no ambiguos de la auditoría, que CocoaMoniliaDataSet
registra siempre el bbox COCO en el espacio ya orientado por EXIF (0 excepciones).
Se agregó `vision/scripts/build_crops.py`, que aplica esa corrección y recorta
cada objeto mantenido en el manifiesto del 16 de noviembre. Resultado: 2.028
recortes generados, 0 fallos, repartidos 1.420/304/304 en train/val/test. Ver
[estado de entrenamiento](entrenamiento-moniliasis.md) y el resumen en
`vision/reports/crops-2026-11-17.json`. No se entrenó ningún modelo todavía.

## 16 de noviembre de 2026 — Auditoría completa y manifiesto de splits (Gustavo)

Se completó la descarga del ZIP oficial (verificada: 6.187.303.002 bytes, MD5
`d3531c4a62f3aaff9c146c7a8ae39a6b`) con `vision/scripts/download_parallel.py`,
se extrajeron 1.950 fotografías y las cuatro anotaciones COCO, y se ejecutó la
auditoría completa (`audit_dataset.py --mode full`). Se encontraron 85
imágenes con dimensión decodificada distinta a la declarada en COCO, 39
objetos `m4`, 39 grupos de duplicados exactos (36 contradictorios entre
clases) y 63 pares casi-duplicados por dHash; se confirmaron además 12
duplicados exactos cruzando los splits publicados.

Por decisión del equipo, se excluyen del baseline los objetos `m4` y las 72
imágenes de los 36 grupos contradictorios: el archivo es idéntico en ambos
casos, por lo que no hay forma objetiva de elegir la etiqueta correcta.
Se agregó `vision/scripts/build_manifest.py`, que aplica esa exclusión, agrupa
duplicados exactos del mismo rótulo y candidatos casi-duplicados para que
ningún grupo cruce de partición, y congela un split propio 70/15/15 por grupo.
Resultado: 2.028 de 2.162 anotaciones quedan utilizables. Ver
[estado de entrenamiento](entrenamiento-moniliasis.md) y el resumen en
`vision/reports/manifest-2026-11-16.json`. No se generaron recortes de píxeles
ni se entrenó ningún modelo.

## 2 de noviembre de 2026 — Preparación del clasificador (Gustavo)

Se preparó un entorno CPU separado, herramientas reproducibles de descarga y
auditoría, anotaciones COCO y seis fotos reales del dataset. Se confirmó un duplicado
entre entrenamiento y prueba publicados, 39 objetos `m4` sin significado aprobado
y fotografías con clases mezcladas. Ver [evidencia y límites](preparacion-clasificador.md).
Pasaron 11 pruebas de las herramientas, estilo/formato y comprobación de dependencias;
ambos candidatos ejecutaron una prueba sintética con pesos ImageNet. Se añadió un
trabajo ligero de CI pendiente de ejecución remota. No se completó la descarga
del ZIP, entrenó un modelo agrícola, inició servicios ni cambió el contrato de la app.

## 31 de octubre de 2026 — Contexto compartido del producto

Se documenta, a solicitud de Gustavo, la evolución hacia un sistema de registro, revisión humana y seguimiento de posibles síntomas de moniliasis por parcela y unidad identificada. La [visión y alcance](vision-y-alcance.md), la [hoja de ruta](hoja-ruta.md) y el [modelo de dominio propuesto](modelo-dominio-propuesto.md) separan funciones actuales de la web completa, el primer Android conectado y las ampliaciones posteriores.

Se añaden el índice de lectura, glosario, roles propuestos, responsabilidades técnicas, criterios de terminación y decisiones pendientes. Se identifican los prompts y planes históricos y se actualiza la recomendación abierta de comparación de modelos. No se implementaron módulos, modificaron contratos, descargaron datasets ni entrenaron modelos. No se arrancaron servicios ni se repitieron pruebas funcionales: esta entrega verifica documentación y enlaces.

El commit se solicita directamente sobre `main`, sin PR para esta actualización documental. No constituye revisión de otros integrantes ni elimina el flujo habitual de revisión de futuras funcionalidades.

## 20 de octubre de 2026

Se inicializó Git en `main` con el commit `df585cf`, que define el alcance y el flujo de contribución. El código de las aplicaciones se preparó después en `chore/estructura-inicial` para poder revisarlo mediante un PR cuando se conecte GitHub.

El avance incluye Angular 21, FastAPI, configuración local de MongoDB, especificación inicial y un workflow de GitHub Actions. La pantalla consulta la API y permite reintentar si falla la conexión. No hay funcionalidades de observaciones implementadas todavía.

## Comprobaciones locales

- `npm test -- --watch=false` en `frontend/`: tres pruebas aprobadas.
- `npm run build` en `frontend/`: construcción de producción correcta.
- `python -m ruff check .` y `python -m ruff format --check .` en `backend/`: correctos.
- `python -m pytest -vv` en `backend/`: tres pruebas aprobadas y una prueba de integración omitida.
- `docker compose config --quiet`: configuración válida.
- `GET http://127.0.0.1:8000/api/health`: API disponible.
- `GET http://127.0.0.1:4200/api/health`: proxy de Angular hacia FastAPI correcto.
- `GET http://127.0.0.1:4200`: respuesta HTTP 200.

Las pruebas y la comprobación HTTP se ejecutaron fuera del sandbox tras restricciones de archivos temporales y sockets locales. Estos bloqueos no correspondían a fallos de la aplicación.

## Publicación y validación remota

Se conectó el remoto [xGustavozzz/cacao_proy](https://github.com/xGustavozzz/cacao_proy) y se publicaron `main` y `chore/estructura-inicial`. El código de las aplicaciones se revisa en el [PR 1](https://github.com/xGustavozzz/cacao_proy/pull/1).

En la [primera ejecución remota](https://github.com/xGustavozzz/cacao_proy/actions/runs/39439588026), el frontend aprobó las pruebas y la construcción. El backend no llegó a ejecutar pruebas porque MongoDB detectó un kernel incompatible en `ubuntu-latest`. Se ajustó el trabajo del backend a `ubuntu-22.04`; el motivo y las referencias están en [arquitectura](arquitectura.md). Las nuevas ejecuciones y sus resultados se consultan en el PR y en Actions.

Docker Desktop estaba detenido en el equipo local. El workflow de CI incluye un servicio temporal de MongoDB y habilita la prueba real de integración.

## Pendientes de colaboración

Quedan pendientes una revisión del otro integrante, la fusión del PR, la protección de `main`, los issues y el tablero. La preparación desde este chat utilizó Codex; no constituye evidencia de uso de GitHub Copilot ni de ejecución de GitHub Spec Kit.


## 23 de octubre de 2026 — API de observaciones y persistencia (Vladimir)

Se implementó el alcance completo de la API del backend según `specs/004-registro-observaciones`:
- Inicialización idempotente de MongoDB con índices y siembra de parcelas demostrativas (`backend/scripts/init_db.py`).
- Servicio de almacenamiento local de imágenes (`backend/storage/images`) con rollback ante fallos de persistencia.
- Endpoint `GET /api/parcelas` para consultar parcelas demostrativas.
- Endpoint multipart `POST /api/observaciones` con validaciones de tamaño (5 MiB), binarios JPEG/PNG y persistencia en MongoDB con estado `pendiente_modelo`.
- Endpoint `GET /api/observaciones` con filtros por parcela, rango de fechas UTC inclusivo, orden cronológico y paginación.
- Endpoint `GET /api/observaciones/{id}` para consulta de detalle.
- Endpoint `GET /api/imagenes/{nombre}` para servir imágenes con protección contra *path traversal*.
- Se implementaron 29 pruebas unitarias automatizadas con `pytest` y validaciones con `ruff check` y `ruff format` aprobadas al 100%.
- Se documentó la [guía de integración de la API](backend-api-guide.md) para el equipo.
