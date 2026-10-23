# Tareas y verificación

Seguimiento del módulo: [issue #6](https://github.com/xGustavozzz/cacao_proy/issues/6). La publicación de la rama y el PR siguen pendientes para el día 3.

## Día 1

- [x] Comprobar main actualizado y crear feat/preparacion-imagenes conservando los cambios existentes.
- [x] Especificar el alcance, la interfaz provisional y el contrato final previsto.
- [x] Declarar e instalar Pillow en el entorno virtual.
- [x] Escribir y ejecutar las primeras pruebas antes de implementar el validador.
- [x] Implementar VisionInputError y validate_image con formato, integridad, decodificación y límites.
- [x] Comprobar JPEG/PNG válidos, entradas inválidas, corrupción, truncamiento y límites.
- [x] Ejecutar Ruff y la regresión del backend.
- [x] Registrar resultados reales y guardar el avance en Git.

## Día 2

- [ ] Corregir EXIF y preparar RGB con una política de transparencia documentada.
- [ ] Implementar analyze_image y devolver el contrato pendiente_modelo.
- [ ] Añadir pruebas de orientación, modos de color y contrato de salida.
- [ ] Preparar y ejecutar una demostración desde terminal.

## Día 3

- [ ] Escribir docs/vision-avance-inicial.md y el ejemplo para Vladimir.
- [ ] Añadir instalación de requirements-vision.txt a CI.
- [ ] Ejecutar las comprobaciones finales y documentar la etapa de dataset.
- [ ] Publicar la rama, abrir el PR y verificar su pipeline.
- [ ] Obtener revisión de otro integrante antes de integrar.

## Registro de comprobaciones

Verificación local del 22 de octubre de 2026 con Python 3.13 y Pillow 13.0.0:

- Se escribieron las primeras pruebas antes del código: pytest no pudo recolectarlas porque app.vision todavía no existía (`ModuleNotFoundError`). Después se implementó el módulo y se ampliaron los casos de corrupción y truncamiento.
- `python -m pytest -q`, desde backend con su entorno virtual: **29 aprobadas y 1 omitida**. De las aprobadas, 26 corresponden a visión y 3 a las comprobaciones anteriores de la API.
- La única omitida requiere MongoDB real y MONGODB_INTEGRATION_TEST=1; esa integración no se ejecutó en esta sesión. Las pruebas de visión no dependen de la base de datos.
- `python -m ruff check .` y `python -m ruff format --check .`: aprobados.
- `python -m pip check`: sin incompatibilidades declaradas.
- Se comprueban CRC de PNG, bloque final IEND completo, decodificación real y protecciones de Pillow sin modificar sus opciones globales.

La dependencia aún se instala aparte de requirements.lock.txt. La modificación de CI y la comprobación remota corresponden al día 3; no se ha abierto un PR de este avance.

Trabajo preparado con asistencia de Codex. No se ha utilizado un modelo agrícola, dataset ni GitHub Copilot en esta sesión.
