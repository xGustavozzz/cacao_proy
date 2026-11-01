# Dominio y evolución de los datos

Propuesta del 31 de octubre de 2026 para implementar el [alcance del producto](vision-y-alcance.md). **No es un esquema ya desplegado ni un contrato HTTP aprobado.** Antes de programar cada módulo se acuerdan campos, permisos, transiciones, índices, migración y criterios en `specs/`.

## Base actual que se conserva

MongoDB utiliza `parcelas` y `observaciones`. La observación referencia una parcela mediante `parcela_id`; contiene fecha, notas, metadatos y resultado anidado. La fotografía se conserva en `backend/storage/images`, con referencia en la base. Los identificadores relacionados se almacenan como ObjectId y la API los publica como cadenas; las fechas del servidor se conservan en UTC.

El contrato público actual está en la [guía de API](backend-api-guide.md). No se agregan aquí endpoints ficticios ni se renombra `resultado`, `categoria` o `modelo_version`. El frontend actual solo admite `pendiente_modelo`. Activar resultados reales requiere coordinar esquemas, tipos, pantallas y pruebas de ambos lados.

## Entidades que necesitará el flujo ampliado

- **Usuario:** cuenta, estado y roles; asignaciones que delimitan fincas o parcelas. Las contraseñas requieren un mecanismo seguro de verificación; nunca texto plano ni exposición en respuestas o auditoría.
- **Finca y parcela:** una finca agrupa parcelas; la parcela conserva su identidad, código y condición demostrativa o real. La ubicación no se asume como un polígono o geolocalización exacta si solo se registró una descripción.
- **Unidad observada:** identificador estable de planta y, cuando se siga un fruto, identificador de mazorca. El método físico y su persistencia deben validarse. La coincidencia de parcela, fecha o parecido visual no demuestra que dos fotografías sean del mismo fruto.
- **Observación:** evidencia puntual, autor, fechas diferenciadas y contexto. Puede existir antes de abrir un caso. Los registros históricos carecen de autor autenticado; no se les asignará retrospectivamente una persona sin evidencia.
- **Análisis automático:** clase, puntuación, versión del modelo y fecha de ejecución. Si se reanaliza una imagen, conservar la procedencia y el análisis anterior; no sobrescribir silenciosamente el resultado utilizado en una revisión.
- **Caso de seguimiento:** vincula observaciones de una unidad identificada, responsable, estado y próxima revisión. Un caso no es una predicción y una observación no tiene por qué abrir un caso automáticamente.
- **Revisión humana:** autor, fecha, evidencia revisada, valoración, notas y siguiente paso. Se mantiene separada del análisis automático; una rectificación conserva la historia de la valoración anterior.
- **Evento de auditoría:** actor, acción, entidad, identificador, fecha UTC y cambios pertinentes o referencia a ellos. No incluir secretos, tokens, contraseñas ni archivos completos.
- **Versión de modelo:** metadatos de artefacto, hash, clases, preprocesamiento, procedencia y evaluación. Los pesos y los datasets se conservan mediante almacenamiento/versionado adecuado, fuera de Git ordinario.

Posibles colecciones nuevas son `usuarios`, `fincas`, `casos`, `revisiones`, `auditoria` y `modelos`. **Son candidatas, no un número objetivo de colecciones.** La identidad de planta/mazorca, las asignaciones y los análisis podrán requerir documentos propios o datos anidados según sus consultas, tamaño e historial. Roles sencillos pueden ser atributos del usuario; no obligan por sí solos a una colección `roles`.

## Relaciones y responsabilidad de integridad

Una finca puede tener varias parcelas; una parcela, varias unidades; una unidad, varias observaciones. Un caso relaciona evidencia y revisiones de una unidad. Usuarios y asignaciones determinan el acceso, no la categoría que predice el modelo.

MongoDB permite referencias y documentos anidados. Los objetos pequeños que se leen con una observación pueden mantenerse anidados; los historiales crecientes de casos, revisiones y auditoría necesitan consultas y límites explícitos. No crear arreglos ilimitados de observaciones dentro de una parcela.

Las referencias no son claves foráneas impuestas automáticamente. El backend debe comprobar existencia y autorización, y definir qué ocurre ante cambios o desactivación de cuentas, parcelas y unidades. La política de baja y conservación de evidencia debe impedir referencias huérfanas y pérdida silenciosa de historia. Versionar validadores e índices según las consultas acordadas; no atribuir esos controles al motor si aún no están configurados.

## Estados que no deben confundirse

1. **Ejecución del análisis:** actualmente solo `pendiente_modelo`; clasificación completada, abstención y errores de servicio necesitan un contrato futuro explícito. Los nombres definitivos se acuerdan antes de cambiar código.
2. **Salida visual propuesta:** `sin_sintomas_visibles` o `posible_moniliasis`, con opción de abstenerse. “Otro daño” requiere imágenes y etiquetas propias; no se inventa entrenando una clase llamada “inconcluso”. Se pueden preservar etapas m1/m2/m3 para evaluación sin comprometer su exposición pública.
3. **Valoración humana:** registrada por un técnico; puede coincidir o discrepar del modelo. Sus términos y criterios se acuerdan con el rol técnico, sin convertirla automáticamente en confirmación de laboratorio.
4. **Estado del caso:** propuesta inicial `abierto`, `en_revision`, `en_seguimiento`, `cerrado`. Falta especificar las transiciones, los permisos y motivos de reapertura o cierre. Ninguna transición se activa solo por una puntuación del modelo.

Un caso cerrado conserva su motivo y no equivale a “curado”. Un fallo de infraestructura sigue siendo un error explícito; no se transforma en resultado inconcluso ni en una categoría favorable.

## Métricas y auditoría

Contar por separado fotografías, observaciones, unidades identificadas y casos. Mostrar el período, los filtros y el denominador de cada indicador. Las predicciones incompletas no se contabilizan como “sin síntomas”; una valoración técnica no se mezcla con una predicción para aparentar mayor certeza.

La auditoría se produce desde el backend con el actor autenticado. Los usuarios ordinarios no podrán modificarla mediante la API. Esto no la convierte en inmutable frente al administrador de la base: controles de acceso, conservación, exportación y respaldo deberán definirse según el entorno. Auditoría de cambios, logs técnicos y revisiones de campo tienen propósitos distintos.

## Migración, seguridad y compatibilidad

Cada cambio de datos incluye un plan verificable de migración, índices, valores ausentes y retorno ante fallos. No borrar `cacao`, reemplazar sus observaciones o atribuir autoría para que los registros viejos encajen en el modelo nuevo. Mantener separados los escenarios de demostración y los datos reales.

Las pruebas de integración utilizarán bases y directorios temporales exclusivos. Se comprobarán autorización por identificador, acceso a fotografías, actualizaciones concurrentes relevantes y operaciones repetidas que pudieran duplicar registros.

La base y las fotografías se respaldarán y restaurarán de forma coordinada. Atlas, si se adopta, no migra automáticamente los archivos de imagen. El navegador y la aplicación móvil siempre acceden mediante la API; no reciben credenciales de MongoDB.

Antes de la etapa móvil se acuerdan formatos de fecha, autenticación, tratamiento de errores y versión del contrato. El primer cliente Android requiere conexión. Sincronización offline y conflictos necesitarán una especificación adicional, incluidas identidad de registros, reintentos e idempotencia.
