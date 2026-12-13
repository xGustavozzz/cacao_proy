# Prompt maestro para José — pantallas Angular del avance inicial

> **Documento histórico del avance inicial.** Sus tareas, estados y exclusiones corresponden a esa entrega; no son el plan completo del producto. Antes de reutilizar este prompt, leer la [visión vigente](../vision-y-alcance.md), la [hoja de ruta](../hoja-ruta.md) y el código integrado en `main`. No volver a implementar una función ya entregada ni activar contratos futuros sin coordinación.

Actúa como desarrollador de Angular y TypeScript. Ayúdame a implementar mi parte del siguiente avance del proyecto, explicándome la estructura y cómo probarla. Mi nombre es José y soy responsable del frontend.

SITUACIÓN CONFIRMADA: el proyecto usa Angular 21 y el backend será FastAPI. No tenemos un modelo entrenado de moniliasis. Las pantallas deben permitir registrar y consultar fotografías y mostrar con claridad el estado pendiente_modelo. Los registros de la aplicación provendrán de la API real cuando esté disponible.

## Contexto y reglas comunes

Trabaja en el repositorio https://github.com/xGustavozzz/cacao_proy. Es un proyecto académico de observaciones de posibles síntomas de moniliasis en mazorcas de cacao. El avance actual contiene Angular 21, FastAPI en Python 3.13, PyMongo, configuración de MongoDB 8.0 con Docker y pruebas de disponibilidad. Todavía no hay registro de observaciones ni un modelo de visión integrado.

El equipo es Gustavo (visión), Vladimir (backend y base de datos) y José (frontend). La visión será un módulo Python dentro de backend/app/vision; no tendrá servidor ni repositorio propio en este avance.

Antes de editar:
- Lee AGENTS.md si existe, README.md, CONTRIBUTING.md y docs/arquitectura.md. Comprueba git status y conserva los cambios ajenos.
- Verifica que la base inicial del PR #1 esté integrada en main. Parte de main actualizado que ya contenga frontend, backend y CI; si esa base aún no está disponible, informa del bloqueo concreto y no suplantes la revisión ni fusiones el PR de otra persona.
- Escribe una especificación breve con criterios de aceptación y tareas dentro de la carpeta specs indicada para tu responsabilidad. Este es un nuevo avance, no cambies el alcance histórico de specs/001-inicializacion.
- Usa una rama temporal para tu tarea. No crees ramas permanentes llamadas frontend, backend o vision.
- Conserva /api/health, /api/health/database, la configuración de proxy de Angular y las comprobaciones existentes.
- Desarrolla solo el alcance inicial. Quedan fuera login, usuarios, edición y eliminación de observaciones, reportes, aplicación móvil, microservicios, entrenamiento completo y despliegue público.
- Identifica las parcelas como simuladas. No inventes detecciones, métricas, precisión ni uso de herramientas. Una prueba con dobles no equivale a una validación con un modelo real.
- No cambies nombres de campos ni rutas del siguiente contrato por tu cuenta. Explica cualquier incompatibilidad antes de implementar una alternativa.

## Contrato común propuesto para este avance

Todo lo siguiente es trabajo pendiente de implementación, no funcionalidades ya disponibles.

### Interfaz de visión

Gustavo expondrá desde app.vision:
- analyze_image(image_bytes: bytes) -> dict
- VisionInputError, una excepción de validación derivada de ValueError.

La función no dependerá de FastAPI, MongoDB, rutas del disco ni conexiones externas. Devolverá únicamente estas dos claves:

{
  "imagen": {"formato": "jpeg", "ancho": 1280, "alto": 720},
  "resultado": {
    "estado": "pendiente_modelo",
    "categoria": null,
    "puntuacion": null,
    "modelo_version": null,
    "mensaje": "Imagen validada. Modelo de detección pendiente de integrar.",
    "orientativo": true
  }
}

Los valores de ancho y alto serán reales, y formato será "jpeg" o "png". Sin un modelo validado y disponible, el único estado implementado será "pendiente_modelo"; las tres propiedades de clasificación permanecerán null. No uses colores de la imagen como supuesto diagnóstico.

Para una integración futura, el contrato reserva estado "completado", categoria entre "posible_moniliasis", "sin_sintomas_visibles" y "no_concluyente", puntuacion entre 0 y 1 y modelo_version no vacío. No actives ese estado sin un modelo real, su procedencia y un mapeo documentado de sus clases. Una puntuación del modelo no demuestra por sí sola precisión ni una probabilidad calibrada.

Las imágenes admitidas son JPEG y PNG reales, de hasta 5 MiB (5 * 1024 * 1024 bytes) y hasta 20 millones de píxeles. El procesamiento comprobará el contenido del archivo; una extensión o un MIME declarados no bastan.

### API HTTP de Vladimir

1. GET /api/parcelas
Respuesta 200: {"items": [{"id": "<ObjectId como cadena>", "codigo": "PAR-001", "nombre": "Parcela demostrativa 1", "ubicacion": "Escenario simulado", "simulada": true}]}.

2. POST /api/observaciones
Petición multipart/form-data con imagen (archivo), parcela_id (cadena) y notas (texto opcional, máximo 1000 caracteres). No se envía JSON junto con el archivo y el cliente no fija manualmente Content-Type ni el boundary.
Respuesta 201: una Observacion. La fecha la asigna el servidor en UTC.

3. GET /api/observaciones
Query opcional: parcela_id, fecha_desde y fecha_hasta (fechas YYYY-MM-DD en UTC), page (entero >= 1, por defecto 1), page_size (1 a 100, por defecto 20).
Respuesta 200: {"items": [Observacion], "total": 1, "page": 1, "page_size": 20}.
Orden: fecha descendente y, en empates, id descendente. Las fechas del filtro son inclusivas por día UTC; el fin se implementa como el inicio del día siguiente exclusivo. Un rango invertido devuelve 422.
Sin coincidencias: items vacío y total 0, manteniendo page y page_size.

4. GET /api/observaciones/{id}
Respuesta 200: Observacion; identificador mal formado 422; registro inexistente 404.

5. GET /api/imagenes/{nombre}
Sirve únicamente fotografías registradas desde el directorio de almacenamiento. Los nombres son generados por el servidor, no rutas proporcionadas por el usuario. Archivo inexistente: 404.

Observacion tiene exactamente esta forma pública:
{
  "id": "<ObjectId como cadena>",
  "parcela": {"id": "<ObjectId como cadena>", "codigo": "PAR-001", "nombre": "Parcela demostrativa 1"},
  "fecha": "<fecha y hora ISO 8601 en UTC>",
  "notas": "",
  "imagen_url": "/api/imagenes/<nombre-generado>",
  "imagen": {"formato": "jpeg", "ancho": 1280, "alto": 720},
  "resultado": {
    "estado": "pendiente_modelo",
    "categoria": null,
    "puntuacion": null,
    "modelo_version": null,
    "mensaje": "Imagen validada. Modelo de detección pendiente de integrar.",
    "orientativo": true
  }
}

Errores: 413 por archivo mayor de 5 MiB; 422 por datos o imagen inválidos; 404 por parcela o registro inexistente; 503 por base o componente de análisis no disponible. Usa el campo detail de FastAPI; el frontend debe admitir detail como texto o como lista de validaciones. Una respuesta 201 solo se devuelve si el registro se guardó. Los fallos de infraestructura no deben presentarse como estado pendiente_modelo.

### Almacenamiento

Base local cacao; base de pruebas separada cacao_test. Colecciones iniciales: parcelas y observaciones. MongoDB guarda documentos y referencias al archivo, no el binario de la fotografía ni una imagen en Base64. Los identificadores relacionados se almacenan como ObjectId y se convierten a cadenas al responder; fecha se almacena como fecha BSON en UTC.

Las fotografías se guardan en backend/storage/images, un directorio excluido de Git, con nombres UUID y extensión derivada del contenido validado. La respuesta usa una URL relativa, sin exponer rutas absolutas. Cada integrante tendrá su propia base local; los datos no se comparten mediante Git.

## Forma de entrega común

- Implementa y comprueba tu parte; no te quedes en un plan ni desarrolles las otras responsabilidades para suplirlas.
- Escribe pruebas de comportamiento para tus criterios de aceptación y conserva las existentes. Registra qué ejecutaste, qué pasó y qué no pudiste comprobar.
- Deja documentación breve de ejecución y de los límites del avance.
- Haz commits de cambios reales. Si tienes acceso autorizado a GitHub, publica tu rama y abre un PR contra main, con la especificación, verificación y asistencia de IA declarada. Deja el PR para revisión de otro integrante; no lo apruebes ni fusiones tú mismo.
- No atribuyas commits a otro alumno ni declares uso de Copilot o Spec Kit si no se usaron. Si la asignatura exige demostrar esas herramientas, registra su uso real por separado.
- Al terminar, explica al responsable qué cambió, cómo probarlo y qué depende todavía de los otros módulos.


## Tu tarea concreta

Rama: feat/pantallas-observaciones.
Especificación y tareas: specs/005-pantallas-observaciones/.
Código propio: frontend/.
Documentación: docs/frontend-avance-inicial.md.
No cambies el backend, MongoDB ni app/vision. Conserva los cambios ajenos que encuentres, incluidos ajustes locales de angular.json.

Usa componentes standalone, formularios reactivos y HttpClient conforme a la estructura de Angular 21 ya instalada. No reemplaces Angular por React, no generes otro proyecto y no agregues una librería visual grande para estas pantallas.

## Páginas del avance

1. Inicio, ruta /:
   Conserva la identidad visual inicial y la comprobación de disponibilidad de la API. Añade navegación clara a registrar y consultar observaciones, y explica que se trata de un proyecto académico con parcelas simuladas. No inventes métricas ni totales que el backend no proporcione.

2. Historial, ruta /observaciones:
   Consume GET /api/observaciones y muestra fecha, parcela y estado del resultado. Permite filtrar por parcela y rango de fechas y navegar por páginas de 20 registros. Ordena según la API, no solo los registros de la página en el navegador.
   Incluye estados de carga, fallo con reintento y ausencia de resultados. Para una lista vacía muestra: “No hay observaciones para los filtros seleccionados”.
   Un rango invertido debe mostrar validación sin enviar la consulta. Al cambiar filtros, vuelve a la página 1. Cada elemento permite abrir su detalle.

3. Registro, ruta /observaciones/nueva:
   Carga las parcelas desde la API. Incluye selector de parcela, archivo JPEG/PNG, vista previa y notas de hasta 1000 caracteres.
   Valida los campos y el límite de 5 MiB antes de enviar, manteniendo las validaciones del servidor como autoridad. Libera las URL de vista previa creadas con URL.createObjectURL cuando cambie el archivo o se destruya la vista.
   Envía FormData con las claves exactas imagen, parcela_id y notas. No fijes manualmente Content-Type. Evita envíos duplicados mientras la petición está en curso.
   Ante un 201, navega al detalle del registro devuelto y muestra confirmación. Si falla la API, conserva lo que se pueda del formulario y muestra un mensaje útil.

4. Detalle, ruta /observaciones/:id:
   Consume la observación por id y muestra la fotografía mediante imagen_url, parcela, fecha, notas, metadata y resultado.
   Con pendiente_modelo muestra “Imagen registrada. Modelo de detección pendiente de integrar”. No dibujes una puntuación ni pongas “sana”, “enferma” o un porcentaje cuando los campos sean null.
   Presenta “Resultado orientativo, sujeto a revisión” en el bloque de resultados. Maneja registro inexistente, carga y errores.
   Registra la ruta estática nueva antes de la ruta dinámica :id para evitar que “nueva” se interprete como identificador.

## Integración y organización

- Define interfaces TypeScript para Parcela, Observacion, ResultadoVision y la respuesta paginada exactamente como indica el contrato.
- Centraliza las peticiones en servicios pequeños; no concentres todo en app.ts ni repitas URLs en cada componente.
- Usa rutas relativas /api y el proxy existente. No conectes Angular directamente a MongoDB ni incluyas una cadena de conexión.
- El estado de /api/health solo confirma la disponibilidad del backend; no lo presentes como comprobación de MongoDB.
- Trata fecha como UTC recibida de la API y muestra su zona o conversión local de forma clara. El filtro por día está definido en UTC.
- Maneja detail de errores tanto como texto como lista de validaciones. Distingue un fallo de conexión de una lista vacía.
- Mantén textos en español, etiquetas asociadas a campos, foco visible, navegación por teclado y diseño usable en computadora y celular.
- Antes de la API de Vladimir puedes desarrollar con HttpTestingController y fixtures de pruebas. Los mocks no deben ser el origen de datos de la aplicación entregada ni activarse silenciosamente cuando la API falle.
- Si una dependencia del backend todavía no existe, muestra el estado de error real y documenta qué integración falta. No simules una operación guardada correctamente.

## Pruebas y entrega

Conserva Vitest y la prueba existente de disponibilidad. Agrega pruebas de comportamiento para:
- Carga del historial, estado vacío, fallo y reintento.
- Construcción correcta de filtros y paginación; rango de fechas inválido sin petición.
- Validación del formulario y envío de FormData con sus claves exactas.
- Navegación al detalle después de una creación exitosa y protección contra doble envío.
- Visualización de pendiente_modelo sin clasificación ni puntuación inventadas.
- Detalle inexistente y navegación de las rutas estáticas y dinámicas.

Ejecuta npm test -- --watch=false y npm run build desde frontend. Haz una comprobación manual de las páginas y del flujo real contra la API integrada: crear observación, abrir detalle y encontrarla en el historial. Si el backend aún no está disponible, informa esa limitación sin declarar que la comprobación real pasó.

Documenta el inicio con ng serve desde frontend si el CLI está disponible, o npm.cmd start, y explica que FastAPI debe estar ejecutándose. Entrega capturas de las páginas realmente implementadas solo si puedes producirlas con la aplicación en ejecución. El PR debe permitir a otro integrante revisar y repetir el flujo.

