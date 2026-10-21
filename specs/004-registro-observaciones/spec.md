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

## Criterios de aceptación (Avance inicial: Base de datos y parcelas)

1. `python -m scripts.init_db` conecta a la base configurada (`cacao`), crea las colecciones e índices necesarios y realiza un *upsert* de las 3 parcelas simuladas sin duplicar registros al ejecutarse múltiples veces.
2. `GET /api/parcelas` responde `200 OK` con la lista de parcelas en formato `{"items": [{"id": "...", "codigo": "PAR-001", "nombre": "Parcela demostrativa 1", "ubicacion": "Escenario simulado", "simulada": true}]}`.
3. Si MongoDB no está disponible al consultar parcelas, la API responde `503 Service Unavailable` sin filtrar credenciales en el mensaje de error.
4. Las pruebas unitarias con dobles verifican la respuesta y el manejo de errores sin depender de un servicio externo activo.

## Fuera de este avance

Autenticación y roles de usuario, edición y eliminación de observaciones, reportes avanzados, inferencia de visión terminada (se mantiene en estado `pendiente_modelo`) y despliegue a producción.

## Tareas

- [x] Configurar exclusión de `backend/storage/` en `.gitignore`.
- [x] Crear script idempotente `backend/scripts/init_db.py` para colecciones e índices de parcelas y observaciones.
- [x] Implementar esquemas Pydantic y repositorio para consulta de parcelas.
- [x] Crear y registrar router `GET /api/parcelas`.
- [x] Agregar pruebas unitarias para inicialización de BD y listado de parcelas.
- [ ] Implementar servicio de almacenamiento de imágenes y registro multipart `POST /api/observaciones`.
- [ ] Implementar listado filtrado y paginado `GET /api/observaciones`.
- [ ] Implementar detalle `GET /api/observaciones/{id}` y servidor seguro de imágenes `GET /api/imagenes/{nombre}`.
