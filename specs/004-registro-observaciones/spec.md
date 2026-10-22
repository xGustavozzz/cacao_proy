# Registro y persistencia de observaciones y parcelas

## Objetivo

Como técnico o integrante del equipo, quiero consultar parcelas demostrativas y registrar observaciones fotográficas con sus metadatos en una base de datos local MongoDB, para iniciar la trazabilidad de monitoreo de moniliasis con persistencia real.

## Alcance de este avance

- Script de inicialización idempotente (`backend/scripts/init_db.py`) para MongoDB:
  - Colección `parcelas` con índice único en `codigo` y 3 parcelas simuladas de demostración (`PAR-001`, `PAR-002`, `PAR-003`).
  - Colección `observaciones` con índices para orden cronológico y filtros por parcela/fecha.
- Endpoint `GET /api/parcelas` para consultar las parcelas disponibles (simuladas).
- Preparación del directorio `backend/storage/images` ignorado por Git.
- Endpoint `POST /api/observaciones` con carga multipart (imagen, parcela_id, notas), validación de tamaño (máx 5 MiB + 1 byte), almacenamiento seguro en disco y persistencia de metadatos en MongoDB (resultado inicial `pendiente_modelo`).
- Endpoint `GET /api/observaciones` con paginación, orden descendente por fecha y filtros por parcela y rango de fechas UTC.
- Endpoint `GET /api/observaciones/{id}` para obtener el detalle de una observación.
- Endpoint `GET /api/imagenes/{nombre}` para servir fotografías de observaciones de forma segura.

## Criterios de aceptación (Avance: Registro fotográfico y almacenamiento)

1. `POST /api/observaciones` recibe `multipart/form-data` con archivo de imagen, `parcela_id` y `notas`.
2. Valida que el archivo no supere los 5 MiB; si lo supera, responde `413 Request Entity Too Large`.
3. Valida que la imagen sea un archivo JPEG o PNG válido (contenido binario); si no, responde `422 Unprocessable Entity`.
4. Si la parcela especificada no existe, responde `404 Not Found`. Si el identificador es inválido, responde `422`.
5. Si ocurre un fallo en MongoDB durante la inserción, el archivo guardado en disco se elimina (rollback) y la API responde `503 Service Unavailable`.
6. Al guardarse exitosamente, responde `201 Created` con el contrato de `Observacion` (con fecha UTC y resultado en estado `pendiente_modelo`).
7. `GET /api/imagenes/{nombre}` sirve la fotografía almacenada y previene vulnerabilidades de path traversal (retornando `404 Not Found`).

## Fuera de este avance

Autenticación y roles de usuario, edición y eliminación de observaciones, reportes avanzados, inferencia de visión terminada (se mantiene en estado `pendiente_modelo`) y despliegue a producción.

## Tareas

- [x] Configurar exclusión de `backend/storage/` en `.gitignore`.
- [x] Crear script idempotente `backend/scripts/init_db.py` para colecciones e índices de parcelas y observaciones.
- [x] Implementar esquemas Pydantic y repositorio para consulta de parcelas.
- [x] Crear y registrar router `GET /api/parcelas`.
- [x] Agregar pruebas unitarias para inicialización de BD y listado de parcelas.
- [x] Implementar servicio de almacenamiento de imágenes y registro multipart `POST /api/observaciones`.
- [x] Implementar servidor seguro de imágenes `GET /api/imagenes/{nombre}`.
- [ ] Implementar listado filtrado y paginado `GET /api/observaciones`.
- [ ] Implementar detalle `GET /api/observaciones/{id}`.
