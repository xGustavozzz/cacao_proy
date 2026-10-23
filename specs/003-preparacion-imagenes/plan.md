# Plan técnico

## Estructura

- `backend/app/vision/errors.py`: excepción de entrada compartida.
- `backend/app/vision/preprocesamiento.py`: validación de contenido, límites y preparación EXIF/RGB.
- `backend/app/vision/predictor.py`: contrato público y punto de integración del futuro modelo.
- `backend/app/vision/__init__.py`: exportaciones públicas disponibles.
- `backend/tests/vision/`: pruebas con fixtures sintéticas generadas en memoria.
- `backend/requirements-vision.txt`: dependencia independiente para Gustavo.
- `backend/scripts/vision_inspect.py`: demostración por terminal.
- La guía completa de integración y CI corresponden al día 3.

## Validación del día 1

Comprobar tipo, archivo vacío y longitud antes de abrir el contenido con Pillow. Leer el formato real y las dimensiones de la cabecera. Rechazar formatos ajenos y exceso de píxeles antes de cargar la imagen. Verificar la integridad, reabrir el contenido y decodificar para detectar también fallos que no aparecen en la cabecera. Cerrar las imágenes y los buffers mediante contextos.

Los errores esperados del decodificador se traducen a VisionInputError; no se ocultan errores de programación con un catch general. No se habilita LOAD_TRUNCATED_IMAGES ni se modifica MAX_IMAGE_PIXELS de Pillow. validate_image describe dimensiones sin transformar; analyze_image informa las dimensiones orientadas.

## Dependencias y comprobaciones

Usar Pillow fijado y compatible con Python 3.13. Instalarlo en el entorno virtual existente desde requirements-vision.txt. Escribir primero las pruebas, observar el fallo inicial y luego implementar. Ejecutar pytest del módulo, las pruebas anteriores y Ruff. Documentar por separado cualquier prueba de MongoDB omitida.

Las pruebas de límites usarán imágenes pequeñas o cabeceras controladas para evitar asignaciones excesivas. El límite de bytes se comprueba también con una imagen válida rellenada hasta 5 MiB; el de píxeles incluye el borde exacto y rechazo antes del decodificador.

## Implementación del día 2

Extraer la apertura verificada a un context manager privado que mantiene vivos el buffer y la imagen solo durante su uso. validate_image devuelve la metadata original; prepare_image reutiliza esa apertura, aplica ImageOps.exif_transpose y convierte a RGB. Si hay alfa o transparencia declarada, componer sobre un fondo blanco. Devolver un objeto RGB independiente de los buffers cerrados y documentar su propiedad.

predictor.py orquesta prepare_image, mantiene el punto de integración del futuro modelo y devuelve únicamente el contrato pendiente_modelo. No se añade un predictor falso ni una categoría por colores. La imagen preparada se cierra mediante un contexto incluso si falla el procesamiento posterior.

El comando scripts/vision_inspect.py se ejecutará como módulo desde backend para usar la ruta de importación normal de Python. Leerá el archivo de manera acotada y dejará el acceso a disco fuera de app.vision. Sus errores de entrada y lectura tendrán códigos de salida y canales definidos.

Las pruebas de EXIF compararán dimensiones y posiciones de píxeles usando PNG sin pérdidas y matrices pequeñas con colores distintos. Se añadirá un JPEG con orientación de cámara para comprobar la metadata. Las transparencias RGBA, LA, paleta y color se comprobarán con valores conocidos, incluyendo alfa parcial.

## Integración posterior

Al terminar el módulo se añadirá la instalación del manifiesto de visión en CI y se abrirá un PR para revisión. Vladimir incorporará la dependencia al bloqueo general al integrar la tarea. No se presentará el día 1 como una integración HTTP o una clasificación ya terminadas.
