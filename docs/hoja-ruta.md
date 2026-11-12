# Hoja de ruta compartida

Actualización: **31 de octubre de 2026**. Dirección: [visión y alcance](vision-y-alcance.md). Esta hoja organiza dependencias y entregas; no fija fechas ni declara trabajo terminado sin evidencia. La petición actual autoriza actualizar documentación, no implementar todos los módulos de esta hoja de ruta.

## Estado comprobado al actualizar esta documentación

Base revisada: `main` en `265d288`, después de integrar el PR #8. Se consultaron las rutas, los esquemas, el inicializador y `backend/app/vision/predictor.py`; no se arrancaron servicios ni se repitieron las pruebas funcionales en esta actualización documental.

- Hay Angular, FastAPI, MongoDB local, CI y preparación real de imágenes JPEG/PNG.
- Se pueden registrar y consultar observaciones, abrir detalle y recuperar la fotografía. El historial tiene filtros por parcela y fecha y paginación.
- La base inicial tiene `parcelas` y `observaciones`; la inicialización utiliza tres parcelas demostrativas marcadas como simuladas.
- La fotografía original se guarda en disco y MongoDB conserva datos y referencias. Git no comparte las fotos ni las bases locales.
- La visión prepara la imagen y devuelve `pendiente_modelo`, con categoría, puntuación y versión nulas. No existe clasificación agrícola integrada.
- No están implementados autenticación, roles, gestión de fincas reales, casos, revisiones humanas, dashboard, auditoría ni aplicación móvil.
- La nueva landing está desarrollada en `81f9ad7` y propuesta en el [PR #9](https://github.com/xGustavozzz/cacao_proy/pull/9). Ese commit no forma parte de la base `main` revisada aquí; consultar el PR para su estado posterior.
- Se identificó CocoaMoniliaDataSet como candidato; no se descargó ni auditó durante esta actualización, no hay entrenamiento ni métricas del proyecto. Ver [revisión de modelo y datos](revision-modelo-dataset.md).

Los avances fechados describen su propia revisión. Si una función se implementa después, actualizar este estado con el commit o PR y la evidencia correspondiente.

## Etapa A — Base de gestión y trazabilidad

Implementación web del 2 de noviembre de 2026 propuesta en ramas dependientes:
[plataforma por roles](plataforma-web.md), [acceso/gestión](acceso-y-gestion.md) y
[seguimiento](seguimiento-web.md). No está fusionada en la base `main` descrita
en el estado histórico anterior; la evaluación con usuarios reales sigue pendiente.

Trabajo propuesto:

1. Validar el flujo con productor y técnico: datos necesarios, responsabilidades, revisión, identidad física y cierre de seguimiento.
2. Especificar e implementar autenticación, cuentas, asignaciones y permisos del backend.
3. Gestionar fincas y parcelas, conservando la separación de datos demostrativos y reales.
4. Definir identidad de planta y, cuando corresponda, de mazorca, antes de enlazar observaciones como si fueran la misma unidad.
5. Introducir auditoría con las primeras operaciones autenticadas y conservar autores y fechas.

Se considera terminada cuando se pueda demostrar que cada usuario solo consulta o modifica lo autorizado, incluidas fotografías y acceso por identificador; que los registros anteriores se conservan bajo una política explícita; y que las acciones relevantes quedan auditadas. La matriz de permisos, la migración de datos y las pruebas de accesos permitidos y denegados forman parte de la entrega.

## Etapa B — Modelo visual evaluado

Avance de preparación, 2 de noviembre de 2026, en `codex/preparacion-clasificador`:
[anotaciones/muestra auditadas, fuga entre particiones confirmada y entorno CPU
verificado](preparacion-clasificador.md). La descarga total, curación, entrenamiento
e integración siguen pendientes; esta etapa continúa abierta.

Puede avanzar en paralelo con la definición de gestión; su integración depende del contrato acordado con backend y frontend.

1. Auditar procedencia, licencia, anotaciones y duplicados de CocoaMoniliaDataSet y registrar un manifiesto de datos.
2. Definir grupos y particiones antes de producir recortes y aumentos. Todos los derivados de una foto y los grupos identificados de la misma unidad permanecen en una sola partición.
3. Adaptar la tarea a una mazorca por análisis. Verificar las anotaciones por objeto; no deducir todas las etiquetas del nombre de una carpeta.
4. Comparar EfficientNet-B0 y una variante de MobileNetV3 que se documente explícitamente, con condiciones de evaluación compartidas. DINOv2 es un experimento adicional si aporta valor y hay recursos.
5. Evaluar errores por clase y etapa visual, datos desconocidos, criterios de abstención y tiempos de inferencia en el equipo de destino. El conjunto de prueba no se usa para seleccionar el modelo, los umbrales o los hiperparámetros.
6. Versionar el checkpoint mediante un mecanismo adecuado para archivos grandes, las transformaciones, clases, configuración y ficha de límites. No guardar datasets ni pesos grandes en Git ordinario.
7. Integrar el resultado real y los errores de disponibilidad, conservando compatibilidad y distinguiendo puntuación del modelo de precisión medida o probabilidad calibrada.

Se considera terminada con datos auditados, entrenamiento reproducible, test independiente documentado, comportamiento definido para entradas no aptas o inconclusas y flujo real de registro e inferencia. No se exige una cifra de precisión inventada: los objetivos se acuerdan antes de seleccionar el modelo y los resultados se reportan aunque sean insuficientes. Una evaluación interna no demuestra funcionamiento en las fincas de Ecuador; se necesita evidencia local para esa afirmación.

## Etapa C — Plataforma web completa

Depende de A para responsabilidades y acceso, y de B para mostrar clasificaciones reales. Se puede desarrollar la revisión humana antes del modelo, mostrando honestamente su ausencia.

- Casos, asignación, revisión humana, próxima revisión y cierre motivado; estados y transiciones acordados.
- Observaciones sucesivas de una unidad identificada; predicción y valoración humana separadas.
- Dashboard con datos reales y filtros: registros, casos distintos, pendientes, revisiones vencidas según una fecha programada y resultados disponibles. No equiparar esos recuentos a infección del cultivo.
- Parte pública: inicio, acerca del proyecto, guía de uso y contacto con canal real.
- Uso en un entorno compartido: despliegue seguro, gestión de configuración, acceso a fotografías y respaldo/restauración coordinados de MongoDB y archivos. MongoDB Atlas se evalúa si existe una necesidad de servicio administrado; no es requisito ni solución automática para almacenar fotografías.

Se considera terminada con el recorrido completo de registro a revisión y cierre, permisos y auditoría efectivos, pruebas de los contratos y comprobación con usuarios representativos. Se documentan tiempos de las tareas, registros incompletos, recuperación de antecedentes y problemas de uso. Las metas y el protocolo se fijan antes de evaluar; no se anuncian mejoras todavía no medidas.

## Etapa D — Primera versión móvil conectada

Después de estabilizar contratos y el flujo web, adaptar a Android con Ionic Angular y Capacitor: acceso, selección de parcela y unidad, cámara/galería, registro, historial y seguimiento autorizado.

Se comparte el backend y el modelo de permisos; se adaptan componentes y navegación. El backend y el modelo visual siguen en el servidor. Fuera de la red local se necesita una API accesible mediante una configuración segura; `localhost` en el teléfono no identifica la computadora de desarrollo.

Se considera terminada con pruebas en un dispositivo Android real: permisos de cámara, envío correcto, pérdida de conexión, reintento sin duplicar registros y acceso consistente a la evidencia. Las observaciones solo se anuncian guardadas cuando el servidor confirma la persistencia.

## Ampliaciones posteriores por especificar

Captura offline y sincronización con conflictos e idempotencia; inferencia en el teléfono sin internet; iOS; varias mazorcas por fotografía; segmentación y severidad; otras enfermedades; estudios de incidencia con muestreo y denominadores adecuados. Ninguna está comprometida en la primera web completa ni en el primer Android conectado.

## Responsabilidades técnicas del equipo

Se conserva la distribución de referencia: **Gustavo**, visión y datos; **Vladimir**, backend y persistencia; **José**, frontend. Esto no asigna automáticamente nuevas tareas ni atribuye entregas o revisiones todavía no realizadas.

- Gustavo documenta datos, particiones, entrenamiento, evaluación, clases, versiones y contrato del análisis.
- Vladimir coordina contratos HTTP, autorización, persistencia, auditoría, índices, migraciones y recuperación de datos.
- José coordina pantallas, navegación, accesibilidad, estados de error, visualización fiel de resultados y adaptación móvil.
- Los tres revisan el flujo, acuerdan los contratos entre módulos y validan integraciones. Las tareas se toman y se asignan explícitamente en issues reales; no se sustituye la revisión de otro integrante.

## Acuerdo operativo propuesto

Organizar tareas verificables en Pendiente, En desarrollo, En revisión y Terminado. Como política inicial propuesta, una tarea activa por integrante y hasta tres entre desarrollo y revisión; revisiones y bloqueos se atienden antes de iniciar más trabajo. La propuesta no afirma que ya exista un tablero Kanban ni métricas históricas de su uso.

Cada tarea necesita alcance, responsable, criterios de aceptación y dependencias. Cada cambio explica qué quedó implementado, cómo se comprobó y qué sigue pendiente. Los cambios normales se revisan mediante PR según [CONTRIBUTING.md](../CONTRIBUTING.md). Esta actualización documental se publica directamente en `main` por petición expresa de Gustavo; esa excepción no constituye una aprobación ni una regla para cambios funcionales posteriores.
