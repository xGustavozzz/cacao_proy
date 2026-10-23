# Frontend del avance: pantallas de observaciones

Este documento describe cómo ejecutar y comprobar las pantallas de observaciones del avance, y qué partes dependen todavía de los otros módulos del proyecto.

## Alcance implementado

Aplicación Angular 21 con componentes standalone, formularios reactivos y `HttpClient`.

| Ruta | Página | Qué hace |
| --- | --- | --- |
| `/` | Inicio | Conserva la comprobación de `/api/health` y enlaza el registro y el historial. Aclara que es un proyecto académico con parcelas simuladas. |
| `/observaciones` | Historial | Consume `GET /api/observaciones` con filtros por parcela y rango de fechas UTC, paginación de 20 registros y estados de carga, error con reintento y lista vacía. |
| `/observaciones/nueva` | Registro | Carga las parcelas desde la API, valida JPEG/PNG de hasta 5 MiB y notas de hasta 1000 caracteres, muestra vista previa y envía `FormData` con las claves `imagen`, `parcela_id` y `notas`. |
| `/observaciones/:id` | Detalle | Consume la observación por id y muestra fotografía, parcela, fecha, notas, metadata y resultado. Con `pendiente_modelo` no dibuja clasificación ni puntuación. |

La ruta estática `/observaciones/nueva` está declarada antes de la dinámica `/observaciones/:id`, de modo que `nueva` nunca se interprete como un identificador.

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

Resultado de la última ejecución local: **48 pruebas aprobadas** en 8 archivos y construcción de producción correcta, con las tres páginas cargadas de forma diferida.

Las pruebas usan `HttpTestingController` y cubren carga, lista vacía, error y reintento del historial; validación del rango de fechas y de la paginación; validación del formulario, límite de 5 MiB y claves exactas de `FormData`; navegación al detalle tras un `201` y protección contra doble envío; y la visualización de `pendiente_modelo` sin clasificación ni puntuación inventadas.

## Límites de este avance

- **Sin modelo de detección.** Todas las respuestas usan `resultado.estado = "pendiente_modelo"` y los campos de clasificación son `null`. La interfaz muestra "Resultado orientativo, sujeto a revisión" y no presenta categorías, porcentajes ni afirmaciones de sanidad o enfermedad.
- **Parcelas simuladas.** Los datos de parcela proceden de la API y son de demostración; no representan un cultivo real.
- **Dependencia del backend de Vladimir.** El contrato de `POST/GET /api/observaciones`, `GET /api/imagenes/{nombre}` y `GET /api/parcelas` está implementado en la rama `backend-vladi`, que todavía no está integrada en `main`. Hasta que se fusione, las pantallas muestran el estado de error real de la API; no se oculta el fallo ni se simula una operación guardada.
- **Comprobación manual pendiente.** Se revisaron las páginas en el navegador con el backend detenido: las tres rutas cargan, respetan el idioma, asocian sus etiquetas y no desbordan horizontalmente a 375 px de ancho. Esa revisión también detectó y corrigió un desbordamiento del campo de archivo en móvil. Sin embargo, **no** fue posible crear una observación real, abrir su detalle ni encontrarla en el historial, porque el backend y MongoDB no estaban en ejecución y Docker Desktop estaba detenido. Esa comprobación debe repetirse cuando la rama del backend esté integrada; no se declara como verificada.
- **Fuera de alcance:** login, usuarios, edición y eliminación de observaciones, reportes, aplicación móvil, microservicios, entrenamiento del modelo y despliegue público.

## Accesibilidad

- Cada campo tiene su `label` asociado mediante `for`/`id`.
- Los avisos de error usan `role="alert"` y los estados de carga `role="status"`.
- Los controles tienen foco visible y áreas táctiles de al menos 44 px.
- El diseño se adapta a computadora y celular.

## Asistencia de IA

La implementación, las pruebas y este documento se prepararon con asistencia de OpenCode. No se utilizaron GitHub Copilot ni GitHub Spec Kit.
