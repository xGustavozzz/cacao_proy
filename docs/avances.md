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

## Pendientes

Docker Desktop estaba detenido; no se comprobó una conexión real con MongoDB. El workflow de CI incluye un servicio temporal de MongoDB y habilita la prueba de integración, pero su resultado remoto solo podrá registrarse después de publicar el repositorio.

Quedan pendientes conectar el remoto de GitHub, publicar las ramas, abrir el PR, obtener una revisión del otro integrante y configurar la protección de `main`, los issues y el tablero. La preparación desde este chat utilizó Codex; no constituye evidencia de uso de GitHub Copilot ni de ejecución de GitHub Spec Kit.
