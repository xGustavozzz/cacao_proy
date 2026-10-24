# Pantallas de observaciones (frontend)

## Objetivo

Como integrante del equipo quiero registrar fotografías de mazorcas y consultar el historial de observaciones desde Angular, para ver sus metadatos y el estado `pendiente_modelo` mientras no existe un modelo de visión entrenado.

## Alcance de este avance

- Modelos TypeScript del contrato común: `Parcela`, `Observacion`, `ResultadoVision` y la respuesta paginada, con los nombres de campo exactos del contrato.
- Servicios pequeños de HTTP para `GET /api/parcelas` y `GET/POST /api/observaciones` usando rutas relativas `/api` y el proxy existente.
- Páginas standalone con formularios reactivos:
  - Inicio `/`: conserva la comprobación de `/api/health`, añade navegación a las páginas del avance y aclara que las parcelas son simuladas.
  - Historial `/observaciones`: consumo de `GET /api/observaciones` con filtros por parcela y rango de fechas UTC, paginación de 20 registros y estados de carga, fallo con reintento y vacío.
  - Registro `/observaciones/nueva`: selector de parcela, archivo JPEG/PNG de hasta 5 MiB, vista previa y notas de hasta 1000 caracteres; envío con `FormData` usando las claves `imagen`, `parcela_id` y `notas` sin fijar `Content-Type`.
  - Detalle `/observaciones/:id`: muestra fotografía, parcela, fecha, notas, metadata y resultado; con `pendiente_modelo` no dibuja clasificación ni puntuación.

## Criterios de aceptación

1. Las interfaces reflejan el contrato sin renombrar campos: `resultado.estado` solo admite `"pendiente_modelo"` y las propiedades de clasificación son `null`.
2. El historial consume la paginación del servidor (`items`, `total`, `page`, `page_size`) y ordena según la API, sin reordenar solo la página en el navegador.
3. Un rango de fechas invertido muestra validación y no emite la petición; al cambiar filtros vuelve a la página 1.
4. El registro valida tipo JPEG/PNG, 5 MiB y 1000 caracteres antes de enviar; libera las URL de vista previa al cambiar el archivo o destruir la vista y evita envíos duplicados.
5. Tras un `201`, la navegación lleva al detalle del registro devuelto; ante un fallo de la API se conserva el formulario y se muestra el `detail` como texto o como lista de validaciones.
6. El detalle distingue `pendiente_modelo` de un fallo de conexión, y nunca presenta puntuación, categoría o palabras como "sana" o "enferma" cuando los campos son `null`.
7. La ruta estática `/observaciones/nueva` está registrada antes de `/observaciones/:id`.
8. Se conservan `/api/health`, el proxy de Angular y las pruebas existentes; `npm test -- --watch=false` y `npm run build` pasan en `frontend/`.

## Fuera de este avance

Login, usuarios, edición y eliminación de observaciones, reportes, aplicación móvil, microservicios, entrenamiento del modelo y despliegue público.

## Tareas

- [x] Definir modelos TypeScript del contrato (`frontend/src/app/models/`).
- [x] Crear servicios `parcelas` y `observaciones` con rutas relativas `/api`.
- [x] Implementar página de historial con filtros, paginación y estados.
- [x] Implementar página de registro con validación y envío `FormData`.
- [x] Implementar página de detalle con manejo de `pendiente_modelo`.
- [x] Agregar navegación y aviso de proyecto académico en el inicio.
- [x] Escribir pruebas de comportamiento con `HttpTestingController` (servicios, utilidades y páginas).
- [x] Documentar ejecución y límites en `docs/frontend-avance-inicial.md`.
