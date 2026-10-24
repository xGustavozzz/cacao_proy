# Visión: preparación e integración del avance inicial

## Qué entrega Gustavo

Un módulo Python en backend/app/vision que valida archivos reales JPEG/PNG, aplica su orientación EXIF y prepara RGB. El backend lo utiliza antes de guardar una observación. No hay dataset de entrenamiento ni modelo agrícola integrado: todo resultado válido indica pendiente_modelo, sin categoría, puntuación o versión de modelo inventadas.

El módulo no depende de FastAPI o MongoDB en ejecución, no accede al disco ni a la red y no necesita GPU. La lectura del archivo y la persistencia pertenecen a la API o al comando demostrativo.

## Instalación

Desde la raíz en PowerShell, con el entorno virtual ya creado:

```powershell
.\backend\.venv\Scripts\python.exe -m pip install -r backend/requirements.lock.txt -r backend/requirements-vision.txt
```

requirements-vision.txt fija Pillow 13.0.0, comprobado con Python 3.13. El bloqueo general se conserva; cuando Vladimir lo incorpore se coordinará su actualización. CI instala ambos archivos y usa los dos para su caché.

## Contrato que utiliza Vladimir

Desde backend:

```python
from app.vision import VisionInputError, analyze_image

try:
    analisis = analyze_image(contenido_del_archivo)  # bytes
except VisionInputError as error:
    # La API transforma este error de entrada en HTTP 422.
    mensaje = str(error)
```

La salida contiene exactamente imagen y resultado. Ejemplo de forma, con dimensiones ilustrativas que en ejecución proceden del archivo:

```json
{
  "imagen": {"formato": "jpeg", "ancho": 160, "alto": 240},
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

app.services.image_service.analizar_imagen adapta VisionInputError a VisionValidationError. Si no puede importar el módulo o una dependencia, lanza VisionUnavailableError; el router devuelve 503 con un mensaje estable. Se eliminó el fallback que aceptaba solo cabeceras. Instalar el módulo habilita preparación real, no una clasificación de moniliasis.

## Validación y preparación

- Hasta 5 MiB (5 * 1024 * 1024 bytes) y 20_000_000 píxeles, incluyendo el borde exacto. Los bytes se limitan antes de abrir y los píxeles antes de decodificar. La API responde 413 al exceder bytes.
- El formato se identifica por contenido. No bastan el nombre, la extensión o el MIME del cliente. Se comprueban integridad, final completo de PNG y decodificación; entradas vacías, truncadas, corruptas o ajenas a JPEG/PNG producen VisionInputError.
- Se aplican las ocho orientaciones EXIF. La metadata de analyze_image refleja las dimensiones después de orientar; validate_image conserva las dimensiones originales de la cabecera por compatibilidad con el primer día.
- Se convierte a RGB sin redimensionar ni imponer normalizaciones de un modelo aún no seleccionado. Transparencias RGBA, LA, de paleta o color se componen sobre blanco. Se prepara la imagen inicial de un PNG animado; no se procesa una secuencia ni se transforman perfiles ICC.
- prepare_image, en preprocesamiento.py, devuelve una imagen RGB independiente y metadata; su llamador debe cerrarla. analyze_image ya la cierra internamente.
- Se mantienen las protecciones de Pillow; no se habilita la carga de archivos truncados ni se desactiva su protección de píxeles.

## Demostración sin servidor

Desde backend, sustituir la ruta por un JPEG o PNG propio:

```powershell
.\.venv\Scripts\python.exe -m scripts.vision_inspect "C:\ruta\foto.jpg"
```

Salida 0: JSON del contrato en stdout. Salida 1: JSON de error en stderr por imagen inválida. Salida 2: problema de lectura o argumentos. El comando lee como máximo el límite más un byte; la biblioteca recibe solo bytes.

## Comprobar la API completa

1. Iniciar MongoDB según README y ejecutar python -m scripts.init_db desde backend. Crea índices y tres parcelas simuladas de forma idempotente.
2. Iniciar FastAPI y Angular según README. Registrar una fotografía en /observaciones/nueva; comprobar detalle, historial y descarga de la imagen.
3. El POST guarda el archivo original con UUID y metadata orientada. Las fotos conservan su EXIF; un navegador que lo respeta muestra la misma orientación descrita por la metadata.
4. Las consultas de MongoDB conservan UTC y la API devuelve una zona explícita. GET /api/imagenes/{nombre} exige que el archivo exista y pertenezca a una observación; archivo no registrado devuelve 404 y base no disponible devuelve 503.

## Pruebas

Desde backend:

```powershell
.\.venv\Scripts\python.exe -m ruff check .
.\.venv\Scripts\python.exe -m ruff format --check .
.\.venv\Scripts\python.exe -m pytest -q
```

Las pruebas sintéticas comprueban validación, EXIF, colores, transparencia, límites y contrato. Las HTTP conservan el registro correcto y rollback, y comprueban que una imagen inválida o un componente ausente no causan inserción ni archivo nuevo. No son una medición de precisión agrícola.

Con MongoDB activo:

```powershell
$env:MONGODB_INTEGRATION_TEST = '1'
.\.venv\Scripts\python.exe -m pytest -q
Remove-Item Env:MONGODB_INTEGRATION_TEST
```

Además de la disponibilidad, test_vision_database_integration.py comprueba registro con EXIF, documento BSON, detalle e historial con UTC, descarga de imagen y rechazo de archivo incompleto/no registrado. Genera una base cacao_test_vision_<uuid> exclusiva y almacenamiento temporal; elimina únicamente esa base al terminar. Nunca borra cacao ni usa sus datos como fixtures. CI ejecuta estas comprobaciones contra su servicio MongoDB.

Los resultados de cada sesión y el estado del PR se registran en specs/003-preparacion-imagenes/tasks.md. Las pruebas de integración se omiten cuando no se habilitan explícitamente; no se presentan como aprobadas si no se ejecutaron.

## Dataset y modelo posteriores

La revisión de candidatos y fuentes está en [revision-modelo-dataset.md](revision-modelo-dataset.md). Antes de entrenar se necesitan procedencia, permiso/licencia, etiquetas revisadas, conteos reales y auditoría de duplicados. Separar por mazorca/árbol/sesión cuando haya identificadores, antes de generar recortes o aumentos, evitando que una misma muestra o sus derivados se filtren entre entrenamiento, validación y prueba. Si no se dispone de grupos fiables, documentar esa limitación.

El primer modelo requerirá su propio entrenamiento, checkpoint, preprocesamiento y mapeo de clases versionados, evaluación con test reservado y prueba de fotos del entorno de uso. Ninguna prueba de este módulo sustituye esa evidencia. Cambiar a completado exige coordinar y comprobar la nueva salida con Vladimir y José.

Asistencia de esta implementación: Codex. No se atribuye uso de GitHub Copilot o GitHub Spec Kit.
