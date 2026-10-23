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

## Criterios de aceptación

1. `GET /api/parcelas` responde `200 OK` con las parcelas demostrativas sembradas.
2. `POST /api/observaciones` valida archivo (formato JPEG/PNG, máx 5 MiB), parcela existente, guarda en `backend/storage/images` con UUID y persiste en MongoDB retornando `201 Created` con estado `pendiente_modelo`.
3. Si ocurre un fallo en MongoDB al guardar una observación, la API realiza rollback eliminando el archivo del disco y responde `503 Service Unavailable`.
4. `GET /api/observaciones` lista las observaciones con paginación (`page`, `page_size`), orden cronológico descendente y filtros por `parcela_id` y fechas UTC inclusivas. Si el rango de fechas es invertido, responde `422`.
5. `GET /api/observaciones/{id}` retorna el detalle completo de la observación; si no existe retorna `404`, y si el identificador es inválido retorna `422`.
6. `GET /api/imagenes/{nombre}` sirve la imagen protegida contra *path traversal*.
7. Ante errores de conexión con MongoDB, ningún endpoint filtra credenciales ni rutas internas en las respuestas `503`.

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
- [x] Implementar listado filtrado y paginado `GET /api/observaciones`.
- [x] Implementar detalle `GET /api/observaciones/{id}`.
- [x] Agregar pruebas unitarias para listado y detalle de observaciones con validaciones.
