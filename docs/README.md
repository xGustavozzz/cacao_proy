# Guía de documentación del equipo

## Antes de tomar una nueva tarea

1. Leer [visión y alcance](vision-y-alcance.md): problema, objetivo, límites, roles y vocabulario compartido.
2. Consultar la [hoja de ruta](hoja-ruta.md): estado implementado, próximas etapas, dependencias y criterios de terminación.
3. Revisar el [modelo de dominio propuesto](modelo-dominio-propuesto.md) y el [flujo de contribución](../CONTRIBUTING.md).
4. Consultar el contrato real en la [guía de API](backend-api-guide.md) y la especificación de la tarea en `specs/` antes de cambiar campos, rutas o estados.

[Visión y alcance](vision-y-alcance.md) data del 31 de octubre de 2026 y describe
el producto objetivo, no certifica lo implementado; la [hoja de ruta](hoja-ruta.md)
sí se actualizó al 30 de diciembre de 2026 con el estado integrado en `main`. Para
saber qué existe, contrastar siempre la sección de estado con el commit y los
cambios integrados en `main`.

## Guías del funcionamiento actual

- [Plataforma web](plataforma-web.md): primer administrador, pantallas por rol y límites actuales; conserva el relato de las ramas dependientes en que se entregó, ya integradas en `main`.
- [Continuidad visual](continuidad-visual.md): identidad compartida de las páginas, acceso y correcciones de navegación y tablas en móvil.
- [Acceso y gestión](acceso-y-gestion.md): sesiones, roles, CSRF, fincas, parcelas, compatibilidad y auditoría, integrados en `main`.
- [Seguimiento web](seguimiento-web.md): casos, revisión humana y dashboard, integrados en `main`.
- [README del proyecto](../README.md): instalación y ejecución.
- [Arquitectura](arquitectura.md): organización de Angular, API y MongoDB.
- [API](backend-api-guide.md): rutas, persistencia y contratos implementados.
- [Frontend inicial](frontend-avance-inicial.md): registro, historial, detalle y pruebas.
- [Preparación de imágenes](vision-avance-inicial.md): validación y contrato `pendiente_modelo`.
- [Revisión del modelo y dataset](revision-modelo-dataset.md): candidatos, fuentes y trabajo de validación pendiente; contiene una actualización fechada sobre la recomendación inicial.
- [Preparación del clasificador](preparacion-clasificador.md): hallazgos de la auditoría completa del dataset; manifiesto de grupos/splits, recortes y baseline entrenado y evaluado documentados en [visión](../vision/README.md), con [decisión de no integrar](entrenamiento-moniliasis.md).
- [Estado de entrenamiento de moniliasis](entrenamiento-moniliasis.md): resumen operativo de lo comprobado, el bloqueo actual y el orden de los siguientes pasos.
- [Versión móvil Android](version-movil-android.md): empaquetado con Capacitor y configuración de servidor en campo.
- Geovisor: integrado en `main` y cubierto por pruebas unitarias y de integración en CI (`pytest` con MongoDB 8.0 y `npm test -- --watch=false`); la [especificación](../specs/015-geovisor/spec.md), el [contrato de la API](../specs/015-geovisor/contrato-api.md) y las [rutas `/geo/*`](backend-api-guide.md) describen lo implementado, y el [guion de prueba manual](geovisor-prueba-manual.md) recoge las comprobaciones físicas y de usabilidad pendientes en MongoDB real y dispositivo Android. El prototipo independiente que lo precedió se conserva comentado en [`geovisor/`](../geovisor/README.md).

Actualización del 3 de noviembre de 2026: la landing del [PR #9](https://github.com/xGustavozzz/cacao_proy/pull/9) y la plataforma de los PR [#11](https://github.com/xGustavozzz/cacao_proy/pull/11), [#13](https://github.com/xGustavozzz/cacao_proy/pull/13) y [#15](https://github.com/xGustavozzz/cacao_proy/pull/15) están integradas en `main`. Las guías conservan la explicación de sus ramas y dependencias para documentar cómo se entregaron.

Actualización del 30 de diciembre de 2026: `main` incluye además autenticación/roles/CSRF, geovisor, auditoría y el proyecto Android con Capacitor; el índice de entregas está en [specs/README.md](../specs/README.md). El clasificador evaluado no está integrado y la verificación en dispositivo Android sigue pendiente; el resumen vigente está en el [README de la raíz](../README.md#estado-verificado-2026-12-30).

## Historial que se conserva

Vive en [`historial/`](historial/), separado de las guías vigentes para que se vea de un vistazo qué describe el presente y qué describe un momento concreto del pasado. No se borra.

[Avances](historial/avances.md), [estado al 23 de octubre](historial/estado-proyecto-2026-10-23.md), [plan inicial de Gustavo](historial/plan-gustavo-vision.md), los prompts de [Gustavo](historial/prompts/01-gustavo-vision.md), [Vladimir](historial/prompts/02-vladimir-backend.md), [José](historial/prompts/03-jose-frontend.md) y el [de la versión móvil](historial/prompts/04-movil-ui-y-pruebas-android.md), y las especificaciones de las entregas iniciales describen su alcance y fecha particulares.

No reinterpretar sus frases “pendiente”, “fuera de alcance” o “todavía no existe” como si describieran todas las versiones futuras. No borrar esa historia para aparentar que las decisiones nuevas se aplicaban desde el primer día. Al cambiar una decisión, añadir fecha y enlace al contexto vigente.

## Cómo mantener este contexto

Cada implementación actualiza el estado y su evidencia, la especificación de la tarea y los contratos afectados. Una propuesta se marca como propuesta; un experimento no equivale a función de producción. Las métricas de pruebas del software, del modelo visual y del uso por personas se registran por separado.

Esta actualización es documentación compartida del producto y del trabajo futuro; no crea usuarios, colecciones, tareas asignadas, tablero ni modelo integrado por sí sola, ni sustituye la verificación en dispositivo Android.
