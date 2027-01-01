# Geovisor — contrato de la API

Fase A del plan. Este documento es la frontera entre backend y frontend: con él
escrito, la fase B (mapa de lectura) puede escribirse sin esperar al servidor.

Todas las rutas van bajo `/api`, exigen sesión (cookie `cacao_session`) y, en
las escrituras, la cabecera `X-CSRF-Token`.

## Modelo de datos

Campos nuevos en `fincas` y `parcelas`. Son una **capa aditiva**: `ubicacion`
sigue siendo texto descriptivo y ningún campo existente cambia de significado.

| Campo | Tipo | Nota |
|---|---|---|
| `geometria` | GeoJSON `Point` / `Polygon` / `MultiPolygon` | **Ausente, nunca `null`.** Se borra con `$unset` |
| `geometria_origen` | `dibujo` \| `importacion` \| `semilla` | |
| `geometria_actualizada_en` | datetime UTC | |
| `area_ha` | float, 4 decimales | Derivado en servidor. **Nunca se acepta del cliente** |
| `centroide` | GeoJSON `Point` | Derivado; para el pin y el encuadre |

Una parcela exige `Polygon`/`MultiPolygon`: sin superficie no hay área ni
coropleta. Una finca admite además `Point`, porque a veces solo se conoce dónde
está la entrada.

La ausencia es deliberada: el filtro del mapa es `{"geometria": {"$exists": true}}`
y así el índice 2dsphere solo indexa lo que está delimitado.

## `GET /geo/territorio`

Todo lo que el mapa necesita para pintarse, en una sola petición.

```json
{
  "fincas":   { "type": "FeatureCollection", "features": [] },
  "parcelas": { "type": "FeatureCollection", "features": [] },
  "sin_geometria": [
    { "id": "…", "codigo": "PAR-001", "nombre": "…", "ubicacion": "…", "finca_id": "…", "version": 3 }
  ],
  "fincas_sin_geometria": [
    { "id": "…", "codigo": "FIN-01", "nombre": "…", "ubicacion": "…", "version": 1 }
  ],
  "bbox": [-79.466, -1.0245, -79.46, -1.016]
}
```

Cada `Feature` lleva `geometry` y estas `properties`, lista blanca:

```json
{
  "id": "…", "tipo": "parcela", "codigo": "PAR-001", "nombre": "…",
  "ubicacion": "junto al estero", "area_ha": 2.8731,
  "origen": "dibujo", "activo": true, "version": 3, "finca_id": "…"
}
```

- `bbox` se calcula en servidor (prefiere las parcelas) para que un teléfono
  lento no recorra todas las coordenadas solo para encuadrar. Es `null` si no
  hay nada delimitado.
- `sin_geometria` son las parcelas activas pendientes de delimitar, hasta 200.
  Se muestran como lista, no como geometría inventada. Llevan su `version`
  porque es con ella con la que se delimitan: sin ese dato el cliente tendría
  que suponer 1, y cualquier parcela ya editada daría un 409 en el primer
  intento de dibujo, sin que nadie hubiera tocado nada en paralelo.
- `fincas_sin_geometria` son las fincas activas sin contorno: mismo criterio
  `activo != false`, hasta 200, ordenadas por `codigo` y dentro del alcance
  territorial. Llevan `version` para el bloqueo optimista y no incluyen
  `finca_id` (las fincas no tienen ese campo). Las fincas ya delimitadas van en
  `fincas.features`, no se repiten aquí.
- "Activa" aquí es `activo != false`, no `activo == true`: en esta base la
  ausencia del campo significa activa (`store.public()` hace
  `setdefault("activo", True)`), y exigirlo dejaría fuera precisamente a las
  parcelas más antiguas, que son las que nadie ha delimitado.
- **Alcance territorial**: un productor recibe únicamente sus fincas y parcelas.
  En una tabla ver la fila de otro es una fuga; en un mapa, ver su polígono es
  enseñar dónde está su predio.

## `GET /geo/incidencia?fecha_desde=&fecha_hasta=`

Índice de severidad por parcela, para colorear. **No devuelve geometría**: el
cliente une por `parcela_id` contra el FeatureCollection que ya tiene, así que
cambiar de período repinta sin volver a descargar polígonos.

Sin parámetros: los últimos 30 días. Máximo 366 días, en orden cronológico; si
no, 422. Misma validación que `/dashboard` (helper `followup.periodo`).

```json
{
  "periodo": { "desde": "2026-11-11", "hasta": "2026-12-11", "zona": "UTC" },
  "parcelas": [
    {
      "parcela_id": "…",
      "observaciones": 6, "clasificadas": 4, "pendientes": 2, "sintomaticas": 2,
      "prevalencia": 0.5, "severidad": 0.3333, "nivel": "alto",
      "por_categoria": { "h0": 2, "m1": 1, "m2": 0, "m3": 1 }
    }
  ],
  "cortes": { "bajo": 0.1, "medio": 0.25, "alto": 0.5 },
  "nota": "Índice calculado sobre observaciones fotográficas clasificadas; …"
}
```

Definiciones, y por qué son así:

- `severidad = (m1·1 + m2·2 + m3·3) / (clasificadas · 3)` ∈ [0, 1]. Es el
  índice de la coropleta.
- `prevalencia = sintomáticas / clasificadas`.
- **Los pendientes quedan fuera del denominador.** Si no, una parcela con 50
  fotos sin analizar saldría pintada de verde sano.
- `severidad`, `prevalencia` y `nivel` son **`null`** cuando `clasificadas == 0`,
  no `0`. El cliente debe pintar esas parcelas **sin relleno, solo su contorno
  punteado en gris, y nunca con un color de la rampa**: un cero se leería como
  "sana" y sería mentira. Medido, el gris de "sin datos" y el cobre de "media"
  tienen contraste 1,00 entre sí, así que ningún tono los separaría en escala de
  grises ni con daltonismo; la ausencia de relleno sí.
- `nivel` se calcula en servidor con cortes fijos, no cuantiles: con cuatro
  parcelas los cuantiles describen la muestra en vez del fenómeno, y la parcela
  menos enferma saldría "baja" aunque esté perdida.
- `nota` es obligatoria en la leyenda. Una coropleta vistosa invita a leerla como
  prevalencia real de campo, y decidir una fumigación con esto sería daño real.

## `PATCH /parcelas/{id}/geometria` · `PATCH /fincas/{id}/geometria`

Solo rol `administrador`.

```json
{ "version": 3, "geometria": { "type": "Polygon", "coordinates": [[…]] }, "origen": "dibujo" }
```

`geometria: null` borra la geometría (y con ella `area_ha`, `centroide`,
`geometria_origen`). Aquí `null` es seguro porque el único cliente es el
geovisor y significa literalmente eso.

Respuesta:

```json
{ "id": "…", "version": 4, "geometria": {…}, "area_ha": 2.8731, "centroide": {…} }
```

### Por qué es un sub-recurso y no un campo de `FarmEdit`/`ParcelEdit`

`edit_parcel` hace `body.model_dump()` y lo entrega entero a `update()`, que
aplica `$set`. Si `geometria` fuera un campo opcional del esquema tabular, el
formulario de `territory.ts` —que no lo conoce— lo enviaría como `null` en cada
guardado y **borraría el polígono en silencio**.

**Nunca añadir `geometria` a los esquemas de edición tabular.** Lo vigila
`test_el_formulario_tabular_no_borra_la_geometria`.

### Códigos de error

| Código | Cuándo |
|---|---|
| 401 | sin sesión |
| 403 | rol insuficiente, o falta `X-CSRF-Token` |
| 404 | la parcela no existe **o no es tuya** — un 403 confirmaría que existe |
| 409 | `version` desactualizada, o entidad inactiva |
| **422** | geometría inválida, período imposible, campo extra en el cuerpo |

El 422 es el que más cuida este diseño. Una geometría inválida escrita en una
colección con índice 2dsphere provoca un `WriteError`, que el manejador global
de `app/main.py` traduce a **503 "La base de datos no está disponible"**. Eso
manda a reiniciar contenedores a quien solo dibujó mal un polígono. Hay doble
defensa: `geo.validate_geometry` antes de escribir, y `except WriteError` local.

Mensajes de rechazo, todos en castellano y accionables: anillo sin cerrar, menos
de tres vértices, coordenada fuera de Ecuador (el aviso menciona que longitud y
latitud pueden estar invertidas), posición de tres elementos, no finita, más de
500 vértices por anillo, contorno que se cruza consigo mismo.

### Concurrencia y auditoría

Las escrituras pasan por `store.update()`, así que heredan el bloqueo optimista
por `version` y el evento en `_audit_outbox` → `auditoria`. Acciones:
`parcela.geometria_actualizada`, `parcela.geometria_eliminada` y sus
equivalentes de finca. La página de auditoría las muestra sin cambios.

Ante un 409 el cliente **debe conservar el trazado en memoria** y ofrecer
"Recargar y reintentar". Perder diez minutos de dibujo por un conflicto de
versión quemaría al usuario.

## `POST /geo/importaciones?permitir_punto=false`

Solo `administrador`. Valida y previsualiza; **no escribe nada**.

```json
{ "geometrias": [ { "type": "Polygon", "coordinates": [[…]] } ] }
```

```json
{
  "total": 3, "validas": 1,
  "resultados": [
    { "indice": 0, "valida": true, "error": null, "tipo": "Polygon",
      "area_ha": 1.0014, "centroide": {…}, "geometria": {…} },
    { "indice": 1, "valida": false, "error": "El contorno del polígono se cruza consigo mismo." }
  ]
}
```

De 1 a 200 geometrías. La `geometria` devuelta viene normalizada (anillos
cerrados y orientados según RFC 7946): es la que conviene reenviar al `PATCH`.

Dos decisiones:

- La importación **no tiene camino de escritura propio**. El usuario empareja
  cada geometría con su parcela y confirma, y el guardado pasa por los `PATCH`
  de arriba, con versionado y auditoría. Es la decisión de seguridad más
  importante de esta parte.
- **No sugiere a qué parcela corresponde cada geometría.** Una heurística por
  nombre o cercanía acertaría a veces, y un emparejamiento equivocado asigna los
  síntomas de una parcela a otra. Lo empareja la persona.

Durante la importación los `PATCH` van **secuenciales**: `_audit_outbox` tiene
un tope de 32 eventos por documento (`store.py`), y superarlo da un 503 que pide
`bootstrap_platform --reconcile`.

## Dibujo en el cliente

El trazado lo gobierna `pages/geovisor/draw-controller.ts`, escrito a mano. Se
descartó `leaflet-draw` (sin mantenimiento desde 2017, accesibilidad nula) y
`geoman-free` (~110 kB, más que Leaflet entero) para tres gestos: poner un
vértice, moverlo, quitarlo.

Máquina de estados `inactivo → trazando → editando → inactivo`, con Escape para
cancelar. Los vértices son marcadores con área de toque de 22 px, no
`circleMarker`: con `preferCanvas` los círculos se pintan en el lienzo y ahí no
se pueden arrastrar ni enfocar con teclado.

Antes de enviar, `geo/ring.ts` arregla lo que no cambia la intención —cerrar el
anillo, quitar vértices repetidos, orientar según RFC 7946— y **bloquea** el
guardado si el contorno se cruza, señalando en rojo las dos aristas culpables.
Nunca se manda algo que sabemos que el servidor rechazará.

Un vértice no se puede quitar si quedarían menos de tres: dejar el trazado por
debajo del mínimo lo volvería imposible de guardar sin explicar por qué.

## Importación en el cliente

`geo/kml.ts` analiza `.kml` con el `DOMParser` del navegador y `.geojson` de
forma nativa; se evitó `@tmcw/togeojson` (~8 kB) para leer tres etiquetas, y
sigue siendo el plan B si aparecen KML con estilos o `NetworkLink`.

Dos trampas del formato gobiernan ese archivo: las coordenadas van
`lon,lat[,alt]` con espaciado arbitrario y **hay que descartar la altitud**,
porque una posición de tres elementos llega hasta Mongo y la rechaza el índice;
y `.kmz` es un ZIP, así que se detecta por la extensión y se responde
"descomprímelo y sube el .kml" en vez de fallar al analizar un binario.

El panel no asigna parcelas automáticamente, y en el guardado los `PATCH` van
secuenciales. Si uno falla a mitad, los anteriores **sí** quedaron guardados y
el mensaje lo dice: callarlo haría que alguien repitiera la importación entera.

## Área

Excedente esférico (Chamberlain & Duquette, 2007), R = 6 371 008,8 m, redondeo a
4 decimales de hectárea. Verificado contra el valor esférico cerrado de un
rectángulo lat/lon con error relativo < 10⁻⁴. Se descartó `shapely`+`pyproj`:
~60 MB de binarios nativos para veinte líneas de trigonometría.

El cliente calcula el área **en vivo mientras se dibuja** con la misma fórmula,
portada a `frontend/src/app/platform/geo/area.ts`. Los casos numéricos viven en
[`casos-area.json`](casos-area.json), compartido por el test de Python y el de
Vitest: si las dos cifras no coinciden, el número deja de ser creíble.

## Índices

Creados en `bootstrap_platform.configure(db)`, que ya invocan `init_db` y el
fixture `platform_db` de los tests:

```python
db.fincas.create_index([("geometria", "2dsphere")], name="fincas_geometria_2dsphere")
db.parcelas.create_index(
    [("geometria", "2dsphere")], name="parcelas_geometria_2dsphere"
)
db.observaciones.create_index(
    [("parcela_id", 1), ("resultado.categoria", 1), ("fecha", -1)],
    name="observaciones_parcela_categoria_fecha",
)
```

El tercero sostiene la agregación de incidencia.

## Datos de demostración

`python -m scripts.seed_geo_demo` delimita `PAR-001..006` en la zona cacaotera
de El Oro (Machala, El Guabo, Pasaje y Santa Rosa), según
[`backend/scripts/seed_geo_demo.py`](../../backend/scripts/seed_geo_demo.py).
**No crea** fincas ni parcelas; solo añade geometría a las que ya existan, por
`store.update()`, y sin `--confirm` hace un simulacro.

Sustituye a `init_geo_db.py`, retirado: escribía en otra base de datos
(`cacao_geo`), identificaba parcelas por código en vez de por `ObjectId`,
inventaba una colección `recorridos` y guardaba GeoJSON en `ubicacion`, que en
el modelo real es texto libre. Conectarlo habría corrompido datos.
