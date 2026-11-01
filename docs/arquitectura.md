# Arquitectura inicial

## Contexto de evolución

La estructura descrita aquí corresponde a la aplicación implementada. La evolución acordada al 31 de octubre de 2026 se consulta en [visión y alcance](vision-y-alcance.md), la [hoja de ruta](hoja-ruta.md) y el [modelo de dominio propuesto](modelo-dominio-propuesto.md).

Usuarios, permisos, auditoría, casos y revisiones se planifican como módulos de la API existente; sus documentos no los implementan ni implican microservicios. La futura aplicación Ionic Angular reutilizará el backend FastAPI y accederá a MongoDB mediante la API. El primer Android será conectado y el modelo visual permanecerá en el servidor. Cada contrato nuevo requiere especificación y compatibilidad con las observaciones existentes.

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

## Compatibilidad del runner de CI

La primera ejecución remota mostró que MongoDB 8.0 no podía arrancar con el kernel del runner `ubuntu-latest`. MongoDB documenta la incompatibilidad con los kernels Linux 6.19 a 7.0.13; la imagen de Ubuntu 22.04 de GitHub usa actualmente kernel 6.8. Por ello, el trabajo del backend fija temporalmente `ubuntu-22.04`. El frontend conserva `ubuntu-latest`.

Revisar esta decisión cuando cambien las imágenes de GitHub, teniendo en cuenta la retirada programada del runner Ubuntu 22.04. No se omite la prueba de integración para hacer pasar CI.

Referencias: [notas de MongoDB 8.0](https://www.mongodb.com/docs/manual/release-notes/8.0/) y [software de la imagen Ubuntu 22.04](https://github.com/actions/runner-images/blob/main/images/ubuntu/Ubuntu2204-Readme.md).
