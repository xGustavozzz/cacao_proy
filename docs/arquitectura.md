# Arquitectura inicial

## Organización del código

Se adopta un repositorio único para facilitar la revisión de los avances del parcial. `frontend/` contiene su propio `package.json` y `package-lock.json`. `backend/` mantiene sus dependencias de Python y su entorno virtual local. Solo existe un repositorio Git en la raíz.

## Aplicaciones

Angular se comunica con FastAPI mediante HTTP bajo `/api`. En desarrollo, el servidor de Angular redirige esas peticiones a la API en `127.0.0.1:8000`. El navegador recibe la interfaz desde `localhost:4200`.

FastAPI se conecta a MongoDB desde el servidor. El navegador no recibe la cadena de conexión. La base se puede ejecutar con Docker Compose; sus datos se guardan en un volumen y no se versionan.

## Decisiones para este avance

- Angular 21 admite el Node.js 22.14.0 instalado en este equipo. Angular 22 exige una versión de Node.js posterior. Referencia: https://angular.dev/reference/versions.
- Python 3.13 es la versión instalada y se utilizará también en CI.
- Una API modular permite iniciar la práctica con un proceso sencillo. Separar servicios requerirá definir límites, datos y despliegues independientes; las carpetas por sí solas no constituyen microservicios.
- La disponibilidad de la API y de la base se consultan por separado. El backend puede arrancar aunque MongoDB esté detenido.
- Los resultados agrícolas futuros serán orientativos. El alcance inicial no incluye un modelo de visión.
