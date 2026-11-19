# Preparación reproducible del clasificador

Fecha: 2 de noviembre de 2026. Responsable: Gustavo, con asistencia de Codex.
Etapa B de la [hoja de ruta](../../docs/hoja-ruta.md).

## Actualización de ejecución — 16 de noviembre de 2026

El ZIP oficial v2 se descargó, verificó por tamaño y MD5, y se extrajeron
originales/COCO localmente fuera de Git. Se comprobó visualmente una muestra de
seis imágenes: sus anotaciones coinciden con los píxeles tras aplicar EXIF. La
auditoría completa aún no se ha ejecutado; `m4`, los grupos propios, los recortes
y las particiones permanecen sin resolver. Por ello `training_ready` continúa
en `false` y no se inició ningún entrenamiento ni cambió el contrato de la app.

## Objetivo

Preparar los datos y un entorno independiente para comenzar un experimento de
clasificación de una mazorca por imagen. Esta tarea no activa detecciones en la app.

## Criterios de aceptación

1. Registrar la versión, procedencia, licencia y checksums de CocoaMoniliaDataSet v2
   a partir del registro oficial de Zenodo; no ejecutar código de sus notebooks.
2. Permitir descargar el ZIP con reanudación y comprobar tamaño y MD5 antes de
   declararlo completo. Una muestra o descarga parcial se identifica como tal.
3. Obtener las anotaciones y una muestra mediante rangos HTTP si la transferencia
   completa es lenta. Comprobar respuesta parcial, tamaño, CRC y rutas de cada miembro.
4. Auditar categorías por objeto, imágenes faltantes/corruptas, dimensiones,
   orientaciones y duplicados exactos/candidatos visuales. El informe no supone
   independencia de plantas o mazorcas por tener nombres de archivo distintos.
5. Crear un entorno Python separado del backend y verificar con datos sintéticos
   EfficientNet-B0 y MobileNetV3 Small en CPU. Las salidas aleatorias/ImageNet no son
   diagnósticos ni métricas agrícolas; no se guardan como checkpoints del proyecto.
6. Versionar scripts, configuración y guía; excluir imágenes, ZIP, pesos, entornos
   y resultados locales. Mantener el contrato actual `pendiente_modelo`.
7. Documentar los bloqueos reales antes de entrenar: datos completos, revisión
   visual, grupos, particiones independientes y anotaciones por objeto verificadas.

## Límites

No crear particiones automáticas con una muestra, inventar métricas, entrenar un
modelo definitivo, modificar API/Angular/MongoDB ni iniciar servicios. La variante
Small se usa como candidato liviano para CPU; la elección final depende de la
evaluación compartida con EfficientNet-B0.
