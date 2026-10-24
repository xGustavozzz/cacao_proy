# Registro de avances

## 20 de octubre de 2026

Se inicializó Git en `main` con el commit `df585cf`, que define el alcance y el flujo de contribución. El código de las aplicaciones se preparó después en `chore/estructura-inicial` para poder revisarlo mediante un PR cuando se conecte GitHub.

El avance incluye Angular 21, FastAPI, configuración local de MongoDB, especificación inicial y un workflow de GitHub Actions. La pantalla consulta la API y permite reintentar si falla la conexión. No hay funcionalidades de observaciones implementadas todavía.

## Comprobaciones locales

- `npm test -- --watch=false` en `frontend/`: tres pruebas aprobadas.
- `npm run build` en `frontend/`: construcción de producción correcta.
- `python -m ruff check .` y `python -m ruff format --check .` en `backend/`: correctos.
- `python -m pytest -vv` en `backend/`: tres pruebas aprobadas y una prueba de integración omitida.
- `docker compose config --quiet`: configuración válida.
- `GET http://127.0.0.1:8000/api/health`: API disponible.
- `GET http://127.0.0.1:4200/api/health`: proxy de Angular hacia FastAPI correcto.
- `GET http://127.0.0.1:4200`: respuesta HTTP 200.

Las pruebas y la comprobación HTTP se ejecutaron fuera del sandbox tras restricciones de archivos temporales y sockets locales. Estos bloqueos no correspondían a fallos de la aplicación.

## Publicación y validación remota

Se conectó el remoto [xGustavozzz/cacao_proy](https://github.com/xGustavozzz/cacao_proy) y se publicaron `main` y `chore/estructura-inicial`. El código de las aplicaciones se revisa en el [PR 1](https://github.com/xGustavozzz/cacao_proy/pull/1).

En la [primera ejecución remota](https://github.com/xGustavozzz/cacao_proy/actions/runs/39439588026), el frontend aprobó las pruebas y la construcción. El backend no llegó a ejecutar pruebas porque MongoDB detectó un kernel incompatible en `ubuntu-latest`. Se ajustó el trabajo del backend a `ubuntu-22.04`; el motivo y las referencias están en [arquitectura](arquitectura.md). Las nuevas ejecuciones y sus resultados se consultan en el PR y en Actions.

Docker Desktop estaba detenido en el equipo local. El workflow de CI incluye un servicio temporal de MongoDB y habilita la prueba real de integración.

## Pendientes de colaboración

Quedan pendientes una revisión del otro integrante, la fusión del PR, la protección de `main`, los issues y el tablero. La preparación desde este chat utilizó Codex; no constituye evidencia de uso de GitHub Copilot ni de ejecución de GitHub Spec Kit.


## 23 de octubre de 2026 — API de observaciones y persistencia (Vladimir)

Se implementó el alcance completo de la API del backend según `specs/004-registro-observaciones`:
- Inicialización idempotente de MongoDB con índices y siembra de parcelas demostrativas (`backend/scripts/init_db.py`).
- Servicio de almacenamiento local de imágenes (`backend/storage/images`) con rollback ante fallos de persistencia.
- Endpoint `GET /api/parcelas` para consultar parcelas demostrativas.
- Endpoint multipart `POST /api/observaciones` con validaciones de tamaño (5 MiB), binarios JPEG/PNG y persistencia en MongoDB con estado `pendiente_modelo`.
- Endpoint `GET /api/observaciones` con filtros por parcela, rango de fechas UTC inclusivo, orden cronológico y paginación.
- Endpoint `GET /api/observaciones/{id}` para consulta de detalle.
- Endpoint `GET /api/imagenes/{nombre}` para servir imágenes con protección contra *path traversal*.
- Se implementaron 29 pruebas unitarias automatizadas con `pytest` y validaciones con `ruff check` y `ruff format` aprobadas al 100%.
- Se documentó la [guía de integración de la API](backend-api-guide.md) para el equipo.
