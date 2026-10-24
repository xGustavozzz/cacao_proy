# Tareas y verificación

Seguimiento del módulo: [issue #6](https://github.com/xGustavozzz/cacao_proy/issues/6). Entrega publicada en el [PR #8](https://github.com/xGustavozzz/cacao_proy/pull/8), pendiente de revisión de otro integrante y fusión.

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

- [x] Corregir EXIF y preparar RGB con una política de transparencia documentada.
- [x] Implementar analyze_image y devolver el contrato pendiente_modelo.
- [x] Añadir pruebas de orientación, modos de color y contrato de salida.
- [x] Preparar y ejecutar una demostración desde terminal.

## Día 3

- [x] Escribir docs/vision-avance-inicial.md y el ejemplo para Vladimir.
- [x] Añadir instalación de requirements-vision.txt a CI.
- [x] Ejecutar las comprobaciones finales y documentar la etapa de dataset.
- [x] Publicar los cambios pendientes de la rama, abrir el PR y verificar su pipeline.
- [ ] Obtener revisión de otro integrante antes de integrar.

## Registro de comprobaciones

### Día 1 — 22 de octubre de 2026

Verificación local con Python 3.13 y Pillow 13.0.0:

- Se escribieron las primeras pruebas antes del código: pytest no pudo recolectarlas porque app.vision todavía no existía (`ModuleNotFoundError`). Después se implementó el módulo y se ampliaron los casos de corrupción y truncamiento.
- `python -m pytest -q`, desde backend con su entorno virtual: **29 aprobadas y 1 omitida**. De las aprobadas, 26 corresponden a visión y 3 a las comprobaciones anteriores de la API.
- La única omitida requiere MongoDB real y MONGODB_INTEGRATION_TEST=1; esa integración no se ejecutó en esta sesión. Las pruebas de visión no dependen de la base de datos.
- `python -m ruff check .` y `python -m ruff format --check .`: aprobados.
- `python -m pip check`: sin incompatibilidades declaradas.
- Se comprueban CRC de PNG, bloque final IEND completo, decodificación real y protecciones de Pillow sin modificar sus opciones globales.

### Día 2 — 22 de octubre de 2026

- Se escribieron las pruebas antes de implementar la nueva interfaz y el comando. Los fallos iniciales fueron la ausencia de analyze_image y del módulo scripts.vision_inspect. La primera ejecución de preparación tuvo además un problema con el identificador automático de un parámetro de 5 MiB; se corrigió asignándole un nombre corto.
- `python -m pytest -q`: **57 aprobadas y 1 omitida**, incluyendo 54 pruebas de visión y 3 anteriores de la API. La omisión sigue siendo la integración contra MongoDB real, no habilitada en esta sesión.
- Se comprobaron las ocho orientaciones EXIF mediante posiciones de píxeles en PNG y las dimensiones orientadas de un JPEG. También RGB, escala de grises, alfa parcial y total, transparencia de paleta/color e imagen inicial de PNG animado.
- analyze_image devuelve el contrato exacto pendiente_modelo, con campos de clasificación nulos, y conserva las restricciones del validador del día 1. La preparación y la futura inferencia están separadas.
- El comando real `python -m scripts.vision_inspect` se ejecutó con dos fixtures locales: JPEG sintético de 240 por 160 con orientación 6, informado como 160 por 240 (salida 0), y texto inválido, rechazado con JSON de error (salida 1).
- El comando tiene pruebas adicionales para archivos ilegibles y exceso de bytes. Lee como máximo el límite más un byte y mantiene la lectura de disco fuera de la biblioteca.
- Ruff check, Ruff format --check y pip check: aprobados.

### Día 3 — 23 de octubre de 2026

- Se incorporó origin/main bd56891 a la rama publicada de visión mediante merge, conservando los avances del equipo y sin reescribir sus commits.
- Se eliminaron la validación provisional por cabeceras y el fallback de ImportError. El adaptador usa analyze_image y diferencia imagen inválida (422) de componente no disponible (503). Se agregaron pruebas antes de la corrección, observando el fallo inicial del caso de componente ausente.
- Se reemplazaron los PNG de pruebas no decodificables y se conservó la comprobación de rollback. Se agregaron pruebas de fotografías no registradas y base no disponible, que fallaron antes de incorporar su verificación.
- Se configuró lectura UTC en PyMongo y se comprobó la zona explícita al recuperar un registro real. Las fotografías se sirven únicamente si están asociadas a una observación.
- CI instala requirements.lock.txt y requirements-vision.txt, usando ambos para la caché. El bloqueo general no se modificó.
- Sin activar integración: **87 pruebas aprobadas y 2 omitidas**. Con MONGODB_INTEGRATION_TEST=1 y MongoDB 8.0 local en Docker: **89 aprobadas, ninguna omitida**, incluyendo el nuevo recorrido completo con una base cacao_test_vision_<uuid> exclusiva, eliminada al finalizar. No se alteraron los datos de cacao.
- Ruff check y Ruff format --check aprobaron (34 archivos Python); pip check no encontró dependencias incompatibles.
- El frontend no tiene cambios funcionales en este PR; su revisión sobre el mismo código de main bd56891 había aprobado 69 pruebas y la construcción. CI lo vuelve a comprobar para la entrega.
- Se entregó docs/vision-avance-inicial.md y se actualizaron las instrucciones de instalación, estado de integración y referencias desactualizadas de la documentación.
- Se publicó el PR #8 contra main. El [pipeline 40050693972](https://github.com/xGustavozzz/cacao_proy/actions/runs/40050693972) aprobó backend y frontend sobre 6efdd62, incluido MongoDB real en el runner. Las comprobaciones de la revisión actual se consultan en [el PR](https://github.com/xGustavozzz/cacao_proy/pull/8/checks).

El resultado agrícola continúa pendiente_modelo. No se entrenó ni se descargó un modelo o dataset. La dependencia sigue en su manifiesto independiente, incorporado ahora a CI. La revisión de otro integrante y la fusión siguen pendientes.

Trabajo preparado con asistencia de Codex. No se ha utilizado un modelo agrícola, dataset ni GitHub Copilot en esta sesión.
