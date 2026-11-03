# Seguimiento y dashboard — etapa C web

2 de noviembre de 2026. Área backend: Vladimir, con asistencia de Codex.
Rama `codex/backend-seguimiento-dashboard`, dependiente de `codex/backend-acceso-gestion`.

Un caso identifica una parcela/planta/mazorca mediante códigos estables y contiene
una observación inicial. No se enlazan fotos solo por parcela/parecido. Existe un
caso por unidad identificada y la observación inicial no puede pertenecer a dos.
Fotos posteriores se registran con `caso_id`, comprobando parcela, acceso y caso abierto.

Productor puede abrir casos y aportar evidencia en sus fincas. Solo el técnico
responsable (o quien toma un caso sin responsable) emite revisiones. Administrador
puede asignar un técnico autorizado, pero no emitir valoraciones agrícolas.
Estados: abierto → en_revision/en_seguimiento/cerrado mediante revisión; cerrado
solo reabre explícitamente con motivo. Seguimiento requiere fecha futura con zona;
cierre requiere motivo y no significa curación. Revisiones históricas no se editan.

Guardar la revisión pendiente en el caso junto con la transición, atómicamente;
proyectar a `revisiones` de forma idempotente y recuperable sin arrays históricos
ilimitados. La revisión conserva el resultado automático consultado, separado de
la valoración humana. Conflictos concurrentes responden 409 con versión esperada.

Dashboard autorizado: período UTC explícito, registros por día/parcela, total de
observaciones, análisis pendientes y casos creados en período; abiertos/vencidos
son estado actual y se identifican como tales. No inferir prevalencia, hectáreas
afectadas, curación o diagnósticos confirmados de conteos de fotografías.

Probar permisos por rol/finca/ID, transiciones, duplicados, conflictos, recuperación
de revisión pendiente y agregados sobre MongoDB temporal, manteniendo `cacao` intacta.
