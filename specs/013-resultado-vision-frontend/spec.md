# Adaptación del frontend al resultado del clasificador de visión

## Objetivo

Actualizar los contratos TypeScript, utilidades y vistas del frontend en Angular para reflejar el nuevo esquema `ResultadoDiagnostico` expuesto por el backend (`estado: "clasificado"`, `categoria`, `puntuacion`, `modelo_version` y `revision_requerida: true`), manteniendo la advertencia explícita de que todo resultado automático es orientativo y sujeto a revisión humana obligatoria.

## Alcance

- **Contrato de datos y utilidades:** Ampliar `ResultadoVision` y añadir funciones de formateo seguro para categorías (`h0`, `m1`, `m2`, `m3`), puntuaciones y estados.
- **Vista de detalle de observación:** Mostrar categoría, puntuación formateada, versión del modelo y aviso de `revision_requerida` cuando el backend devuelva resultados clasificados, conservando intacto el flujo `pendiente_modelo`.
- **Historial y seguimiento de casos:** Reflejar el estado y la categoría orientativa en la lista del historial y en las tarjetas de revisión técnica de casos, manteniendo la separación entre apoyo automático y valoración agronómica humana.

## Criterios de aceptación

1. La interfaz `ResultadoVision` admite `estado` (`'pendiente_modelo' | 'clasificado' | 'completado' | (string & {})`), `categoria: string | null`, `puntuacion: number | null`, `modelo_version: string | null`, `mensaje: string`, `orientativo: boolean` y `revision_requerida?: boolean`.
2. `etiquetaEstado` conserva compatibilidad con `pendiente_modelo` y `completado`, e incorpora `clasificado`.
3. `etiquetaCategoria` traduce las etiquetas del modelo (`h0`, `m1`, `m2`, `m3`) como descripciones orientativas sin presentarlas como diagnóstico definitivo, y maneja `null`/`undefined` o categorías desconocidas.
4. `formatearPuntuacion` formatea decimales entre 0 y 1 a porcentaje legible (ej. `0.839` → `83.9 %`) y retorna `'Sin puntuación'` ante valores ausentes o no numéricos.
5. Cuando el backend devuelva `estado: "clasificado"` y `revision_requerida: true`, las vistas muestran explícitamente que la revisión humana es obligatoria y nunca ocultan `pendiente_modelo`.

## Fuera de este alcance

Entrenamiento o activación automática de `VISION_MODEL_PATH` en el backend, cambios en los endpoints de FastAPI y empaquetado móvil Android/Capacitor.

## Tareas incrementales (Aportes para commits/pushes)

- [x] **Aporte 1 — Modelo y utilidades:** Actualizar `frontend/src/app/models/resultado-vision.ts`, `frontend/src/app/utils/resultado.ts` y sus pruebas unitarias en `frontend/src/app/utils/resultado.spec.ts`.
- [ ] **Aporte 2 — Detalle de observación:** Actualizar `DetalleObservacion` (HTML/TS/CSS/spec) para mostrar categoría formateada, puntuación, versión del modelo y aviso de `revision_requerida`.
- [ ] **Aporte 3 — Historial y seguimiento de casos:** Actualizar `HistorialObservaciones` y `CaseDetail` (HTML/TS/spec) para mostrar etiquetas orientativas y `revision_requerida` de forma coherente.
