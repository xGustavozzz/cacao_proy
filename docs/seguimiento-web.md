# Casos, revisión humana y dashboard

2 de noviembre de 2026. Rama `codex/backend-seguimiento-dashboard`, dependiente de
`codex/backend-acceso-gestion`. Área backend Vladimir, asistencia de Codex.

## Casos y evidencia

`POST /api/casos` recibe `observacion_id`, `planta_codigo`, `mazorca_codigo`,
`descripcion` y `responsable_id` opcional. La parcela se toma de la observación.
Los códigos deben corresponder a una identificación física estable y conservarse
durante todo el seguimiento; por ejemplo árbol AR-01, mazorca 2026-M01. El sistema
no comprueba físicamente esa identidad ni la deduce de la imagen.

Los índices impiden dos casos de la misma unidad o reutilizar una observación
inicial en otro caso. Nuevas fotos se registran en `/api/observaciones` con
`caso_id`; deben corresponder a la misma parcela y un caso abierto al comprobar
la solicitud. No se traslada evidencia histórica entre casos.

`GET /api/casos` filtra por estado/parcela y pagina con `page/page_size` (máximo 100).
`GET /api/casos/{id}` devuelve revisiones paginadas y su total;
`GET /api/casos/{id}/observaciones` pagina la evidencia. Todo recurso verifica finca.
`GET /api/equipo?parcela_id=...` lista únicamente nombres/IDs de técnicos activos
asignados a esa finca, sin exponer correos u otros usuarios.

## Revisión humana

Solo un técnico responsable puede publicar `POST /api/casos/{id}/revisiones`.
Un técnico autorizado puede tomar un caso sin responsable al revisarlo. El
administrador puede asignar responsable con PATCH y versión, pero no valorar como
si fuera técnico. El productor aporta evidencia y consulta el seguimiento.

La revisión recibe versión del caso, ID de evidencia, valoración, notas, estado
destino, próxima revisión y motivo de cierre. Valoraciones:
`sin_sintomas_visibles`, `sintomas_compatibles`, `requiere_inspeccion`.
No constituyen confirmación de laboratorio ni receta automática.

Abierto pasa a `en_revision`, `en_seguimiento` o `cerrado` mediante revisión.
Seguimiento exige fecha futura con zona horaria; cierre, motivo documentado.
Cerrado no significa curado. Solo se reabre explícitamente mediante
`POST /api/casos/{id}/reabrir` con versión y motivo. Las revisiones anteriores
no se reescriben. Conservan una copia del resultado automático consultado.

Cada transición conserva la revisión pendiente y el evento de auditoría en la
misma actualización atómica del caso, con control de versión. La proyección a
`revisiones` es idempotente. Ante interrupciones, consultar detalle o ejecutar
el reconciliador recupera pendientes. Las colas están limitadas a 32 eventos;
no se guardan historiales ilimitados dentro de un caso.

Colecciones adicionales: `casos` y `revisiones`. No hay transacciones entre
colecciones; los permisos y relaciones se verifican durante cada solicitud.
Cambios administrativos simultáneos a una captura requieren refrescar contexto;
esta entrega no introduce una transacción global sobre usuarios, parcela, caso y foto.

## Dashboard

`GET /api/dashboard?fecha_desde=YYYY-MM-DD&fecha_hasta=YYYY-MM-DD` admite hasta 366
días y no fechas futuras. Por defecto, últimos 30 días UTC. Devuelve observaciones,
análisis pendientes y casos creados en el período, registros por día y hasta 20
parcelas con mayor actividad. Los casos abiertos y revisiones vencidas representan
el estado actual de todo el historial accesible, identificado por separado.

Cada dato se filtra por acceso. Las unidades son registros/casos, no mazorcas
infectadas independientes, prevalencia, hectáreas o pérdidas económicas.
`pendiente_modelo` nunca se cuenta como sin síntomas.

## Verificación local

La suite completa alcanzó 102 pruebas aprobadas, incluidas las nuevas pruebas de
acceso y seguimiento. Se usó MongoDB 8.0.16 portátil oficial, con SHA-256 verificado,
en 127.0.0.1:28118 porque Docker Desktop no inició. Bases temporales con prefijo
`cacao_plataforma_test_`, eliminadas al terminar cada prueba; no se abrió/modificó
la base de producción local `cacao`. Plugins externos bloqueaban pytest, por lo
que se ejecutó con `PYTEST_DISABLE_PLUGIN_AUTOLOAD=1`.
