# Inicialización del repositorio y las aplicaciones

## Objetivo

Como integrante del equipo, quiero ejecutar el frontend y la API desde un repositorio común para comenzar el desarrollo y dejar evidencia verificable del proceso.

## Alcance de este avance

- Un repositorio Git en la raíz, con dependencias de cada aplicación separadas.
- Una pantalla inicial en Angular que consulte la disponibilidad de la API.
- Una API FastAPI con una comprobación de disponibilidad propia y otra explícita de MongoDB.
- Configuración de MongoDB para desarrollo local, sin credenciales en Git.
- Pruebas de los estados de disponibilidad y un pipeline de comprobación y construcción.
- Documentación para instalar y ejecutar el proyecto.

## Criterios de aceptación

1. El frontend se instala y construye con Node.js compatible y el archivo de bloqueo versionado.
2. El backend se instala en un entorno virtual independiente y arranca sin necesitar una base de datos activa.
3. `GET /api/health` responde 200 con un estado de API disponible.
4. `GET /api/health/database` responde 200 cuando MongoDB contesta a un ping y 503 cuando no está disponible; no expone direcciones ni credenciales en el error.
5. La pantalla inicial distingue la API disponible de un fallo de conexión y permite reintentar la consulta.
6. `.gitignore` excluye dependencias, entornos virtuales, secretos y datos locales.
7. GitHub Actions ejecuta pruebas del backend, pruebas del frontend y construcción de Angular en PR a `main` y pushes a `main`. Su ejecución remota solo puede confirmarse tras publicar el repositorio.

## Fuera de este avance

Registro e historial de observaciones, login, captura de fotografías, inferencia de IA, reportes, aplicación móvil, despliegue público y microservicios. MongoDB configurado no implica todavía almacenamiento de observaciones.

## Tareas

- [x] Definir el alcance, las convenciones de Git y la arquitectura inicial.
- [ ] Generar Angular y preparar la pantalla de conexión.
- [ ] Crear FastAPI, configuración de MongoDB y pruebas.
- [ ] Preparar GitHub Actions y verificar las aplicaciones localmente.
- [ ] Conectar el remoto, publicar las ramas y abrir el PR.
