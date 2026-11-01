# Visión y alcance de Cacao Observa

Referencia compartida del equipo, actualizada el **31 de octubre de 2026**. Este documento recoge el contexto y la dirección acordados por Gustavo. Define el producto que se quiere construir; no certifica que todas sus funciones ya estén implementadas. El estado del código y las etapas se detallan en la [hoja de ruta](hoja-ruta.md).

## Problema que queremos abordar

La moniliasis es una enfermedad de las mazorcas del cacao causada por el hongo *Moniliophthora roreri*. Las esporas pueden dispersarse entre frutos y la infección puede avanzar antes de presentar señales externas. Las fotografías permiten observar señales visibles; no permiten descartar una infección interna ni confirmar por sí solas un diagnóstico. Fuentes: [ICA, monilia](https://www.ica.gov.co/areas/agricola/direccion-tecnica-de-sanidad-vegetal/proteccion-fitosanitaria-en-cacao/desplegable/monilia) y [Organización Internacional del Cacao](https://www.icco.org/pests-diseases/).

El problema de trabajo es la dificultad para organizar y dar seguimiento trazable a observaciones de posibles síntomas por parcela, vinculando evidencia fotográfica, valoración técnica y revisiones posteriores. Cuando las fotos y las anotaciones quedan dispersas, puede resultar difícil recuperar antecedentes y reconocer qué revisiones siguen pendientes.

**Esta última dificultad es una hipótesis del contexto de uso que falta contrastar con productores y técnicos.** No se han demostrado todavía pérdidas económicas atribuibles a ella, reducción de tiempos ni mejoras sanitarias causadas por el software.

Pregunta que guía el proyecto: **¿cómo facilitar el registro, la revisión y el seguimiento de posibles síntomas de moniliasis en mazorcas de cacao, conservando la trazabilidad de cada observación y apoyando la priorización de revisiones en campo?**

## Objetivo y aporte esperado

Desarrollar un sistema de apoyo al monitoreo visual del cacao que permita registrar observaciones contextualizadas, obtener una clasificación orientativa cuando exista un modelo validado y organizar su revisión y seguimiento por personas responsables.

El aporte esperado es convertir fotografías y notas en un historial recuperable: qué se observó, en qué parcela, cuándo, qué sugirió el modelo, qué valoró el técnico y qué seguimiento se realizó. La utilidad deberá medirse con tareas reales, usuarios y fotografías independientes del entrenamiento.

## Usuarios y responsabilidades dentro del producto

Roles propuestos para la etapa web completa; **todavía no existen cuentas ni autorización por roles**:

- **Productor:** registra observaciones y consulta la información de las fincas o parcelas a las que tenga acceso; aporta nuevas evidencias al seguimiento.
- **Técnico:** revisa los casos asignados o autorizados, registra su valoración, solicita información adicional, programa revisiones y documenta el cierre.
- **Administrador:** administra cuentas, asignaciones y catálogos autorizados, y consulta auditoría. Ser administrador no lo convierte automáticamente en validador agronómico ni autoriza a reescribir valoraciones ajenas.

Los permisos se comprobarán en el backend para cada recurso y fotografía. Ocultar un botón en Angular no equivale a impedir el acceso. La matriz exacta de permisos se definirá antes de implementar autenticación.

## Recorrido funcional que se quiere completar

1. El productor identifica la parcela y la unidad observada, toma una fotografía de **una mazorca bien encuadrada** y añade notas.
2. Se conservan el archivo original, la fecha de registro del servidor, el autor y el contexto. Una fecha de captura declarada se distinguirá de la fecha de registro y de cualquier dato EXIF no verificado.
3. El modelo, cuando esté validado e integrado, genera una clasificación orientativa con su versión. Un resultado inconcluso expresa abstención; un fallo técnico no se presenta como clasificación ni como registro guardado correctamente.
4. La observación puede incorporarse a un caso de seguimiento de la misma unidad. El resultado automático no confirma una enfermedad ni cierra un caso por sí solo.
5. El técnico registra una valoración humana separada del resultado del modelo y documenta la siguiente revisión o la información requerida.
6. Nuevas observaciones se agregan al mismo seguimiento únicamente cuando se puede identificar la misma unidad. Se conserva el historial, sin sustituir la foto ni la valoración anterior.
7. El responsable cierra el seguimiento indicando motivo, fecha y autor. **Cerrar un caso no significa automáticamente que la mazorca esté sana o que se haya curado.**

Una parcela identifica una zona del terreno, no una mazorca particular. Para seguir una planta se necesita un código estable de planta; para seguir uno de sus frutos se necesita también identificar ese fruto. Si esa identidad no puede establecerse, la observación queda contextualizada por parcela, sin atribuirla automáticamente a un caso anterior. La forma de identificación física se validará en campo antes de prometer trazabilidad por fruto.

## Alcance de la primera versión web completa

- Gestión de cuentas, acceso y roles, con asignación de fincas o parcelas.
- Gestión de fincas y parcelas reales, manteniendo identificados los escenarios demostrativos.
- Registro, historial y detalle de observaciones con fotografías y notas.
- Clasificación visual de posibles síntomas de **moniliasis**, con límites y evaluación documentados.
- Casos, valoraciones humanas y seguimiento de una unidad identificada.
- Dashboard de actividad, casos pendientes, revisiones y resultados efectivamente disponibles.
- Auditoría de acciones relevantes y cambios autorizados, protegida contra modificación desde las operaciones ordinarias de usuario.
- Parte pública con inicio, acerca del proyecto, guía de uso y contacto. El contenido y el canal de contacto serán reales; un formulario no debe afirmar que envió un mensaje si no existe ese servicio.

El dashboard mostrará recuentos de registros o casos y denominadores explícitos. Varias fotografías de una misma mazorca no son varias mazorcas enfermas. El número de fotos sospechosas **no demuestra incidencia, prevalencia ni porcentaje de superficie afectada**. Los estados pendientes, inconclusos, predicciones y valoraciones humanas se distinguirán.

## Etapa siguiente: aplicación móvil

La dirección técnica inicial del clasificador es aprendizaje supervisado mediante transferencia de aprendizaje, con PyTorch como biblioteca candidata en el backend Python. Entrenar y usar el modelo son operaciones distintas: se guarda un artefacto entrenado y se carga para inferir, sin volver a entrenar por cada fotografía. Ejecutarlo en infraestructura propia evita una tarifa de API por imagen; entrenamiento, equipo, electricidad y alojamiento pueden tener costos. Usar AWS para inferencia no es una condición del proyecto y la elección final depende de las mediciones y del entorno de despliegue.

Después de estabilizar el flujo web se preparará una versión inicial para **Android con Ionic Angular y Capacitor**, adaptando navegación, captura y experiencia de campo. Se reutilizarán el contrato de la API, los tipos y servicios que resulten compartibles; no se asume que todas las pantallas web se puedan trasladar sin adaptación. Referencias: [Ionic Angular](https://ionicframework.com/docs/angular/overview) y [cámara de Capacitor](https://capacitorjs.com/docs/apis/camera).

La primera versión móvil trabajará conectada al mismo backend FastAPI y MongoDB. El análisis se ejecutará en el servidor; no se conectará el teléfono directamente a MongoDB ni se empaquetará el backend Python como parte de la interfaz. Para uso fuera de la red local se necesitará un backend accesible con comunicación segura y autenticación.

Captura sin conexión y sincronización posterior, inferencia íntegra en el teléfono e iOS son ampliaciones posteriores por especificar. Capturar una foto sin internet no implica que el modelo pueda analizarla sin internet.

## Límites expresos de esta versión

No incluye diagnóstico definitivo, prescripción automática de tratamientos, garantía de detección antes de síntomas visibles, clasificación de cualquier enfermedad del cacao, detección de varias mazorcas en una misma imagen, segmentación o severidad de lesiones, estimación de infección de toda la parcela, inferencia móvil sin conexión ni división en microservicios.

Ampliar estos límites requiere una especificación propia, datos y validación adecuados y una revisión de impacto en backend, frontend y persistencia. Las fotos ilustrativas de la landing y los datos sintéticos de las pruebas no son muestras de entrenamiento ni evidencia de eficacia agrícola.

## Glosario común

- **Finca:** unidad de gestión que puede contener varias parcelas.
- **Parcela:** zona identificada dentro de una finca; no es una categoría del modelo.
- **Planta / mazorca:** unidades físicas diferentes; identificar una planta no distingue todos sus frutos.
- **Observación:** fotografía y datos de una visita o registro puntual.
- **Análisis automático:** salida de una versión concreta del modelo para una imagen; no equivale a valoración humana.
- **Clasificación supervisada:** aprendizaje a partir de imágenes con etiquetas revisadas. EfficientNet-B0 y MobileNetV3 son arquitecturas de redes neuronales convolucionales candidatas, no modelos que ya reconozcan moniliasis sin adaptación.
- **Transferencia de aprendizaje:** adaptación de características de un modelo preentrenado a las categorías del proyecto. PyTorch sería la biblioteca de ejecución, no el nombre de la arquitectura.
- **Caso:** agrupación de observaciones y revisiones de una unidad identificada a la que se da seguimiento.
- **Revisión:** valoración registrada por una persona autorizada, con autor y fecha.
- **Inconcluso:** decisión de no emitir una clasificación suficientemente sustentada bajo criterios evaluados; no es sinónimo de otra enfermedad.
- **Sin síntomas visibles:** descripción limitada a la evidencia visual disponible; no certifica ausencia de infección.
- **Auditoría:** trazabilidad técnica de acciones y cambios; complementa el historial de seguimiento, no lo sustituye.

## Decisiones pendientes y criterio para modificarlas

Falta validar el contexto con usuarios, acordar permisos, identificar físicamente plantas y frutos, definir el canal de contacto, auditar el dataset, medir el hardware y fijar objetivos de evaluación y despliegue. EfficientNet-B0 y MobileNetV3 son candidatos de comparación; no hay un modelo final elegido ni entrenado. DINOv2 queda como alternativa experimental, sujeta a recursos y evaluación.

Los cambios de alcance se registrarán con fecha, motivo, responsable de la propuesta y documentos afectados. Las especificaciones del primer parcial permanecen como historial de sus entregas: sus exclusiones no son prohibiciones permanentes para las etapas posteriores. Consultar la [guía de documentación](README.md), la [hoja de ruta](hoja-ruta.md) y el [modelo de dominio propuesto](modelo-dominio-propuesto.md) antes de planificar una nueva tarea.
