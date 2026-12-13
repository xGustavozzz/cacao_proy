# Guía de documentación del equipo

## Antes de tomar una nueva tarea

1. Leer [visión y alcance](vision-y-alcance.md): problema, objetivo, límites, roles y vocabulario compartido.
2. Consultar la [hoja de ruta](hoja-ruta.md): estado implementado, próximas etapas, dependencias y criterios de terminación.
3. Revisar el [modelo de dominio propuesto](modelo-dominio-propuesto.md) y el [flujo de contribución](../CONTRIBUTING.md).
4. Consultar el contrato real en la [guía de API](backend-api-guide.md) y la especificación de la tarea en `specs/` antes de cambiar campos, rutas o estados.

Los tres primeros documentos se actualizan al 31 de octubre de 2026. Sus propuestas no anuncian funciones disponibles. Para saber qué existe, contrastar siempre la sección de estado con el commit y los cambios integrados en `main`.

## Guías del funcionamiento actual

- [Plataforma web](plataforma-web.md): ramas dependientes, primer administrador, pantallas por rol y límites actuales.
- [Continuidad visual](continuidad-visual.md): identidad compartida de las páginas, acceso y correcciones de navegación y tablas en móvil.
- [Acceso y gestión](acceso-y-gestion.md): sesiones, roles, fincas, parcelas, compatibilidad y auditoría en la rama de acceso.
- [Seguimiento web](seguimiento-web.md): casos, revisión humana y dashboard en la rama dependiente.
- [README del proyecto](../README.md): instalación y ejecución.
- [Arquitectura](arquitectura.md): organización de Angular, API y MongoDB.
- [API](backend-api-guide.md): rutas, persistencia y contratos implementados.
- [Frontend inicial](frontend-avance-inicial.md): registro, historial, detalle y pruebas.
- [Preparación de imágenes](vision-avance-inicial.md): validación y contrato `pendiente_modelo`.
- [Revisión del modelo y dataset](revision-modelo-dataset.md): candidatos, fuentes y trabajo de validación pendiente; contiene una actualización fechada sobre la recomendación inicial.
- [Preparación del clasificador](preparacion-clasificador.md): ZIP verificado y datos extraídos el 16 de noviembre; auditoría completa, particiones propias y entrenamiento todavía pendientes. [Comandos reproducibles](../vision/README.md).
- [Estado de entrenamiento de moniliasis](entrenamiento-moniliasis.md): resumen operativo de lo comprobado, el bloqueo actual y el orden de los siguientes pasos.
- [Versión móvil Android](version-movil-android.md): empaquetado con Capacitor y configuración de servidor en campo.
- Geovisor: el contrato está en [`specs/015-geovisor/contrato-api.md`](../specs/015-geovisor/contrato-api.md) y lo que ninguna suite cubre, en el [guion de prueba manual](geovisor-prueba-manual.md). El prototipo independiente que lo precedió se conserva comentado en [`geovisor/`](../geovisor/README.md).

Actualización del 3 de noviembre de 2026: la landing del [PR #9](https://github.com/xGustavozzz/cacao_proy/pull/9) y la plataforma de los PR [#11](https://github.com/xGustavozzz/cacao_proy/pull/11), [#13](https://github.com/xGustavozzz/cacao_proy/pull/13) y [#15](https://github.com/xGustavozzz/cacao_proy/pull/15) están integradas en `main`. Las guías conservan la explicación de sus ramas y dependencias para documentar cómo se entregaron.

## Historial que se conserva

Vive en [`historial/`](historial/), separado de las guías vigentes para que se vea de un vistazo qué describe el presente y qué describe un momento concreto del pasado. No se borra.

[Avances](historial/avances.md), [estado al 23 de octubre](historial/estado-proyecto-2026-10-23.md), [plan inicial de Gustavo](historial/plan-gustavo-vision.md), los prompts de [Gustavo](historial/prompts/01-gustavo-vision.md), [Vladimir](historial/prompts/02-vladimir-backend.md), [José](historial/prompts/03-jose-frontend.md) y el [de la versión móvil](historial/prompts/04-movil-ui-y-pruebas-android.md), y las especificaciones de las entregas iniciales describen su alcance y fecha particulares.

No reinterpretar sus frases “pendiente”, “fuera de alcance” o “todavía no existe” como si describieran todas las versiones futuras. No borrar esa historia para aparentar que las decisiones nuevas se aplicaban desde el primer día. Al cambiar una decisión, añadir fecha y enlace al contexto vigente.

## Cómo mantener este contexto

Cada implementación actualiza el estado y su evidencia, la especificación de la tarea y los contratos afectados. Una propuesta se marca como propuesta; un experimento no equivale a función de producción. Las métricas de pruebas del software, del modelo visual y del uso por personas se registran por separado.

Esta actualización es documentación compartida del producto y del trabajo futuro; no crea usuarios, colecciones, tareas asignadas, tablero, modelo entrenado ni versión móvil por sí sola.
