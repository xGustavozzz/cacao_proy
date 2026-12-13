# Prompt maestro para Vladimir — API y MongoDB del avance inicial

> **Documento histórico del avance inicial.** Sus tareas, estados y exclusiones corresponden a esa entrega; no son el plan completo del producto. Antes de reutilizar este prompt, leer la [visión vigente](../vision-y-alcance.md), la [hoja de ruta](../hoja-ruta.md) y el código integrado en `main`. No volver a implementar una función ya entregada ni activar contratos futuros sin coordinación.

Actúa como desarrollador de backend con FastAPI y MongoDB. Ayúdame a implementar mi parte del siguiente avance del proyecto, explicando con claridad los comandos y las decisiones. Mi nombre es Vladimir y soy responsable de la API, la persistencia y la integración con el módulo de visión de Gustavo.

SITUACIÓN CONFIRMADA: Gustavo todavía no tiene imágenes ni un modelo entrenado. Este avance debe registrar fotografías y sus metadatos de forma real, pero el resultado agrícola será pendiente_modelo. La base de datos y el guardado de archivos sí deben funcionar.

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

Rama: feat/registro-observaciones.
Especificación y tareas: specs/004-registro-observaciones/.
Código propio: backend/app/routers/, schemas/, repositories/ y los servicios de observaciones.
También eres responsable de integrar esos routers en backend/app/main.py, preparar la inicialización de MongoDB, las dependencias generales y las comprobaciones de integración.
No implementes ni sustituyas el algoritmo de app/vision; pertenece a Gustavo. No cambies el frontend.

1. Conserva FastAPI y PyMongo; organiza rutas, esquemas de entrada/salida y acceso a datos en módulos pequeños. Conserva el comportamiento de health y usa la configuración existente. Evita crear un cliente de MongoDB por cada operación; gestiona su ciclo de vida y tiempos de espera.
2. Implementa las cinco rutas del contrato y documenta los esquemas en OpenAPI. Usa UploadFile y Form para el POST multipart. La API genera id y fecha; valida la parcela antes de persistir.
3. Limita la lectura del archivo a 5 MiB más un byte para detectar el exceso, sin confiar solo en Content-Length, extensión o MIME. Llama a analyze_image de Gustavo para comprobar el contenido y preparar los metadatos. No bloquees el event loop con procesamiento síncrono: usa una ruta síncrona adecuada o un threadpool.
4. Guarda la fotografía con UUID y extensión derivada del formato validado en backend/storage/images. Agrega ese directorio a .gitignore. Si falla la inserción de la observación, limpia el archivo que acabas de escribir; no dejes una respuesta de éxito ni un registro parcialmente guardado.
5. Almacena en observaciones: _id, parcela_id, fecha BSON UTC, notas, nombre interno de imagen, metadata de imagen y resultado de visión. Resuelve los datos públicos de parcela para construir la respuesta del contrato. No devuelvas ObjectId sin serializar, rutas absolutas ni credenciales.
6. Implementa el listado con filtros, orden estable, total y paginación. Respeta los días UTC inclusivos y devuelve 422 por rango invertido. Verifica id válido y existencia para los detalles y las parcelas.
7. Sirve imágenes mediante una ruta limitada al almacenamiento del proyecto. Rechaza nombres y rutas arbitrarios y verifica su pertenencia a una observación. Un resultado pendiente_modelo no es un error HTTP: es un registro válido cuyo modelo aún está pendiente.

## La base de datos es tu responsabilidad

- Usa MongoDB del compose.yaml existente. No instales otra base ni cambies a SQL o a un servicio remoto por tu cuenta.
- Crea backend/scripts/init_db.py, ejecutable desde backend, con un comando documentado como python -m scripts.init_db dentro del entorno virtual activado.
- El script conecta a la base configurada, crea parcelas y observaciones, y prepara los índices y validaciones de documentos. Debe poder repetirse sin borrar datos ni duplicar parcelas.
- En parcelas: código único, nombre, ubicación y simulada=true. Carga tres parcelas de demostración con códigos PAR-001, PAR-002 y PAR-003 mediante upsert por código. Son escenarios simulados, no fincas asociadas al proyecto.
- En observaciones: valida los tipos y campos acordados. Prepara índices para consultas por parcela y fecha y para el orden general por fecha; justifica los índices usados. El índice único de código evita duplicar parcelas al repetir el script.
- No cargues observaciones con detecciones inventadas. La colección puede comenzar vacía; el formulario creará los primeros registros.
- La base cacao es de desarrollo; cacao_test es de pruebas. Los tests no deben vaciar la base de desarrollo. Documenta cómo se inicializa cada entorno.
- Git lleva el script, la configuración y los ejemplos sin secretos; Docker conserva los datos en el volumen. Cada compañero inicializa su propia base local.
- Incorpora -r requirements-vision.txt a las dependencias generales después del PR de Gustavo, mantén las dependencias de desarrollo y actualiza requirements.lock.txt de forma reproducible desde un entorno limpio. Comprueba que funcione en Windows y en el CI Linux existente.
- Documenta la ruta de almacenamiento y la configuración de ejemplo sin guardar secretos en Git.

## Pruebas y entrega

Agrega pruebas de POST válido con persistencia y respuesta 201; consulta del mismo registro; archivo inválido y sobredimensionado; parcela inexistente; identificadores inválidos; error de MongoDB con 503; limpieza del archivo ante fallo de guardado; filtros, paginación, orden y rango de fechas; y repetición idempotente de init_db.

Usa dobles para las pruebas unitarias y ejecuta también una integración real contra MongoDB temporal en CI. Conserva la separación con cacao de desarrollo. Para las pruebas de integración, usa imágenes sintéticas y la preparación real de Gustavo, cuyo resultado seguirá pendiente_modelo.

Si el módulo de Gustavo aún no está integrado, desarrolla los esquemas y pruebas del servicio mediante una interfaz inyectable; usa los dobles solo en tests. La integración final requiere importar y probar su módulo real. No implementes silenciosamente otra versión de visión ni devuelvas éxito ante una dependencia ausente.

La guía final debe permitir: iniciar MongoDB, instalar dependencias, ejecutar init_db, arrancar FastAPI, enviar una imagen desde /docs y consultar el registro guardado. Publica ejemplos de peticiones y respuestas para José.

Revisa el estado de las dependencias entre PR: primero preparación de imágenes, luego integración final del backend, y por último la comprobación de las pantallas contra esta API. El frontend puede avanzar antes con pruebas HTTP simuladas que respeten el contrato.

