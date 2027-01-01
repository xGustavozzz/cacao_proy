# Hoja de ruta compartida

Actualización de estado: **30 de diciembre de 2026**. Dirección: [visión y alcance](vision-y-alcance.md). Esta hoja organiza dependencias y entregas; no fija fechas ni declara trabajo terminado sin evidencia. Esta actualización documental refleja el estado integrado en `main`; no añade implementación.

## Estado comprobado al actualizar esta documentación

Base actual: `main` contiene los PR #8, #9, #11, #13, #15, #17 y #19 citados en
esta hoja y las entregas de geovisor y Android con Capacitor descritas en
[`specs/015-geovisor/`](../specs/015-geovisor/contrato-api.md) y
[`specs/014-movil-android-capacitor/spec.md`](../specs/014-movil-android-capacitor/spec.md).
Esta actualización registra lo comprobado al 30 de diciembre; no cambia API,
Angular, MongoDB ni activa el clasificador.

- Hay Angular, FastAPI, MongoDB local, CI y preparación real de imágenes JPEG/PNG.
- Se pueden registrar y consultar observaciones, abrir detalle y recuperar la fotografía. El historial tiene filtros por parcela y fecha y paginación.
- La base inicial tiene `parcelas` y `observaciones`; la inicialización utiliza tres parcelas demostrativas marcadas como simuladas.
- La fotografía original se guarda en disco y MongoDB conserva datos y referencias. Git no comparte las fotos ni las bases locales.
- La visión prepara la imagen y devuelve `pendiente_modelo`, con categoría, puntuación y versión nulas por defecto. El baseline entrenado y evaluado no se integró en la aplicación.
- Autenticación, roles y CSRF, gestión de fincas/parcelas, casos, revisiones humanas, dashboard, auditoría y geovisor ya tienen una primera implementación web integrada en `main`. Siguen pendientes validación con usuarios, endurecimiento para despliegue y el flujo visual real.
- La landing y las páginas públicas están integradas en `main`, con transiciones adaptadas a móvil.
- CocoaMoniliaDataSet se descargó, verificó y auditó por completo; se generaron manifiesto propio de grupos/splits, recortes y un baseline entrenado y evaluado. Por decisión del equipo no se integra en la aplicación; queda la revisión agronómica de los falsos negativos `m1`→`h0`. Ver [preparación del clasificador](preparacion-clasificador.md), [visión](../vision/README.md) y [decisión](entrenamiento-moniliasis.md).
- El proyecto Android con Capacitor (`frontend/android/`, `capacitor.config.ts`, [specs/014](../specs/014-movil-android-capacitor/spec.md)) está implementado en `main`; siguen pendientes las pruebas en dispositivo físico y la decisión sobre la sesión móvil. Ver [versión móvil Android](version-movil-android.md).

Los avances fechados describen su propia revisión. Si una función se implementa después, actualizar este estado con el commit o PR y la evidencia correspondiente.

## Etapa A — Base de gestión y trazabilidad

Implementación web del 2 de noviembre de 2026, ya integrada en `main`:
[plataforma por roles](plataforma-web.md), [acceso/gestión](acceso-y-gestion.md) y
[seguimiento](seguimiento-web.md). Las guías conservan el relato de las ramas
dependientes en que se entregó; la evaluación con usuarios reales sigue pendiente.

Trabajo propuesto:

1. Validar el flujo con productor y técnico: datos necesarios, responsabilidades, revisión, identidad física y cierre de seguimiento.
2. Especificar e implementar autenticación, cuentas, asignaciones y permisos del backend.
3. Gestionar fincas y parcelas, conservando la separación de datos demostrativos y reales.
4. Definir identidad de planta y, cuando corresponda, de mazorca, antes de enlazar observaciones como si fueran la misma unidad.
5. Introducir auditoría con las primeras operaciones autenticadas y conservar autores y fechas.

Se considera terminada cuando se pueda demostrar que cada usuario solo consulta o modifica lo autorizado, incluidas fotografías y acceso por identificador; que los registros anteriores se conservan bajo una política explícita; y que las acciones relevantes quedan auditadas. La matriz de permisos, la migración de datos y las pruebas de accesos permitidos y denegados forman parte de la entrega.

Estado: la autenticación, la gestión autorizada y la auditoría están implementadas y probadas en `main`; la identidad física de planta y mazorca y la validación con usuarios reales siguen pendientes.

## Etapa B — Modelo visual evaluado

Avance documentado en [preparación del clasificador](preparacion-clasificador.md)
y [visión](../vision/README.md): ZIP verificado, originales/COCO extraídos, fuga
entre particiones confirmada, auditoría completa, manifiesto de grupos/splits,
recortes y baseline EfficientNet-B0 entrenado y evaluado. La integración no se
realizó por [decisión del equipo](entrenamiento-moniliasis.md); esta etapa
continúa abierta en lo que respecta a revisión agronómica y modelo activable.

Puede avanzar en paralelo con la definición de gestión; su integración depende del contrato acordado con backend y frontend.

1. Auditar procedencia, licencia, anotaciones y duplicados de CocoaMoniliaDataSet y registrar un manifiesto de datos.
2. Definir grupos y particiones antes de producir recortes y aumentos. Todos los derivados de una foto y los grupos identificados de la misma unidad permanecen en una sola partición.
3. Adaptar la tarea a una mazorca por análisis. Verificar las anotaciones por objeto; no deducir todas las etiquetas del nombre de una carpeta.
4. Comparar EfficientNet-B0 y una variante de MobileNetV3 que se documente explícitamente, con condiciones de evaluación compartidas. DINOv2 es un experimento adicional si aporta valor y hay recursos.
5. Evaluar errores por clase y etapa visual, datos desconocidos, criterios de abstención y tiempos de inferencia en el equipo de destino. El conjunto de prueba no se usa para seleccionar el modelo, los umbrales o los hiperparámetros.
6. Versionar el checkpoint mediante un mecanismo adecuado para archivos grandes, las transformaciones, clases, configuración y ficha de límites. No guardar datasets ni pesos grandes en Git ordinario.
7. Integrar el resultado real y los errores de disponibilidad, conservando compatibilidad y distinguiendo puntuación del modelo de precisión medida o probabilidad calibrada.

Se considera terminada con datos auditados, entrenamiento reproducible, test independiente documentado, comportamiento definido para entradas no aptas o inconclusas y flujo real de registro e inferencia. No se exige una cifra de precisión inventada: los objetivos se acuerdan antes de seleccionar el modelo y los resultados se reportan aunque sean insuficientes. Una evaluación interna no demuestra funcionamiento en las fincas de Ecuador; se necesita evidencia local para esa afirmación.

Estado: auditoría, curación, particiones propias y evaluación del primer baseline están ejecutadas según [vision/README.md](../vision/README.md); la integración sigue sin realizarse y la revisión de recuadros/EXIF a escala completa y el criterio agronómico continúan pendientes.

## Etapa C — Plataforma web completa

Depende de A para responsabilidades y acceso, y de B para mostrar clasificaciones reales. Se puede desarrollar la revisión humana antes del modelo, mostrando honestamente su ausencia. Casos, revisión humana, dashboard, landing y páginas públicas ya tienen una primera implementación en `main`; siguen el despliegue seguro, la comprobación con usuarios representativos y la integración del modelo de la etapa B.

- Casos, asignación, revisión humana, próxima revisión y cierre motivado; estados y transiciones acordados.
- Observaciones sucesivas de una unidad identificada; predicción y valoración humana separadas.
- Dashboard con datos reales y filtros: registros, casos distintos, pendientes, revisiones vencidas según una fecha programada y resultados disponibles. No equiparar esos recuentos a infección del cultivo.
- Parte pública: inicio, acerca del proyecto, guía de uso y contacto con canal real.
- Uso en un entorno compartido: despliegue seguro, gestión de configuración, acceso a fotografías y respaldo/restauración coordinados de MongoDB y archivos. MongoDB Atlas se evalúa si existe una necesidad de servicio administrado; no es requisito ni solución automática para almacenar fotografías.

Se considera terminada con el recorrido completo de registro a revisión y cierre, permisos y auditoría efectivos, pruebas de los contratos y comprobación con usuarios representativos. Se documentan tiempos de las tareas, registros incompletos, recuperación de antecedentes y problemas de uso. Las metas y el protocolo se fijan antes de evaluar; no se anuncian mejoras todavía no medidas.

## Etapa D — Primera versión móvil conectada

Después de estabilizar contratos y el flujo web, adaptar a Android con Capacitor: acceso, selección de parcela y unidad, cámara/galería, registro, historial y seguimiento autorizado. La base de esta etapa (CORS para orígenes Capacitor, `capacitor.config.ts`, `frontend/android/` y `@capacitor/camera`) está implementada en `main` ([specs/014](../specs/014-movil-android-capacitor/spec.md), [versión móvil Android](version-movil-android.md)); siguen pendientes las pruebas en dispositivo Android físico y la decisión sobre la sesión móvil.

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

Cada tarea necesita alcance, responsable, criterios de aceptación y dependencias. Cada cambio explica qué quedó implementado, cómo se comprobó y qué sigue pendiente. Los cambios normales se revisan mediante PR según [CONTRIBUTING.md](../CONTRIBUTING.md). La actualización documental de noviembre se publicó directamente en `main` por petición expresa de Gustavo; esa excepción no constituye una aprobación ni una regla para cambios funcionales posteriores.
