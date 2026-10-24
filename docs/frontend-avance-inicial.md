# Frontend del avance: pantallas de observaciones

Este documento describe cómo ejecutar y comprobar las pantallas de observaciones del avance, y qué partes dependen todavía de los otros módulos del proyecto.

## Alcance implementado

Aplicación Angular 21 con componentes standalone, formularios reactivos y `HttpClient`.

| Ruta | Página | Qué hace |
| --- | --- | --- |
| `/` | Inicio | Portada independiente que conserva la comprobación de `/api/health` y aclara que ese indicador no comprueba MongoDB. La navegación principal (inicio, historial y registro) vive en el armazón y está disponible en todas las rutas. |
| `/observaciones` | Historial | Consume `GET /api/observaciones` con filtros por parcela y rango de fechas UTC, paginación de 20 registros y estados de carga, error con reintento y lista vacía. Si fallan las parcelas del filtro lo informa y permite reintentar. |
| `/observaciones/nueva` | Registro | Carga las parcelas desde la API, valida JPEG/PNG de hasta 5 MiB y notas de hasta 1000 caracteres, muestra vista previa y envía `FormData` con las claves `imagen`, `parcela_id` y `notas`. |
| `/observaciones/:id` | Detalle | Consume la observación por id y muestra fotografía, parcela, fecha, notas, metadata y resultado. Con `pendiente_modelo` no dibuja clasificación ni puntuación. Tras un registro real muestra una confirmación que no reaparece al recargar. |

El armazón (`app.html`) aporta la identidad, un enlace para saltar al contenido y la navegación principal; cada página declara su propio `h1`, sin encabezados duplicados. La ruta estática `/observaciones/nueva` está declarada antes de la dinámica `/observaciones/:id`, de modo que `nueva` nunca se interprete como un identificador.

## Requisitos

- Node.js con el CLI de Angular instalado en `frontend/`.
- El backend FastAPI en ejecución para que las pantallas muestren datos reales.

## Cómo ejecutar

1. Inicia el backend desde `backend/` según indique el equipo (por ejemplo, con Uvicorn o Docker Compose). La API debe responder en `http://127.0.0.1:8000`.
2. Desde `frontend/`, inicia el servidor de desarrollo:

   ```powershell
   npm.cmd start
   ```

   El proxy de Angular envía las peticiones `/api` a FastAPI. Abre `http://127.0.0.1:4200`.
3. Comprueba el flujo: inicio, historial, registro de una observación y apertura de su detalle.

## Pruebas y construcción

Desde `frontend/`:

```powershell
npm test -- --watch=false
npm run build
```

Resultado de la última ejecución local: **64 pruebas aprobadas** en 11 archivos y construcción de producción correcta, con las cuatro páginas cargadas de forma diferida.

Las pruebas usan `HttpTestingController` y cubren carga, lista vacía, error y reintento del historial; fallo y reintento de las parcelas del filtro; validación del rango de fechas y de la paginación; validación del formulario, límite de 5 MiB y claves exactas de `FormData`; navegación al detalle tras un `201`; confirmación de creación sin repetirse al reabrir; protección contra doble envío; la visualización de `pendiente_modelo` sin clasificación ni puntuación inventadas; el orden de las rutas estáticas y dinámicas con `RouterTestingHarness`; y la interpretación como UTC de las fechas que no incluyen zona horaria.

## Límites de este avance

- **Sin modelo de detección.** Todas las respuestas usan `resultado.estado = "pendiente_modelo"` y los campos de clasificación son `null`. La interfaz muestra "Resultado orientativo, sujeto a revisión" y no presenta categorías, porcentajes ni afirmaciones de sanidad o enfermedad.
- **Parcelas simuladas.** Los datos de parcela proceden de la API y son de demostración; no representan un cultivo real.
- **Dependencia del backend de Vladimir.** El contrato de `POST/GET /api/observaciones`, `GET /api/imagenes/{nombre}` y `GET /api/parcelas` está implementado en la rama `backend-vladi`, que todavía no está integrada en `main`. Mientras no se fusione, un entorno sin esa rama muestra el estado de error real de la API; no se oculta el fallo ni se simula una operación guardada.
- **Comprobación real en entorno local.** Se ejecutó el backend de la rama `backend-vladi` en un *worktree* temporal (sin modificar el backend del repositorio) contra un MongoDB 9.0 local, con el proxy de Angular. Se verificó: `GET /api/health`, `GET /api/parcelas`, `POST /api/observaciones` con un JPEG real de 640 × 480, la apertura del detalle, la descarga de la imagen por `/api/imagenes/...` (200 `image/jpeg`), la confirmación tras el `201`, la aparición del registro en el historial, el filtro por parcela, la lista vacía y el mensaje exacto "No hay observaciones para los filtros seleccionados". También se revisó el ancho de las cuatro páginas a 375 px sin desbordamiento horizontal.
- **Desviación detectada en la API (fecha sin zona).** La API devuelve `fecha` como `2026-10-23T05:21:04.574000`, sin `Z` ni offset. El contrato la define en UTC, así que el frontend la interpreta como UTC cuando falta la zona y muestra la conversión local (por ejemplo, 12:21 a. m. en `America/Guayaquil`). Conviene que el backend incluya el sufijo `Z`; se informó al responsable del backend.
- **Fuera de alcance:** login, usuarios, edición y eliminación de observaciones, reportes, aplicación móvil, microservicios, entrenamiento del modelo y despliegue público.

## Accesibilidad

- Cada campo tiene su `label` asociado mediante `for`/`id`.
- Los avisos de error usan `role="alert"` y los estados de carga `role="status"`.
- Los controles tienen foco visible y áreas táctiles de al menos 44 px.
- El armazón incluye un enlace "Saltar al contenido" y la navegación marca la sección activa.
- Cada ruta tiene un solo `h1` y el orden de encabezados es coherente.
- El diseño se adapta a computadora y celular.

## Asistencia de IA

La implementación, las pruebas y este documento se prepararon con asistencia de OpenCode. No se utilizaron GitHub Copilot ni GitHub Spec Kit.
