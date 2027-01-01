# Geovisor

30 de diciembre de 2026. Especificación de lo implementado en `/geovisor` y en sus rutas de API. El contrato detallado de campos, validaciones, errores y decisiones de diseño está en [`contrato-api.md`](contrato-api.md); los casos numéricos compartidos por Python y Vitest están en [`casos-area.json`](casos-area.json).

## Objetivo

Mostrar sobre el terreno las fincas y parcelas delimitadas y la severidad derivada de las observaciones fotográficas clasificadas de cada parcela, permitiendo delimitar, corregir y borrar contornos sin inventar posiciones ni confundir «sin datos» con «parcela sana».

## Alcance

- Pantalla `/geovisor` de Angular (Leaflet cargado de forma perezosa, teselas de Esri sin clave): mapa, panel de capas, leyenda, tabla alternativa, dibujo e importación.
- API FastAPI (`backend/app/platform/geo_router.py`): `GET /api/geo/territorio`, `GET /api/geo/incidencia`, `PATCH /api/parcelas/{id}/geometria`, `PATCH /api/fincas/{id}/geometria` y `POST /api/geo/importaciones`.
- Campos aditivos en `fincas` y `parcelas`: `geometria` (GeoJSON `Point`/`Polygon`/`MultiPolygon`), `geometria_origen` (`dibujo` | `importacion` | `semilla`), `geometria_actualizada_en`, `area_ha` y `centroide`. `ubicacion` sigue siendo texto libre y ningún campo existente cambia de significado. La geometría se escribe por sub-recurso, nunca en `FarmEdit` ni en `ParcelEdit`.
- Índices `2dsphere` en `fincas.geometria` y `parcelas.geometria`, e índice compuesto en `observaciones` (`parcela_id`, `resultado.categoria`, `fecha`), creados por `bootstrap_platform.configure(db)`. La delimitación de demostración se siembra con `python -m scripts.seed_geo_demo` (`--confirm` para escribir).
- Bloqueo optimista por `version` y eventos en `_audit_outbox` → `auditoria`, heredados de `store.update()`.

## Criterios de aceptación

1. `GET /api/geo/territorio` devuelve `fincas` y `parcelas` como `FeatureCollection` con una lista blanca de propiedades, `sin_geometria` (parcelas activas `activo != false` sin geometría, hasta 200, ordenadas por `codigo` y con su `version`), `fincas_sin_geometria` (fincas activas sin geometría, mismo criterio `activo != false`, límite 200, orden por `codigo`, alcance territorial y `version` para el bloqueo optimista, sin `finca_id`; las fincas delimitadas van en `fincas.features`) y `bbox` calculado en servidor (`null` si no hay nada delimitado). Solo incluye entidades del alcance territorial del usuario.
2. `GET /api/geo/incidencia` devuelve `periodo` en UTC (por defecto últimos 30 días, máximo 366), `parcelas` con conteos y métricas por `parcela_id`, `cortes` y `nota` obligatoria, sin geometría. `severidad = (m1·1 + m2·2 + m3·3) / (clasificadas · 3)` y `prevalencia = sintomaticas / clasificadas`, dejando los pendientes fuera del denominador; con `clasificadas == 0`, `severidad`, `prevalencia` y `nivel` valen `null`. `nivel` usa cortes fijos (`<0.10` bajo, `<0.25` medio, `<0.50` alto, resto `critico`).
3. Una parcela admite `Polygon`/`MultiPolygon`; una finca admite además `Point`. En la base, `geometria` está ausente o presente, nunca `null`, y el filtro del mapa es `{"geometria": {"$exists": true}}`.
4. Los `PATCH` de geometría exigen `version` y validan la geometría antes de escribir (422 con mensaje accionable en castellano, nunca 503 por `WriteError` de MongoDB). `area_ha` (excedente esférico, 4 decimales) y `centroide` se derivan en servidor y cualquier campo extra en el cuerpo se rechaza con 422. Con `geometria: null` se borran la geometría y sus campos derivados mediante `$unset`.
5. Los códigos de respuesta son 401 sin sesión, 403 por rol insuficiente o falta de `X-CSRF-Token`, 404 si la entidad no existe o no está en el alcance, 409 por `version` desactualizada o entidad inactiva y 422 por geometría, período o cuerpo inválidos.
6. `POST /api/geo/importaciones?permitir_punto=false` acepta de 1 a 200 geometrías, devuelve `total`, `validas` y `resultados` por índice con la geometría normalizada (anillos cerrados y orientados según RFC 7946), su `area_ha` y su `centroide`, y **no escribe nada**.
7. Guardar un formulario tabular de finca o parcela no altera la geometría (`test_el_formulario_tabular_no_borra_la_geometria`).
8. Las pruebas del geovisor pasan en CI: `pytest -q` del backend con `MONGODB_INTEGRATION_TEST=1` sobre MongoDB 8.0 en `cacao_test` y `npm test -- --watch=false` del frontend, con el mismo [`casos-area.json`](casos-area.json) compartido entre Python y Vitest.

## Flujos

### Mapa

Al abrir `/geovisor` se piden en paralelo `/api/geo/territorio` y `/api/geo/incidencia` (timeout de 15 s por petición). El encuadre usa el `bbox` del servidor; las capas `parcelas`, `fincas` e `incidencia` arrancan encendidas y `observaciones` apagada (sin GPS propio, los puntos están en la parcela). La selección de un elemento muestra su resumen. Las parcelas activas sin contorno aparecen en la lista «Todavía sin delimitar» con su `version`, sin dibujar polígonos aproximados.

### Coropleta honesta

Cambiar el período recarga solo `/api/geo/incidencia` y repinta uniendo por `parcela_id` contra el `FeatureCollection` ya descargado. Las parcelas con `clasificadas == 0` se dibujan **sin relleno, solo contorno punteado en gris**, nunca con un color de la rampa, y sus filas van al final de la tabla ordenada por severidad. La leyenda muestra siempre la `nota` del servidor: el índice se calcula sobre fotografías clasificadas, es orientativo, requiere revisión humana y no es prevalencia de campo ni área afectada. Debajo del mapa hay una tabla con los mismos datos, legible con lector de pantalla e imprimible.

### Dibujo

Solo `administrador`. Desde «Todavía sin delimitar» o «Rehacer el contorno» sobre una parcela `Polygon`, `draw-controller.ts` gobierna `inactivo → trazando → editando → inactivo`, con Escape para cancelar: tocar para marcar esquinas, arrastrar vértices (área de toque de 22 px), tocar un punto tenue para insertar un vértice y doble clic sobre uno para quitarlo (no se puede bajar de tres). `geo/ring.ts` cierra el anillo, quita repetidos y orienta según RFC 7946 antes de enviar, y bloquea el guardado si el contorno se cruza, marcando en rojo las dos aristas culpables. El área en hectáreas se calcula en vivo con la misma fórmula esférica del servidor. El guardado envía `PATCH /api/parcelas/{id}/geometria` con `version` y `origen: "dibujo"`; ante un 409 se conserva el trazado, se recarga la `version` desde `/api/geo/territorio` y se ofrece reintentar.

### Importación KML/GeoJSON

Solo `administrador`. `geo/kml.ts` lee `.kml` con `DOMParser` y `.geojson`/`.json` de forma nativa (límite de 2 MiB en el cliente); descarta la altitud de las coordenadas `lon,lat[,alt]` y responde a `.kmz` pidiendo descomprimirlo. `POST /api/geo/importaciones` comprueba y normaliza los contornos sin escribir nada. La persona empareja manualmente cada contorno válido con su parcela: no hay sugerencias por nombre ni cercanía, porque un emparejamiento erróneo atribuiría los síntomas de una parcela a otra. El guardado hace `PATCH` secuenciales con `origen: "importacion"` para no agotar el tope de 32 eventos de `_audit_outbox`; si uno falla a mitad, el aviso dice explícitamente que los contornos anteriores sí quedaron guardados.

### Fincas

El mapa dibuja también las geometrías de finca del alcance. Una finca admite `Point` además de polígonos (a veces solo se conoce la entrada), y se escribe con `PATCH /api/fincas/{id}/geometria`, con el mismo versionado, validación, auditoría y borrado que las parcelas. La pantalla del geovisor solo ofrece dibujo e importación para parcelas; no tiene controles de dibujo ni importación de fincas.

### Borrado

`PATCH /api/parcelas/{id}/geometria` o `PATCH /api/fincas/{id}/geometria` con `{"version": N, "geometria": null}` elimina con `$unset` `geometria`, `area_ha`, `centroide`, `geometria_origen` y `geometria_actualizada_en`, registra `parcela.geometria_eliminada` o `finca.geometria_eliminada` en auditoría y devuelve la parcela a `sin_geometria`. La ruta está expuesta en la API y en `GeoService.guardar`; la pantalla del geovisor no tiene botón de borrado.

### Permisos

Todas las rutas van bajo `/api` y exigen la cookie de sesión `cacao_session`; las escrituras exigen además `X-CSRF-Token` y rol `administrador`. `farm_scope` y `scope` limitan `/api/geo/territorio` y `/api/geo/incidencia` a las fincas y parcelas del usuario, de modo que ningún productor ve el polígono ni la incidencia de otro. Los roles no administradores usan el geovisor en lectura y ven la lista de parcelas pendientes sin controles de delimitación ni importación.

## Verificación

```powershell
cd backend
.\.venv\Scripts\python.exe -m pytest -q tests/test_geo.py tests/test_geo_integracion.py
cd ..\frontend
npm.cmd test -- --watch=false
```

En CI ambos bloques se ejecutan completos con `MONGODB_INTEGRATION_TEST=1` y MongoDB 8.0 sobre `cacao_test`. Queda pendiente la verificación manual en una instancia MongoDB real de uso y en dispositivo Android según el [guion de prueba manual](../../docs/geovisor-prueba-manual.md).
