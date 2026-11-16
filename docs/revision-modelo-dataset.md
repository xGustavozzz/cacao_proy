# Revisión del modelo y del dataset de visión

## Actualización del 16 de noviembre de 2026

La copia local completa de CocoaMoniliaDataSet v2 ya se descargó, superó la
verificación de tamaño y MD5 oficial y se extrajo fuera de Git. El inventario
extraído contiene 1.950 rutas de imágenes y las cuatro anotaciones COCO. Una
revisión visual preliminar de seis imágenes comprobó que los recuadros y polígonos
de muestra se alinean al orientar por EXIF antes de trabajar los píxeles.

Esto **no** habilita aún entrenamiento ni evaluación. Falta ejecutar la auditoría
total, revisar sus duplicados y errores, definir qué hacer con los 39 objetos
`m4`, formar grupos y congelar splits propios. La fuga exacta entre los listados
publicados mantiene inválido su uso como test del proyecto. No hay checkpoint,
métricas agrícolas ni integración de un predictor en FastAPI.

## Actualización del 2 de noviembre de 2026

La [preparación reproducible](preparacion-clasificador.md) revisó las anotaciones
y una muestra. Encontró 39 objetos `m4` sin interpretación aprobada, fotos con clases
mezcladas y una copia exacta entre train/test de los listados publicados. Debemos
construir particiones por grupos antes de entrenar. El entorno CPU y los pesos
ImageNet de EfficientNet-B0/MobileNetV3 Small funcionan; no hay pesos entrenados
para cacao. En esa fecha el ZIP completo continuaba pendiente. Esta evidencia actualiza las
incertidumbres históricas conservadas debajo.

## Actualización del 31 de octubre de 2026

La dirección vigente propone auditar primero CocoaMoniliaDataSet y comparar **EfficientNet-B0 y MobileNetV3** bajo particiones y evaluación compartidas. La variante de MobileNetV3, el entorno y el modelo definitivo se decidirán con evidencia; la recomendación histórica de MobileNetV3 Small que aparece debajo no es una elección final. DINOv2 queda como experimento adicional sujeto a recursos.

No se habían descargado datos ni pesos, entrenado o medido latencias durante esa actualización documental. Mantener la tarea de una mazorca bien encuadrada; verificar anotaciones por objeto, grupos y duplicados antes de crear recortes. “Sin síntomas visibles” no certifica ausencia de infección y “otro daño” no equivale a abstención o resultado inconcluso.

La propuesta técnica se integra en un producto con revisión humana y seguimiento, según [visión y alcance](vision-y-alcance.md), [hoja de ruta](hoja-ruta.md) y [modelo de dominio](modelo-dominio-propuesto.md). Los contratos actuales no se modifican por este documento.

**A partir de aquí se conserva la revisión histórica del 22 de octubre de 2026**, con sus fuentes y conclusiones de ese momento.

Revisión: 22 de octubre de 2026. Responsable: Gustavo, con asistencia de Codex. Esta es una evaluación y una recomendación para una etapa posterior; no se han descargado imágenes ni pesos, instalado bibliotecas de entrenamiento o entrenado modelos durante esta revisión.

## Conclusión

La preparación de imágenes de los días 1 y 2 funciona, pero todavía no existe un clasificador agrícola. Para añadirlo faltan datos auditados, un entrenamiento reproducible, una evaluación independiente, pesos versionados e integración del resultado con la API y Angular.

Recomiendo comenzar con clasificación de **una mazorca bien enfocada por fotografía**, usando transferencia de aprendizaje con MobileNetV3 Small y CocoaMoniliaDataSet como candidato principal. Esta decisión requiere verificar las imágenes antes de adoptarlas. No garantiza precisión ni detección temprana. Si se necesitan varias mazorcas por fotografía y recuadros por objeto, habrá que especificar una tarea de detección y ampliar el contrato del equipo.

## Qué exige la entrega y qué falta para el producto

La guía del docente, Proyecto Parcial I - PA.pdf, páginas 2 y 3, exige una práctica de Angular con base de datos, ramas, PR, al menos un pipeline y documentación de especificaciones y flujo. No incluye un entrenamiento de visión como requisito explícito. El informe del equipo describe la visión como parte del producto del semestre y deja su precisión fuera del alcance del informe.

Esta revisión interpreta esos documentos como contexto; no los convierte en una instrucción para ampliar el alcance. Una indicación adicional del docente podría exigir más. El plazo anterior de 2 a 3 días cubría la preparación e interfaz de visión, no un modelo entrenado y validado.

Fuentes locales revisadas: C:/Users/Usuario/Downloads/Proyecto Parcial I - PA.pdf y C:/Users/Usuario/Downloads/Informe_Programacion_Movil_Parcial_I.docx.

## Estado comprobado del código

- app.vision valida JPEG/PNG, aplica EXIF, prepara RGB y devuelve metadata real.
- predictor.py siempre devuelve pendiente_modelo; no carga ni ejecuta pesos.
- requirements-vision.txt contiene Pillow. No declara un motor de entrenamiento o inferencia.
- Las imágenes sintéticas de las pruebas comprueban software; no son muestras para aprender síntomas ni una evaluación del modelo.
- El tipo ResultadoVision del frontend admite únicamente pendiente_modelo y valores nulos. Activar resultados reales exigirá coordinar el tipo, sus pantallas y el contrato de la API con José y Vladimir.

No se encontró un checkpoint de visión versionado en esta rama. No se afirma que no existan modelos públicos: en las fuentes revisadas no se verificó uno entrenado, con pesos, licencia, mapeo de clases y evaluación adecuados para integrarlo directamente.

## Dataset candidato principal: CocoaMoniliaDataSet

El [registro de Zenodo 17716661](https://zenodo.org/records/17716661) identifica las imágenes y sus anotaciones; el ZIP publicado pesa aproximadamente 6.2 GB. Su API declara licencia CC BY 4.0. El [artículo de los autores](https://pmc.ncbi.nlm.nih.gov/articles/PMC12834835/) informa 1,953 imágenes y 2,123 instancias de mazorcas, recolectadas en dos fincas colombianas. Las instancias no equivalen a fotografías independientes adicionales.

El [repositorio de los autores](https://github.com/joanfco30/CocoaMoniliaDataSet) define h0 (sin síntomas visibles de moniliasis), m1 (protuberancias), m2 (manchas marrones/aceitosas) y m3 (esporulación), con anotaciones COCO, YOLO y máscaras. Es pertinente para nuestra enfermedad y permite trabajar por mazorca. Los archivos train.txt, val.txt y test.txt están publicados en Zenodo, pero aún no se ha auditado su independencia entre muestras.

Antes de utilizarlo:

1. Registrar DOI, fecha, autores, licencia y checksum del archivo; conservar atribución y documentar recortes u otras modificaciones.
2. Inspeccionar ejemplos de cada clase y comprobar que los archivos abren y las anotaciones coinciden con cada mazorca. Auditar tamaños, EXIF, límites de la aplicación y distribución por clase, sin asumir que el conjunto está balanceado.
3. Detectar duplicados y fotos cercanas de la misma mazorca. Mantener cada grupo en una sola partición. Hacer la separación antes de generar recortes y aumentos; todos los derivados de una fotografía deben conservar su partición.
4. Revisar si existen identificadores de mazorca, árbol o sesión. Si faltan, documentar que agrupar solo por archivo no demuestra independencia biológica. Auditar también los splits publicados.
5. Para clasificación, extraer una mazorca por recorte desde su anotación. No asignar a toda la foto la clase de una carpeta si aparecen objetos distintos. Comprobar el sistema de coordenadas al aplicar EXIF.
6. Reservar un conjunto de prueba y evaluar después fotos propias etiquetadas, si se consiguen. Datos de Colombia no demuestran por sí solos generalización a Ecuador, otras cámaras o fincas.

## Alternativa examinada

[Cocoa Diseases (YOLOv4), de serranosebas](https://www.kaggle.com/datasets/serranosebas/enfermedades-cacao-yolov4), incluye monilia y Phytophthora en su descripción. La [API pública de Kaggle](https://www.kaggle.com/api/v1/datasets/list?search=enfermedades-cacao-yolov4), consultada en esta sesión, informa aproximadamente 1.67 GB y la licencia «Database: Open Database, Contents: © Original Authors».

No lo priorizo hasta aclarar los permisos de las fotografías. El rótulo de la base no basta para dar por resueltos los derechos del contenido. Otras enfermedades podrían servir como casos difíciles, pero no deben mapearse a sin_sintomas_visibles solo porque no sean moniliasis. No se descargó ni auditó esta alternativa.

## Modelo recomendado y alcance de la salida

[Torchvision ofrece MobileNetV3 Small](https://docs.pytorch.org/vision/stable/models/generated/torchvision.models.mobilenet_v3_small.html), con unos 2.54 millones de parámetros. Sus pesos preentrenados son de ImageNet: constituyen una base para aprender características, no un detector de moniliasis ya preparado. La [guía oficial de transferencia de aprendizaje](https://docs.pytorch.org/tutorials/beginner/transfer_learning_tutorial.html) explica cómo adaptar una red preentrenada a un problema nuevo.

Propuesta inicial: entrenar las cuatro clases del dataset, conservar su identidad para evaluación y mapear después h0 a sin_sintomas_visibles y m1/m2/m3 a posible_moniliasis. Un caso no_concluyente sería una decisión de abstención con criterios definidos y validados; no es una quinta clase que el dataset ya proporcione. Una puntuación alta tampoco identifica por sí sola fotos ajenas al dominio ni equivale a precisión o probabilidad calibrada.

No fijar un umbral arbitrario como garantía de calidad. Hay que evaluar desenfoque, fotografías que no sean cacao y otras enfermedades; el clasificador de cuatro clases por sí solo no resuelve esos casos. Tampoco permite descartar infecciones que aún no produzcan síntomas visibles.

El entrenamiento necesitará un entorno separado para sus dependencias y versiones compatibles; no se ha probado aún una combinación de PyTorch/Torchvision con Python 3.13 en este equipo. El preprocesamiento específico elegido (tamaño, normalización y clases) deberá guardarse con el checkpoint y reproducirse durante inferencia.

## Recursos y evaluación que faltan

La consulta local del hardware mostró Intel Iris Xe y unos 16 GB de RAM; no se detectó una GPU NVIDIA en ese inventario. No se han medido tiempos de entrenamiento ni inferencia. Se puede estudiar un baseline pequeño en CPU o usar [Colab](https://research.google.com/colaboratory/faq.html) para entrenamiento interactivo, sujeto a disponibilidad: sus recursos no están garantizados.

Una entrega de modelo verificable debe incluir:

- Manifiesto de datos con origen, etiqueta, grupo y partición, más conteos reales por clase.
- Script o notebook reproducible, configuración, semilla, versiones y registro de entrenamiento. Aplicar aumentos solo al entrenamiento.
- Evaluación en test reservado: matriz de confusión, precisión, recall y F1 por clase, soporte de cada clase y resumen por síntomas de moniliasis. El test no se utiliza para escoger umbrales o hiperparámetros.
- Prueba de casos fuera del dominio y latencia/memoria en el equipo que ejecutará el backend. Si no se dispone de esos datos, declarar ese límite.
- Checkpoint con hash, procedencia, versión, clases, transformaciones y una ficha que explique su alcance y limitaciones. Pesos e imágenes fuera del Git ordinario; versionar código, manifiestos y documentación.
- Adaptador de inferencia comprobado y coordinación de API/frontend para el estado completado. Los fallos al cargar un modelo requerido deben tratarse como fallos del servicio, no como una detección ni como una puntuación inventada.

## Próximo paso concreto

Cerrar primero el avance de preparación según el día 3. Para una siguiente tarea de modelo, comenzar por la auditoría y un manifiesto de CocoaMoniliaDataSet; después preparar un baseline reproducible de clasificación. La revisión actual justifica esa dirección, pero no sustituye la auditoría de las imágenes ni autoriza a declarar detecciones reales.
