# Preparación de imágenes para el módulo de visión

## Objetivo

Como responsable de visión, Gustavo necesita validar y preparar fotografías para que Vladimir pueda integrar un modelo futuro desde el backend. Todavía no hay dataset ni modelo entrenado. Este avance no detecta moniliasis.

## Etapas

- Día 1: validación de bytes y contenido JPEG/PNG, límites y pruebas reproducibles.
- Día 2: orientación EXIF, preparación RGB, interfaz analyze_image y demostración.
- Día 3: documentación de integración, comprobaciones completas, CI y PR.

## Criterios de aceptación del día 1

1. `from app.vision import validate_image, VisionInputError` funciona sin iniciar FastAPI, MongoDB ni servicios externos.
2. `validate_image(image_bytes: bytes)` acepta JPEG y PNG identificados por su contenido, comprueba su integridad y fuerza la decodificación de píxeles. Devuelve un diccionario con `formato` (`jpeg` o `png`), `ancho` y `alto` reales del archivo, antes de aplicar EXIF.
3. Archivos vacíos, datos que no son imágenes, formatos distintos de JPEG/PNG y archivos corruptos o truncados producen `VisionInputError`, derivada de `ValueError`, con un mensaje en español.
4. Se permiten como máximo 5 MiB (5 * 1024 * 1024 bytes) y 20_000_000 píxeles, incluidos los valores exactos del límite. Los bytes se comprueban antes de abrir el archivo y los píxeles antes de decodificarlo. Se conservan las protecciones globales de Pillow.
5. Las pruebas generan imágenes sintéticas en memoria; no necesitan fotos agrícolas, red, GPU ni pesos descargados. Se comprueban casos válidos, errores y límites.
6. Pillow se declara en `backend/requirements-vision.txt` para Python 3.13. No se cambian los manifiestos generales ni su bloqueo.

## Contrato final previsto para el día 2

Se expondrán `analyze_image(image_bytes: bytes) -> dict` y `VisionInputError` desde `app.vision`. La metadata final tendrá dimensiones después de corregir la orientación EXIF. La preparación RGB definirá qué hacer con transparencias y escala de grises, sin imponer dimensiones o normalizaciones de un modelo aún no elegido.

```json
{
  "imagen": {"formato": "jpeg", "ancho": 1280, "alto": 720},
  "resultado": {
    "estado": "pendiente_modelo",
    "categoria": null,
    "puntuacion": null,
    "modelo_version": null,
    "mensaje": "Imagen validada. Modelo de detección pendiente de integrar.",
    "orientativo": true
  }
}
```

Los números del ejemplo no son datos de una fotografía real. Validar una imagen no demuestra que contenga cacao ni diagnostica una enfermedad. El día 1 no implementa todavía analyze_image ni devuelve resultados agrícolas.

## Límites de responsabilidad

El módulo recibe bytes y no accede a disco, HTTP, MongoDB ni conexiones externas. Vladimir recibe los archivos, adapta las excepciones a HTTP y gestiona persistencia. José consume la API desde Angular. Quedan fuera de este avance entrenamiento, selección de modelo, detección real, microservicios y cambios en las pantallas.
