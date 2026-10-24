# Estado del proyecto tras los PR de frontend y backend

Revisión del 23 de octubre de 2026, zona America/Guayaquil. Asistencia: Codex. Análisis de origin/main en bd568912d0454bd578cbebde617c06ce4395bfd8 y de feat/preparacion-imagenes en 244ebef04e35e3c8ccf1e10043154b0d65a9cf7c.

## Conclusión

José y Vladimir han entregado e integrado el alcance principal de sus módulos para el avance inicial. El frontend dispone de inicio, historial, registro y detalle; el backend tiene parcelas, observaciones, fotografías y persistencia MongoDB. La automatización de main pasa.

Gustavo ya tiene implementados y publicados los días 1 y 2 de preparación de imágenes. Esa rama todavía no está integrada en main. Lo principal que falta para cerrar su entrega es el día 3 y la integración comprobada con el backend nuevo, incluyendo algunos ajustes compartidos. No significa que falte empezar su código ni que el siguiente requisito obligatorio sea entrenar un modelo.

La clasificación real de moniliasis continúa fuera del alcance de este avance: todos los módulos trabajan con pendiente_modelo. Un modelo agrícola requerirá la etapa de datos, entrenamiento y evaluación que se revisó por separado.

## PR y comprobaciones remotas

- [PR #7 — Backend vladi](https://github.com/xGustavozzz/cacao_proy/pull/7), autor rigoloberto: fusionado. Añade inicialización idempotente de parcelas/índices, los cinco endpoints acordados, almacenamiento de fotos con UUID, rollback por fallos de MongoDB y pruebas del backend. Se modifican 26 archivos.
- [PR #5 — feat: agrega las paginas de registro y detalle de observaciones](https://github.com/xGustavozzz/cacao_proy/pull/5), autor repozado: fusionado. Completa formulario, detalle, navegación, confirmación de creación, manejo de errores y fechas. Se modifican 29 archivos. El historial y los servicios ya procedían del [PR #4](https://github.com/xGustavozzz/cacao_proy/pull/4), también fusionado.
- No hay PR abiertos en el listado consultado. No existe todavía un PR de feat/preparacion-imagenes.
- El [pipeline de main bd56891](https://github.com/xGustavozzz/cacao_proy/actions/runs/40047637337) terminó correctamente: backend (estilo, formato y pruebas con servicio MongoDB) y frontend (pruebas, construcción y artefacto).
- La API de revisiones devuelve una lista vacía para #5 y #7: no hay revisiones formales registradas en esos PR. Esto no demuestra que nadie leyera el código; significa que no hay evidencia de una aprobación formal por esa vía.

Los PR y sus descripciones son evidencia de entrega declarada. Los resultados locales siguientes son comprobaciones realizadas durante esta revisión.

## Comprobación local del estado integrado

Se extrajeron copias de commits fijos dentro de tmp/project-state-2026-10-23. No se hizo merge ni se cambió la rama del usuario. El checkout fue actualizado por fuera de estas operaciones de revisión mientras se trabajaba; al terminar las comprobaciones, main aparecía sincronizado con origin/main.

- Backend de main: **29 pruebas aprobadas, 1 omitida**. La omitida exige MongoDB real y habilitación explícita.
- Frontend de main: **69 pruebas aprobadas en 12 archivos** y construcción Angular de producción correcta. Es el resultado medido ahora; las 64 pruebas mencionadas en la descripción del PR y la guía son un registro anterior.
- Código combinado de main y visión: Ruff check y Ruff format --check aprobados antes del experimento sobre fixtures.
- MongoDB local no respondió al ping en 127.0.0.1:27017. No se verificó aquí un flujo completo con persistencia real. La comprobación de MongoDB en CI es una prueba de disponibilidad; no sustituye una prueba de registro/listado con base real.
- Las pruebas HTTP adicionales usaron TestClient, una base de datos doble y almacenamiento temporal. Por tanto, no se presentan como validación contra MongoDB real ni como recorrido de navegador.

## Hallazgos que hay que atender

### Alta: validación provisional acepta archivos incompletos y oculta fallos de importación

En [image_service.py, líneas 21–63](https://github.com/xGustavozzz/cacao_proy/blob/bd568912d0454bd578cbebde617c06ce4395bfd8/backend/app/services/image_service.py#L21), el fallback comprueba firma y dimensiones, sin exigir una imagen decodificable. La API aceptó una cabecera PNG de solo 24 bytes con estado 201 y llamó a insert_one del doble de base; ese contenido no constituye una imagen completa.

Al incorporar app.vision, el mismo caso devuelve 422 y no llama a insert_one. Un PNG real devuelve 201 en ambas configuraciones.

Además, except ImportError engloba la importación del módulo y sus dependencias. Se inyectó un fallo de importación de Pillow en la copia combinada: el backend siguió usando el fallback y devolvió pendiente_modelo para esa cabecera. No es un fallo de Pillow observado en el equipo; es una reproducción controlada del manejo de errores.

Acción para la integración: instalar la dependencia y dejar de usar este fallback como sustituto silencioso del módulo requerido. Diferenciar imagen inválida de un componente no disponible, con el manejo HTTP acordado. No anunciar una imagen como validada si la decodificación no se ejecutó.

### Media: al combinar las ramas fallan tres pruebas del backend

Primera ejecución combinada, sin ajustar las pruebas de Vladimir: **80 aprobadas, 3 fallidas y 1 omitida**.

- test_registrar_observacion_exitoso: esperaba 201 y recibió 422.
- test_registrar_observacion_falla_db_rollback_archivo_503: esperaba llegar a persistencia y obtener 503, pero recibió 422 antes de guardar.
- test_registrar_observacion_imagen_invalida_422: obtuvo el 422 correcto, pero esperaba un fragmento del mensaje antiguo.

Los dos primeros utilizan SAMPLE_PNG de tests/test_observaciones_post.py. Pillow ni siquiera identifica ese fixture de 67 bytes como imagen válida. El fallback permite que pase; el módulo de visión lo rechaza correctamente.

Experimento en la copia temporal: se sustituyó SAMPLE_PNG por un PNG real de 1×1 generado en memoria y se comprobó el error por un texto compatible con el contrato. Resultado: **83 pruebas aprobadas y 1 omitida**. No se aplicó ese ajuste al código del proyecto. Esto demuestra una corrección concreta para las pruebas; no completa por sí solo la integración ni su CI.

### Media: falta instalar Pillow en CI al incorporar visión

El [workflow actual](https://github.com/xGustavozzz/cacao_proy/blob/bd568912d0454bd578cbebde617c06ce4395bfd8/.github/workflows/ci.yml) instala solo requirements.lock.txt, que no contiene Pillow. La rama de Gustavo declara esa dependencia en requirements-vision.txt.

La combinación local se probó con Pillow ya instalado en el entorno virtual. Ese entorno no equivale al runner limpio de CI. El día 3 debe añadir la instalación del manifiesto de visión y ajustar la clave de caché correspondiente; el bloqueo general se actualizará según lo coordinado con Vladimir.

### Ajustes de contrato compartidos

- **Fechas UTC:** los clientes PyMongo se crean sin tz_aware. Cuando una consulta devuelve un datetime sin zona, la API lo serializa sin Z ni offset; se reprodujo un GET con fecha 2026-10-23T12:00:00 usando un doble con el comportamiento por defecto de lectura. José ya añadió interpretación UTC en Angular. Conviene resolver el contrato también en la API y comprobar el recorrido POST → MongoDB → GET.
- **Fotografías registradas:** GET /api/imagenes/{nombre} comprueba la ruta y la existencia del archivo, pero no su vínculo con una observación. Un archivo temporal no registrado devolvió 200. El prompt común pedía servir únicamente fotografías registradas. Existe un helper de consulta en el repositorio, pero la ruta no lo utiliza.

Estos puntos requieren coordinación con Vladimir; no son carencias de entrenamiento del modelo.

## Documentación y evidencia pendientes

- docs/frontend-avance-inicial.md aún afirma que backend-vladi no está integrada. El PR #7 ya se fusionó. Es una nota desactualizada.
- La evidencia de pruebas del frontend debe reflejar que la ejecución actual tiene 69 pruebas, conservando como histórico cualquier conteo anterior.
- El PR #5 identifica OpenCode como asistencia de IA. El #7 dice solamente «poquito»: falta indicar la herramienta y qué verificó el responsable, sin inventar uso de Copilot o Spec Kit.
- El PR #5 indica que no se creó issue de su tarea. Conviene que el cierre de la práctica deje claros el seguimiento y las revisiones exigidas por el flujo del equipo.

## Qué falta de Gustavo para cerrar el avance inicial

1. Trabajar la integración desde main actual manteniendo los cambios de los compañeros; la rama de visión tiene cuatro commits propios que aún no están en main.
2. Añadir docs/vision-avance-inicial.md con instalación, contrato, errores, orientación/RGB, ejemplo para Vladimir y límites de la entrega.
3. Coordinar la sustitución del fallback y las tres aserciones/fixtures incompatibles. Conservar el caso de rollback y la validación estricta; no omitir pruebas para obtener verde.
4. Preparar la instalación de Pillow en CI, comprobar el conjunto combinado y verificar el flujo con una imagen real y MongoDB disponible.
5. Abrir el PR de visión, comprobar su pipeline y obtener revisión de otro integrante. La rama ya está publicada; no falta subir los días 1 y 2.

La próxima tarea recomendada es cerrar esta integración. La auditoría del dataset y el primer modelo entrenado pueden abordarse después como una tarea separada. No se modificó código funcional ni se publicaron comentarios, aprobaciones o fusiones durante esta revisión.

## Cierre posterior a la revisión

Tras autorizar Gustavo el cierre, los ajustes se implementaron en el [PR #8](https://github.com/xGustavozzz/cacao_proy/pull/8). Pasaron 89 pruebas locales con MongoDB real, sin omisiones, y el primer pipeline remoto aprobó backend y frontend. La guía está en vision-avance-inicial.md y el registro detallado en specs/003-preparacion-imagenes/tasks.md. Los hallazgos anteriores describen el main bd56891 examinado; el PR queda pendiente de revisión y fusión para incorporarlos a main.
