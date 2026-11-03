# Acceso, gestión territorial y auditoría — etapa A

Solicitud de Gustavo, 2 de noviembre de 2026. Área backend: Vladimir; implementación
asistida por Codex y commit con su identidad de Git como coautor. Móvil queda al
final del flujo web. Rama `codex/backend-acceso-gestion`, base `main`.

## Contrato de esta entrega

- Sesión opaca en cookie HttpOnly/SameSite=Lax, expira en ocho horas; solo hash del
  token en MongoDB. CSRF sincronizado requerido en operaciones autenticadas de escritura.
- Contraseñas scrypt (N=131072, r=8, p=1, sal aleatoria), mínimo 12 caracteres.
  No hay registro público; primer administrador mediante CLI interactivo sin contraseña por defecto.
- Roles `administrador`, `tecnico`, `productor`. Admin gestiona usuarios, fincas,
  parcelas y asignaciones. Productor/técnico solo acceden a fincas asignadas.
  Ser administrador no permite emitir una valoración técnica.
- `POST /api/auth/login`, `GET /api/auth/me`, `POST /api/auth/logout`,
  `POST /api/auth/password`; `/api/usuarios`, `/api/fincas` y `/api/parcelas` con
  listado/alta/actualización autorizados; `GET /api/auditoria` administrativo.
- Observaciones, listados y fotos requieren sesión y autorización por parcela.
  La respuesta anterior se amplía sin renombrar los campos existentes. Se conserva
  `pendiente_modelo`. Nuevos registros guardan autor autenticado y fecha del servidor.
- Documentos antiguos sin finca siguen accesibles al administrador; no se les
  inventan propietario, finca o autor. No se borran fotos ni documentos.
- Mutaciones versionadas (`version`), conflicto 409 ante edición obsoleta.
  Evento de auditoría en el mismo documento mediante outbox atómico y proyección
  idempotente a `auditoria`; reintentos recuperables y límite de cola de 32 eventos.
  No se promete una transacción entre colecciones ni inmutabilidad frente al DBA.
- Administradores existentes no se desactivan ni cambian de rol mediante esta API;
  evita pérdida concurrente del último administrador. No hay borrado físico de evidencia.

## Verificación

Pruebas de sesión/CSRF/expiración, roles, acceso por ID y foto, preservación de
históricos, conflictos, auditoría sin secretos y recuperación del outbox. Prueba
real en una base temporal exclusiva, sin usar/borrar `cacao`. Inicialización
idempotente de índices; CLI exige un usuario real y una contraseña privada.

## Compatibilidad

El cliente anterior deberá incorporar sesión antes de usar recursos privados.
Rama frontend dependiente adaptará formularios y navegación al contrato. No se
desactiva autenticación para mantener una interfaz antigua accesible sin permisos.
