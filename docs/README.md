# Guía de documentación del equipo

## Antes de tomar una nueva tarea

1. Leer [visión y alcance](vision-y-alcance.md): problema, objetivo, límites, roles y vocabulario compartido.
2. Consultar la [hoja de ruta](hoja-ruta.md): estado implementado, próximas etapas, dependencias y criterios de terminación.
3. Revisar el [modelo de dominio propuesto](modelo-dominio-propuesto.md) y el [flujo de contribución](../CONTRIBUTING.md).
4. Consultar el contrato real en la [guía de API](backend-api-guide.md) y la especificación de la tarea en `specs/` antes de cambiar campos, rutas o estados.

Los tres primeros documentos se actualizan al 31 de octubre de 2026. Sus propuestas no anuncian funciones disponibles. Para saber qué existe, contrastar siempre la sección de estado con el commit y los cambios integrados en `main`.

## Guías del funcionamiento actual

- [Plataforma web](plataforma-web.md): ramas dependientes, primer administrador, pantallas por rol y límites actuales.
- [Acceso y gestión](acceso-y-gestion.md): sesiones, roles, fincas, parcelas, compatibilidad y auditoría en la rama de acceso.
- [Seguimiento web](seguimiento-web.md): casos, revisión humana y dashboard en la rama dependiente.
- [README del proyecto](../README.md): instalación y ejecución.
- [Arquitectura](arquitectura.md): organización de Angular, API y MongoDB.
- [API](backend-api-guide.md): rutas, persistencia y contratos implementados.
- [Frontend inicial](frontend-avance-inicial.md): registro, historial, detalle y pruebas.
- [Preparación de imágenes](vision-avance-inicial.md): validación y contrato `pendiente_modelo`.
- [Revisión del modelo y dataset](revision-modelo-dataset.md): candidatos, fuentes y trabajo de validación pendiente; contiene una actualización fechada sobre la recomendación inicial.

La landing cinematográfica está propuesta en el [PR #9](https://github.com/xGustavozzz/cacao_proy/pull/9), separado de esta documentación. Sus recursos y notas pertenecen a esa entrega; verificar su integración antes de presentarla como parte de `main`.

## Historial que se conserva

[Avances](avances.md), [estado al 23 de octubre](estado-proyecto-2026-10-23.md), [plan inicial de Gustavo](plan-gustavo-vision.md), los prompts de [Gustavo](prompts/01-gustavo-vision.md), [Vladimir](prompts/02-vladimir-backend.md) y [José](prompts/03-jose-frontend.md), y las especificaciones de las entregas iniciales describen su alcance y fecha particulares.

No reinterpretar sus frases “pendiente”, “fuera de alcance” o “todavía no existe” como si describieran todas las versiones futuras. No borrar esa historia para aparentar que las decisiones nuevas se aplicaban desde el primer día. Al cambiar una decisión, añadir fecha y enlace al contexto vigente.

## Cómo mantener este contexto

Cada implementación actualiza el estado y su evidencia, la especificación de la tarea y los contratos afectados. Una propuesta se marca como propuesta; un experimento no equivale a función de producción. Las métricas de pruebas del software, del modelo visual y del uso por personas se registran por separado.

Esta actualización es documentación compartida del producto y del trabajo futuro; no crea usuarios, colecciones, tareas asignadas, tablero, modelo entrenado ni versión móvil por sí sola.
