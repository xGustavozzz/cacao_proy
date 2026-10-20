# Sistema de observaciones de cacao

Proyecto de práctica del primer parcial de Programación Móvil. El caso de aplicación es el registro y la consulta de observaciones de posibles síntomas de moniliasis en cacao. El objetivo de la entrega es demostrar especificaciones, control de versiones, colaboración y automatización con GitHub.

## Tecnologías

- Frontend: Angular 21 y TypeScript.
- Backend: FastAPI y Python 3.13.
- Base de datos prevista: MongoDB.
- Automatización: GitHub Actions.

El repositorio reúne ambas aplicaciones, con dependencias y ejecución independientes. La arquitectura inicial es un frontend y una API modular; aún no se han definido microservicios.

## Estructura prevista

```text
frontend/             Aplicación Angular
backend/              API FastAPI y pruebas
specs/                Especificaciones y tareas
docs/                 Decisiones y evidencias
.github/workflows/    Automatización
```

## Estado inicial

Este primer avance establece el alcance y el flujo de trabajo. La creación de las aplicaciones se realizará en la rama `chore/estructura-inicial`. El registro de observaciones, la autenticación y el modelo de visión se implementarán en tareas posteriores. Todavía no hay un modelo entrenado ni resultados agrícolas validados.

Consulta [la especificación inicial](specs/001-inicializacion/spec.md), [el flujo de contribución](CONTRIBUTING.md) y [las decisiones de arquitectura](docs/arquitectura.md).

## Evidencia del desarrollo

Los commits corresponden a cambios realizados. Los PR, revisiones, issues y ejecuciones de GitHub Actions se registrarán cuando se conecte el repositorio a GitHub. No se atribuirá trabajo a colaboradores ni a herramientas que no hayan participado.
