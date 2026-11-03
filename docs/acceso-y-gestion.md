# Acceso y gestión territorial

Implementación del 2 de noviembre de 2026, rama `codex/backend-acceso-gestion`.
Área backend: Vladimir (identidad `rigoloberto` en Git); asistencia de Codex.

## Preparación

Desde `backend`, con MongoDB disponible, ejecutar `python -m scripts.init_db` para
índices y parcelas de demostración. La siembra ahora solo inserta datos ausentes,
sin reescribir nombres de parcelas existentes. Después ejecutar
`python -m scripts.bootstrap_platform`: solicita correo, nombre y contraseña
mediante entrada privada. No hay cuenta/contraseña predeterminada. No modifica una
cuenta existente. No usar argumentos de terminal ni archivos versionados para contraseñas.

En producción servir Angular/API mediante HTTPS y un mismo origen; configurar
`COOKIE_SECURE=true` y `ALLOWED_ORIGINS` como lista JSON de orígenes autorizados.
El valor local permite localhost:4200/8000. No se activa CORS abierto.

## Contrato

Login JSON `{email,password}` devuelve `{usuario,csrf_token}` y establece cookie
HttpOnly `cacao_session` con SameSite=Lax, ruta `/api`, duración ocho horas. No se
guarda token de sesión en localStorage. `GET /api/auth/me` recupera usuario/CSRF tras
recargar; las operaciones de escritura envían `X-CSRF-Token`. Logout revoca la sesión.
Cambiar contraseña con `{actual,nueva}` revoca todas las sesiones por versión.

No existe registro público: un administrador crea cuentas, cambia rol/estado y
asigna IDs de fincas. Contraseñas scrypt con sal aleatoria (N=131072,r=8,p=1), mínimo
12 caracteres. Se limita login por cuenta y dirección del cliente en MongoDB.
Detrás de un proxy la cuota por IP se comparte si no se configura una capa de
limitación específica; no se confía en X-Forwarded-For suministrado libremente.

Administra `/api/usuarios` (GET/POST/PATCH), `/api/fincas` (GET/POST/PATCH),
`/api/parcelas` (GET/POST/PATCH) y `/api/auditoria` (GET). Listados de usuarios/fincas
admiten `page` y `page_size` (máximo 100). Parcelas conserva `{items}` del contrato
anterior, con `finca_id`, `activo` y `version` adicionales.

Productores/técnicos solo ven fincas asignadas y sus parcelas, observaciones y
fotografías. Cada acceso por identificador se verifica en servidor. Los recursos
ajenos responden 404; las funciones administrativas responden 403. Los registros
privados requieren sesión; el cliente anterior necesita la rama frontend nueva.

Las actualizaciones requieren `version`; una versión obsoleta produce 409.
No se trasladan parcelas entre fincas con PATCH, porque trasladaría también el
acceso a su historial. Las cuentas administradoras existentes no se desactivan ni
rebajan mediante la API: su gestión requiere un procedimiento supervisado.

## Conservación de datos y auditoría

No se borran colecciones existentes. Parcelas históricas sin finca solo son visibles
al administrador hasta acordar una migración explícita. Observaciones antiguas no
reciben un autor inventado. Las nuevas guardan autor autenticado; `fecha` sigue
siendo registro UTC del servidor y `fecha_captura` opcional requiere zona horaria.
El resultado visual sigue en `pendiente_modelo`.

Colecciones nuevas: `usuarios`, `fincas`, `sesiones`, `limites_login`, `auditoria`.
Sesiones y cuotas tienen índices TTL, pero la API comprueba expiración aunque MongoDB
todavía no las haya eliminado. Correos/códigos únicos se aseguran con índices.

Cada mutación de dominio conserva un evento pendiente en el mismo documento,
atómicamente. Se proyecta a `auditoria` usando un ID único y después se retira el
pendiente. Fallos dejan el evento recuperable. `GET /api/auditoria` reconcilia lotes;
también `python -m scripts.bootstrap_platform --reconcile`. Una cola de 32 eventos
impide seguir modificando ese documento hasta reconciliarla. No se promete una
transacción entre colecciones ni resistencia ante un administrador de MongoDB.
El journal registra actor, acción, entidad, fecha y nombres de campos cambiados;
no valores de contraseñas, tokens, archivos o notas completas. Esta primera
auditoría cubre mutaciones de dominio; no constituye un registro exhaustivo de
lecturas o intentos de autenticación. No hay rutas para modificar/borrar el journal.

Referencias técnicas: [OWASP contraseñas](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html),
[CSRF](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html),
[atomicidad de MongoDB](https://www.mongodb.com/docs/manual/core/write-operations-atomicity/).
