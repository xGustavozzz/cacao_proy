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

Los números del ejemplo no son datos de una fotografía real. Validar una imagen no demuestra que contenga cacao ni diagnostica una enfermedad. El día 1 implementó únicamente validate_image; el día 2 incorpora analyze_image con el contrato anterior.

## Criterios de aceptación del día 2

1. `from app.vision import analyze_image, VisionInputError` expone la interfaz acordada. analyze_image aplica las mismas restricciones de archivo que validate_image y devuelve únicamente imagen y resultado, con los campos y valores del contrato anterior. Cada llamada obtiene un resultado independiente.
2. La preparación aplica las ocho orientaciones EXIF, incluidos los reflejos, antes de generar la metadata final. Un JPEG de 24 por 16 con orientación 6 se informa como ancho 16 y alto 24. validate_image conserva su comportamiento del día 1 y describe la cabecera original.
3. La imagen preparada es RGB, sin redimensionar ni aplicar normalizaciones numéricas. La escala de grises se convierte mediante Pillow. Las imágenes con alfa o transparencia por paleta/color se componen sobre blanco (255, 255, 255); los píxeles opacos conservan su color y los parcialmente transparentes se mezclan con ese fondo.
4. La función interna prepare_image devuelve la imagen RGB y su metadata. El llamador es responsable de cerrar esa imagen. analyze_image la cierra antes de devolver el resultado; no devuelve objetos Pillow ni bytes de píxeles. La preparación y el punto de integración de inferencia futura quedan en archivos separados.
5. Este avance prepara la imagen inicial de un archivo PNG animado, no una secuencia. No transforma perfiles de color ICC ni elige un tensor de entrada de un modelo inexistente.
6. Desde backend se ejecuta `python -m scripts.vision_inspect RUTA`. El comando lee como máximo 5 MiB más un byte, llama analyze_image e imprime JSON en stdout. Devuelve 0 al validar; devuelve 1 con JSON de error en stderr ante una imagen inválida, y 2 ante problemas de lectura o argumentos. La biblioteca no accede al disco.
7. Se comprueban orientaciones, contenido RGB, transparencia, contrato exacto, errores y demostración con imágenes sintéticas, sin red ni servicios externos.

## Criterios de integración del día 3

1. La API utiliza analyze_image para toda fotografía. Se elimina el fallback por cabeceras: archivos vacíos, incompletos o corruptos responden 422 antes de guardarse. Un error al importar el componente de visión responde 503 con un mensaje público estable, sin convertirlo en una supuesta validación exitosa.
2. Las pruebas HTTP usan JPEG/PNG sintéticos decodificables; se conserva la comprobación de rollback por fallo de MongoDB. Un registro válido mantiene estado pendiente_modelo y el contrato compartido.
3. CI instala requirements.lock.txt y requirements-vision.txt; ambos manifiestos participan en la caché. No se modifica el bloqueo general en esta tarea.
4. Las fechas consultadas desde MongoDB mantienen la zona UTC y se serializan con zona explícita. Las fotografías solo se sirven si existen en el almacenamiento y están vinculadas a una observación; imagen no registrada devuelve 404 y base no disponible devuelve 503.
5. Una prueba de integración habilitada por MONGODB_INTEGRATION_TEST=1 verifica inicialización idempotente y el flujo parcelas → registro con EXIF → detalle → historial filtrado → descarga de imagen con MongoDB real. Usa una base temporal exclusiva y almacenamiento temporal, y elimina solo esa base al terminar.
6. Se entrega la guía docs/vision-avance-inicial.md, se publica el PR contra main y se comprueba su CI. La revisión y fusión pertenecen a otro integrante; no se simulan aprobaciones.

## Límites de responsabilidad

El módulo recibe bytes y no accede a disco, HTTP, MongoDB ni conexiones externas. Vladimir recibe los archivos, adapta las excepciones a HTTP y gestiona persistencia. Este cierre incorpora los ajustes de integración del adaptador HTTP y de los contratos UTC/fotografías detectados al revisar su PR. José consume la API desde Angular. Quedan fuera de este avance entrenamiento, selección de modelo, detección real, microservicios y cambios funcionales en las pantallas.
