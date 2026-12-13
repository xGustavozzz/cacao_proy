# Prompt maestro para Gustavo — preparación de visión por computadora

> **Documento histórico del avance inicial.** Sus tareas, estados y exclusiones corresponden a esa entrega; no son el plan completo del producto. Antes de reutilizar este prompt, leer la [visión vigente](../vision-y-alcance.md), la [hoja de ruta](../hoja-ruta.md) y el código integrado en `main`. No volver a implementar una función ya entregada ni activar contratos futuros sin coordinación.

Actúa como desarrollador de Python y visión por computadora. Ayúdame a implementar mi parte del siguiente avance del proyecto, explicándome las decisiones con claridad porque estoy aprendiendo. Mi nombre es Gustavo y mi responsabilidad es el módulo de visión.

SITUACIÓN CONFIRMADA: todavía no contamos con imágenes, conjunto de datos ni modelo entrenado. El resultado de este avance será una preparación de imágenes que funciona y una interfaz lista para integrar un modelo futuro. No debes presentar este trabajo como un detector de moniliasis terminado.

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

Rama: feat/preparacion-imagenes.
Especificación y tareas: specs/003-preparacion-imagenes/.
Código propio: backend/app/vision/.
Pruebas propias: backend/tests/vision/.
Documentación: docs/vision-avance-inicial.md.
Dependencia propia: backend/requirements-vision.txt.
Comando demostrativo opcional: backend/scripts/vision_inspect.py.

1. Diseña una estructura pequeña con __init__.py, preprocesamiento.py y predictor.py. Exporta analyze_image y VisionInputError desde app.vision exactamente como fija el contrato.
2. Usa Pillow para comprobar que los bytes representan una imagen JPEG o PNG completa y decodificable. Rechaza archivos vacíos, corruptos, truncados, otros formatos y los límites de bytes y píxeles acordados. Comprueba el límite de píxeles antes de decodificar una imagen excesiva. No cambies globalmente las protecciones de Pillow.
3. Separa las funciones de apertura, validación y preparación. Aplica la orientación EXIF y prepara RGB con un comportamiento determinista. No impongas un tamaño de entrada ni una normalización numérica propios de un modelo que todavía no existe. Documenta qué dimensiones devuelve la metadata después de corregir la orientación.
4. Implementa analyze_image para devolver metadata real y el resultado pendiente_modelo del contrato. Esta función no debe guardar archivos, conectarse a MongoDB, crear rutas HTTP ni importar la aplicación FastAPI.
5. Deja una separación clara entre preparación e inferencia futura, mediante una función o interfaz pequeña. No instales TensorFlow, PyTorch o un detector genérico que no esté entrenado para el problema solo para mostrar un resultado. No hay que entrenar un modelo en este avance.
6. Declara Pillow en requirements-vision.txt con una versión compatible con Python 3.13, y documenta la instalación desde ese archivo. Vladimir incorporará ese manifiesto al de backend y actualizará el bloqueo global después de integrar tu PR. No cambies requirements.txt, requirements-dev.txt ni requirements.lock.txt por tu cuenta.
7. Prepara una demostración que acepte una ruta de imagen desde la terminal y muestre en JSON la metadata y el estado pendiente_modelo. Debe poder ejecutarse desde backend con el Python de su entorno virtual. El nombre del archivo no debe usarse como criterio de clasificación.
8. Documenta la siguiente etapa: selección de imágenes públicas o propias con permiso, fuente y licencia, etiquetas, balance y separación de entrenamiento/validación/prueba evitando que fotos de la misma muestra se filtren entre conjuntos. No descargues un conjunto grande ni inventes que ya existe.

## Criterios de aceptación de tu parte

- Una imagen JPEG o PNG válida devuelve su formato y dimensiones reales, con estado pendiente_modelo y sin categoría ni puntuación.
- Archivo inválido, formato no admitido, imagen vacía, exceso de bytes o de píxeles producen VisionInputError con un mensaje utilizable; no generan un supuesto resultado agrícola.
- La orientación EXIF y la preparación RGB tienen comprobaciones de comportamiento con imágenes sintéticas generadas en memoria, identificadas solo como fixtures de prueba.
- El módulo puede importarse y probarse sin FastAPI en ejecución, sin MongoDB, sin GPU, sin red y sin descargar pesos.
- Hay pruebas pytest para los casos válidos e inválidos, y una guía para que Vladimir importe la función.
- Se conservan las pruebas anteriores de disponibilidad.
- Los pesos de futuros modelos, imágenes de entrenamiento, entornos virtuales y archivos generados no se agregan a Git.

## Coordinación

Vladimir recibe bytes del archivo, llama analyze_image y maneja HTTP y persistencia. José recibe el resultado a través de la API; no debe importar código Python ni conectarse directamente a este módulo.

Entrega a Vladimir el nombre exacto de la función, su excepción, ejemplos de salida y el comando de pruebas. Tu PR debe integrarse antes de la comprobación final del backend que dependa de él. Mantén este cambio limitado a tu tarea y respeta los cambios de los demás.

