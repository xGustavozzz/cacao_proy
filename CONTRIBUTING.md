# Flujo de contribución

## Contexto común antes de implementar

Leer [visión y alcance](docs/vision-y-alcance.md), la [hoja de ruta](docs/hoja-ruta.md) y el [modelo de dominio propuesto](docs/modelo-dominio-propuesto.md). El [índice de documentación](docs/README.md) distingue las guías actuales del historial del primer avance.

Antes de tomar una tarea, indicar la etapa, el responsable real, las dependencias y los criterios de aceptación en su especificación. Los prompts iniciales conservan contexto histórico; no son instrucciones para reconstruir funciones ya integradas ni excluyen permanentemente los módulos posteriores.

Un cambio de rutas, campos, categorías, estados, permisos o relaciones se acuerda entre las partes afectadas y documenta compatibilidad y migración. Separar predicción automática, valoración humana, estado del caso y auditoría. No publicar detecciones, mejoras de uso o métricas agrícolas no verificadas.

Al completar una tarea, actualizar el estado de la hoja de ruta con su commit o PR, las comprobaciones efectivamente ejecutadas y los límites pendientes. No marcar una propuesta como implementada por haber creado su documentación. Para cambios exclusivamente documentales, revisar coherencia y enlaces; no declarar pruebas funcionales que no se ejecutaron.

## Trabajo por tarea

1. Definir el comportamiento y los criterios de aceptación en `specs/`.
2. Registrar la tarea como issue en GitHub cuando el repositorio esté conectado.
3. Crear una rama corta desde `main`, por ejemplo `feat/12-historial-filtros`.
4. Implementar el cambio y ejecutar las comprobaciones pertinentes.
5. Crear un PR que explique el comportamiento, las pruebas y la especificación afectada. Enlazar el issue real con `Closes #numero`.
6. Solicitar revisión del otro integrante y resolver las observaciones.
7. Fusionar cuando las comprobaciones pasen; eliminar la rama temporal.

La rama `main` debe mantenerse ejecutable. No hay una rama `develop` permanente. La inicialización documental es el primer commit de `main`; las aplicaciones se preparan en `chore/estructura-inicial` para poder revisarlas mediante un PR.

## Commits

Usar mensajes breves que describan el cambio real: `docs: define el alcance inicial`, `chore: inicializa Angular y FastAPI` o `feat: agrega filtros al historial`. No alterar fechas, simular revisiones ni generar commits vacíos como evidencia de avance.

## Pruebas y datos

Las especificaciones preceden a las funcionalidades. Para comportamientos nuevos, escribir pruebas que comprueben sus criterios de aceptación. Los datos agrícolas de la práctica serán simulados o procederán de fuentes públicas identificadas. Todo resultado de detección debe presentarse como orientativo.

Las credenciales, los archivos `.env`, las dependencias instaladas y los datos de MongoDB quedan fuera de Git. Se versionan archivos de ejemplo sin secretos y los manifiestos de dependencias.

## Asistencia de IA

Declarar en el PR qué herramienta ayudó y qué se verificó. El código preparado desde este chat tiene asistencia de Codex; no debe declararse como evidencia de uso de GitHub Copilot. Si se usa Copilot posteriormente, registrar esa intervención real.

## Configuración pendiente en GitHub

Después de publicar las ramas, configurar la protección de `main` con PR, una revisión de otro integrante y comprobaciones obligatorias. La disponibilidad de estas opciones depende de la cuenta y del repositorio. El tablero y los milestones deben reflejar tareas reales.
