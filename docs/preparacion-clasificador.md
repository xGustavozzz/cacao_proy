# Preparación de visión: estado comprobado

## Actualización del 30 de diciembre de 2026

La auditoría completa y el trabajo posterior están ejecutados y documentados en
[vision/README.md](../vision/README.md) y
[entrenamiento-moniliasis.md](entrenamiento-moniliasis.md): 1.950 fotografías
auditadas, 2.028 anotaciones utilizables, manifiesto propio de grupos y splits
70/15/15, 2.028 recortes y un baseline EfficientNet-B0 entrenado y evaluado. La
tercera iteración (último bloque descongelado con aumento de datos) alcanzó
~83,9% de accuracy a 98% de cobertura, pero dejó 4 de 72 falsos negativos
`m1`→`h0` incluso al 95% de confianza.

**Decisión vigente: el modelo no se integra en la aplicación.** La API sigue
devolviendo `pendiente_modelo` por defecto y el checkpoint queda como evidencia
de investigación reproducible. Las secciones fechadas de abajo conservan el
estado de cada momento, no el actual.

## Actualización del 16 de noviembre de 2026

Gustavo descargó el archivo oficial completo, que permanece excluido de Git en
`data/vision/cocoamonilia/source/CocoaMoniliaDataSet.zip`. El comando de
verificación confirmó **6.187.303.002 bytes** y el MD5 oficial
`d3531c4a62f3aaff9c146c7a8ae39a6b`. Después se extrajeron las imágenes
originales y anotaciones COCO: hay **1.950 rutas de fotografías** (`h0`: 646,
`m1`: 436, `m2`: 401 y `m3`: 467) y cuatro archivos de anotaciones.

Se realizó una comprobación visual preliminar sobre seis imágenes usando los
recuadros y polígonos COCO. En esa muestra, las coordenadas se alinean al aplicar
la orientación EXIF antes de dibujar o recortar la imagen. El utilitario
`vision/scripts/inspect_annotations.py` permite repetir esa revisión; no sustituye
la auditoría completa ni prueba que todas las anotaciones sean correctas.

**Estado a esa fecha:** el clasificador aún no se había entrenado; la siguiente
ejecución técnica era la auditoría completa, seguida de la exclusión o aclaración
de `m4`, la congelación de grupos/splits propios y la confirmación del
preprocesamiento EXIF a mayor escala. Ese trabajo se ejecutó después: ver la
[actualización del 30 de diciembre](#actualización-del-30-de-diciembre-de-2026) y
[vision/README.md](../vision/README.md). Los listados publicados no se usaron como
test independiente por la fuga ya confirmada.

**2 de noviembre de 2026**. Etapa B. Gustavo, con asistencia de Codex.
Rama `codex/preparacion-clasificador`.
[Especificación](../specs/007-preparacion-clasificador/spec.md) y
[comandos reproducibles](../vision/README.md).

Se prepararon herramientas y un entorno CPU. **No se entrenó un clasificador
agrícola ni se activaron predicciones en la aplicación**. FastAPI conserva
`pendiente_modelo`; las colecciones y pantallas actuales no cambian.

## Evidencia de los datos

La API del [registro oficial](https://zenodo.org/records/17716661) declara CC BY 4.0.
El ZIP v2 tiene 6.187.303.002 bytes y MD5 `d3531c4a62f3aaff9c146c7a8ae39a6b`.
La actualización del 16 de noviembre registra que se descargó y verificó
localmente; el texto siguiente conserva el estado inicial de esta preparación.

Se obtuvo el directorio central del ZIP, las cuatro anotaciones COCO, los tres
listados de partición y seis fotografías originales. La muestra se validó por
CRC/tamaño y SHA-256; los listados por sus MD5 publicados. Se inspeccionaron
visualmente las primeras cuatro fotos, sin sustituir una revisión agronómica.

La publicación describe 1.953 imágenes. El inventario contiene **1.950 rutas de
fotografías originales**: h0 646, m1 436, m2 401 y m3 467. COCO contiene 1.953
referencias, con tres referencias repetidas a archivos de h0. Rutas distintas
tampoco equivalen necesariamente a fotos distintas o mazorcas independientes.

Los JSON contienen **2.162 objetos**: h0 754, m1 442, m2 416, m3 511 y **m4 39**.
Las cuatro clases documentadas suman 2.123 objetos. No se halló una definición de
`m4` en las descripciones consultadas; no se le asignó significado agrícola.
Hay **95 referencias de imagen con varias clases**. No se puede asignar a toda
la foto la etiqueta de la carpeta.

## Fuga confirmada en las particiones publicadas

Los listados tienen 1.560 rutas de entrenamiento, 195 de validación y 195 de prueba,
sin intersecciones de ruta completa. Sin embargo, hay **12 grupos candidatos** con
igual CRC/tamaño que cruzan particiones, algunos con nombres diferentes. CRC/tamaño
señala candidatos; no demuestra igualdad criptográfica.

Se descargó un par y se confirmó igualdad SHA-256:

```text
train: cocoapods_images/m1/IMG_20241010_102719070.jpg
test:  cocoapods_images/m2/IMG_20241010_102719070.jpg
SHA256: 2303c1c4b59ba4aaa782298e1dd1787b311642bbdec983fd676f0f35b39448fa
```

Es la misma foto con rutas diferentes en entrenamiento y prueba. **No adoptaremos
esos listados como evaluación independiente del proyecto**. Hay que construir
particiones después de agrupar duplicados y revisar capturas relacionadas. No se
demostró aún que los otros candidatos sean copias exactas, ni se evaluaron todos
los posibles usos científicos del dataset.

## Entorno y comprobaciones

Windows x64, Python 3.13.1, PyTorch `2.15.0+cpu`, Torchvision `0.29.2+cpu` y Pillow
`13.0.0` en `vision/.venv`, separado del backend. Pesos oficiales ImageNet de
EfficientNet-B0 y MobileNetV3 Small en la caché local excluida de Git. Small se
propone como candidato liviano; no es una elección definitiva.

Ambos ejecutaron transformaciones, inferencia y un paso de optimización de una
cabeza de cuatro salidas con una imagen sintética. Se descartaron los parámetros
modificados. No se guardaron pesos agrícolas. Las medianas de cinco inferencias
sintéticas, tras calentamiento y con cuatro hilos, fueron 35,44 ms y 16,59 ms.
Estos tiempos locales no incluyen API, disco/red o carga real; no miden calidad
diagnóstica ni duración de un entrenamiento completo.

Pasaron **11 pruebas**, revisión de estilo/formato y comprobación de dependencias.
Se añadió un trabajo ligero a CI, cuya ejecución remota se verificará al publicar.
No se ejecutaron pruebas completas de Angular/API: no se modificó su comportamiento.
El [resumen JSON](../vision/reports/preparacion-2026-11-02.json) conserva evidencia
y hashes sin imágenes. Los informes detallados están en `data/vision/`, fuera de Git.

## Pendientes antes de entrenar (estado del 2 de noviembre de 2026)

Lista histórica; para el estado vigente y el orden actual del trabajo ver
[vision/README.md](../vision/README.md).

Falta auditar todos los píxeles extraídos; resolver `m4` y referencias
repetidas; agrupar copias y capturas; comprobar COCO frente a EXIF a escala
completa; congelar
particiones independientes y generar recortes adecuados. No se hallaron claves
explícitas de identidad biológica en los registros de imagen COCO examinados.

Las seis fotos tienen EXIF 6 y son cuadradas: comparar ancho/alto no resuelve si
las anotaciones se hicieron antes o después de aplicar orientación. Hay que revisar
recuadros sobre los píxeles correctos antes de producir ejemplos de entrenamiento.

Después se compararán los candidatos, errores y abstención y se coordinará la
integración orientativa. No se confirma infección latente ni generalización a
Ecuador sin evaluación local. La [guía del módulo](../vision/README.md) indica el
orden del siguiente trabajo y cómo reanudar la descarga.
