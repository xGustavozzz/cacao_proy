# Cacao Observa

Sistema de apoyo al registro, la revisión y el seguimiento visual de posibles síntomas de moniliasis en mazorcas de cacao, organizado por parcelas. Nació como práctica del primer parcial de Programación Móvil y evoluciona hacia un flujo web completo con usuarios, valoración humana, seguimiento y auditoría; después se preparará una primera aplicación Android conectada.

## Contexto compartido antes de contribuir

Lee la [visión y el alcance del producto](docs/vision-y-alcance.md), la [hoja de ruta y el estado implementado](docs/hoja-ruta.md) y el [modelo de dominio propuesto](docs/modelo-dominio-propuesto.md). La [guía de documentación](docs/README.md) indica qué leer y cómo interpretar los documentos históricos.

**Estado al 31 de octubre de 2026:** `main` permite registrar y consultar fotografías en parcelas demostrativas y preparar imágenes. El resultado sigue siendo `pendiente_modelo`: aún no hay clasificación agrícola, usuarios/roles, casos de seguimiento, revisiones humanas, dashboard, auditoría ni app móvil. La nueva landing está propuesta en el [PR #9](https://github.com/xGustavozzz/cacao_proy/pull/9); su integración se revisa por separado.

Las funciones futuras descritas son alcance por desarrollar, no capacidades ya disponibles. Las especificaciones del primer parcial conservan sus límites históricos. La API, las pruebas y los comandos de ejecución actuales se mantienen a continuación.

## Tecnologías

- Frontend: Angular 21 y TypeScript.
- Backend: FastAPI y Python 3.13.
- Base de datos: MongoDB.
- Automatización: GitHub Actions.

El repositorio reúne ambas aplicaciones, con dependencias y ejecución independientes. La arquitectura inicial es un frontend y una API modular; aún no se han definido microservicios.

## Estructura

```text
frontend/             Aplicación Angular
backend/              API FastAPI y pruebas
specs/                Especificaciones y tareas
docs/                 Decisiones y evidencias
.github/workflows/    Automatización
```

## Preparar el entorno

Requisitos: Node.js 22.14.0 (o una versión compatible con Angular 21), npm, Python 3.13 y Git. Docker Desktop se necesita solo si se ejecuta MongoDB con Compose. Referencia de compatibilidad: https://angular.dev/reference/versions.

Desde la raíz del repositorio, en PowerShell:

```powershell
npm.cmd ci --prefix frontend
python -m venv backend/.venv
.\backend\.venv\Scripts\python.exe -m pip install -r backend/requirements.lock.txt -r backend/requirements-vision.txt
Copy-Item backend/.env.example backend/.env
```

No sobrescribir un `.env` que ya tenga configuración propia. requirements.lock.txt fija el entorno general; requirements-vision.txt añade Pillow para validar y preparar imágenes. Instalar ambos archivos también en un entorno nuevo.

## Ejecutar las aplicaciones

En una terminal situada en la raíz, iniciar FastAPI:

```powershell
.\backend\.venv\Scripts\python.exe -m uvicorn app.main:app --app-dir backend --reload --host 127.0.0.1 --port 8000
```

En otra terminal, también desde la raíz, iniciar Angular:

```powershell
npm.cmd start --prefix frontend
```

- Interfaz: http://localhost:4200.
- Documentación de la API: http://127.0.0.1:8000/docs.
- Disponibilidad de la API: http://127.0.0.1:8000/api/health.
- Disponibilidad de MongoDB: http://127.0.0.1:8000/api/health/database.

Angular redirige `/api/**` al backend mediante `frontend/proxy.conf.json`. Si la API está detenida, la pantalla muestra un fallo de conexión y permite reintentar. La comprobación de la API no verifica la base de datos.

## MongoDB local

Con Docker Desktop ejecutándose, desde la raíz:

```powershell
docker compose up -d mongodb
```

La base escucha solo en la interfaz local, en el puerto 27017. Esta configuración sin autenticación está destinada a desarrollo local. El volumen `mongodb_data` conserva los datos fuera de Git. Para detener el servicio conservando los datos:

```powershell
docker compose stop mongodb
```

Si Windows impide publicar el puerto 27017 porque está reservado u ocupado, se puede elegir otro puerto local disponible, por ejemplo 28017:

1. Crear o editar `.env` en la raíz del proyecto y definir `MONGODB_PORT=28017`. `.env.example` muestra la configuración de Compose.
2. Crear o editar `backend/.env` y definir `MONGODB_URI=mongodb://127.0.0.1:28017`, conservando `MONGODB_DATABASE=cacao`.
3. Ejecutar `docker compose up -d mongodb` y reiniciar el backend si estaba en ejecución.

En MongoDB Compass, usar también `mongodb://127.0.0.1:28017`. Dentro del contenedor, MongoDB sigue escuchando en 27017 y conserva el mismo volumen. Los dos archivos `.env` son locales y están excluidos de Git; no sobrescribir otras variables que ya contengan.

La API puede arrancar sin MongoDB; la comprobación específica de la base devuelve 503 mientras no esté disponible. Para crear índices y las tres parcelas simuladas, ejecutar desde backend:

```powershell
.\.venv\Scripts\python.exe -m scripts.init_db
```

La inicialización es idempotente. El formulario guarda observaciones reales en MongoDB y las fotografías originales en backend/storage/images, fuera de Git. Los escenarios agrícolas son simulados y el resultado permanece pendiente_modelo.

## Comprobaciones

Desde la raíz:

```powershell
npm.cmd test --prefix frontend -- --watch=false
npm.cmd run build --prefix frontend
```

Para el backend, entrar en su carpeta:

```powershell
cd backend
.\.venv\Scripts\python.exe -m ruff check .
.\.venv\Scripts\python.exe -m ruff format --check .
.\.venv\Scripts\python.exe -m pytest -q
```

Las pruebas de integración se omiten si no se habilitan de forma explícita. Con MongoDB disponible se pueden ejecutar desde `backend/`:

```powershell
$env:MONGODB_INTEGRATION_TEST = '1'
.\.venv\Scripts\python.exe -m pytest -q
Remove-Item Env:MONGODB_INTEGRATION_TEST
```

GitHub Actions prepara MongoDB y comprueba tanto su disponibilidad como el flujo de registro, persistencia, historial, detalle y fotografías con visión. La prueba del flujo usa una base temporal exclusiva, sin tocar cacao. El pipeline prueba y construye Angular y guarda su distribución; no despliega públicamente.

## Estado del primer avance

El avance de `chore/estructura-inicial` incluye las aplicaciones, las comprobaciones de disponibilidad y el pipeline. Se verificaron tres pruebas del frontend, tres pruebas unitarias del backend, la construcción de Angular y la comunicación HTTP entre las aplicaciones. La prueba contra MongoDB real quedó omitida localmente porque Docker Desktop no estaba ejecutándose; CI la ejecuta con una instancia temporal.

El proyecto está publicado en [xGustavozzz/cacao_proy](https://github.com/xGustavozzz/cacao_proy). La base del [PR 1](https://github.com/xGustavozzz/cacao_proy/pull/1) ya está integrada; las comprobaciones se consultan en [GitHub Actions](https://github.com/xGustavozzz/cacao_proy/actions).

El avance actual añade registro e historial de observaciones, detalle y preparación real de imágenes. Todavía no hay autenticación ni modelo agrícola entrenado. Consulta la [guía de visión](docs/vision-avance-inicial.md), la [guía de API](docs/backend-api-guide.md) y [las pantallas](docs/frontend-avance-inicial.md). El detalle de comprobaciones de visión está en [sus tareas](specs/003-preparacion-imagenes/tasks.md).

Consulta [la especificación inicial](specs/001-inicializacion/spec.md), [el flujo de contribución](CONTRIBUTING.md) y [las decisiones de arquitectura](docs/arquitectura.md).

## Evidencia del desarrollo

Los commits, PR, issues y ejecuciones de GitHub Actions corresponden a trabajo real. Los PR requieren revisión de otro integrante antes de integrar. No se atribuye trabajo a colaboradores ni herramientas que no participaron.
