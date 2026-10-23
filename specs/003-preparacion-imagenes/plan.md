# Plan técnico

## Estructura

- `backend/app/vision/errors.py`: excepción de entrada compartida.
- `backend/app/vision/preprocesamiento.py`: validación de contenido y límites; preparación EXIF/RGB en el día 2.
- `backend/app/vision/__init__.py`: exportaciones públicas disponibles.
- `backend/tests/vision/`: pruebas con fixtures sintéticas generadas en memoria.
- `backend/requirements-vision.txt`: dependencia independiente para Gustavo.
- `predictor.py`, comando demostrativo y documentación de integración: se incorporarán al implementar los días siguientes, sin archivos vacíos de relleno.

## Validación del día 1

Comprobar tipo, archivo vacío y longitud antes de abrir el contenido con Pillow. Leer el formato real y las dimensiones de la cabecera. Rechazar formatos ajenos y exceso de píxeles antes de cargar la imagen. Verificar la integridad, reabrir el contenido y decodificar para detectar también fallos que no aparecen en la cabecera. Cerrar las imágenes y los buffers mediante contextos.

Los errores esperados del decodificador se traducen a VisionInputError; no se ocultan errores de programación con un catch general. No se habilita LOAD_TRUNCATED_IMAGES ni se modifica MAX_IMAGE_PIXELS de Pillow. La validación actual describe dimensiones sin transformar; analyze_image devolverá las dimensiones orientadas en el día 2.

## Dependencias y comprobaciones

Usar Pillow fijado y compatible con Python 3.13. Instalarlo en el entorno virtual existente desde requirements-vision.txt. Escribir primero las pruebas, observar el fallo inicial y luego implementar. Ejecutar pytest del módulo, las pruebas anteriores y Ruff. Documentar por separado cualquier prueba de MongoDB omitida.

Las pruebas de límites usarán imágenes pequeñas o cabeceras controladas para evitar asignaciones excesivas. El límite de bytes se comprueba también con una imagen válida rellenada hasta 5 MiB; el de píxeles incluye el borde exacto y rechazo antes del decodificador.

## Integración posterior

Al terminar el módulo se añadirá la instalación del manifiesto de visión en CI y se abrirá un PR para revisión. Vladimir incorporará la dependencia al bloqueo general al integrar la tarea. No se presentará el día 1 como una integración HTTP o una clasificación ya terminadas.
