# Índice de especificaciones

Cada carpeta documenta una entrega o un contrato; los títulos y fechas de cada
`spec.md` describen su alcance particular. Para el estado vigente del producto,
consultar el [README de la raíz](../README.md) y la
[hoja de ruta](../docs/hoja-ruta.md).

| Carpeta | Documento y alcance |
|---|---|
| `001-inicializacion/` | [Inicialización del repositorio y las aplicaciones](001-inicializacion/spec.md) |
| `003-preparacion-imagenes/` | [Preparación de imágenes para el módulo de visión](003-preparacion-imagenes/spec.md) |
| `004-landing-cinematica/` | [Landing de Cacao Observa](004-landing-cinematica/spec.md) |
| `004-registro-observaciones/` | [Registro y persistencia de observaciones y parcelas](004-registro-observaciones/spec.md) |
| `005-pantallas-observaciones/` | [Pantallas de observaciones (frontend)](005-pantallas-observaciones/spec.md) |
| `006-contexto-proyecto/` | [Contexto y alcance compartidos](006-contexto-proyecto/spec.md) |
| `007-preparacion-clasificador/` | [Preparación reproducible del clasificador](007-preparacion-clasificador/spec.md) |
| `008-acceso-gestion/` | [Acceso, gestión territorial y auditoría — etapa A](008-acceso-gestion/spec.md) |
| `009-seguimiento-dashboard/` | [Seguimiento y dashboard — etapa C web](009-seguimiento-dashboard/spec.md) |
| `010-plataforma-web/` | [Plataforma web por roles](010-plataforma-web/spec.md) |
| `011-continuidad-visual/` | [Continuidad visual y verificación del acceso](011-continuidad-visual/spec.md) |
| `012-movimiento-portadas/` | [Unificar el movimiento de las portadas](012-movimiento-portadas/spec.md) |
| `013-resultado-vision-frontend/` | [Adaptación del frontend al resultado del clasificador de visión](013-resultado-vision-frontend/spec.md) |
| `014-movil-android-capacitor/` | [Adaptación móvil Android con Capacitor (Etapa D)](014-movil-android-capacitor/spec.md) |
| `015-geovisor/` | [Geovisor — especificación](015-geovisor/spec.md), [contrato de la API](015-geovisor/contrato-api.md) y casos numéricos de área (`casos-area.json`) |

## Nota sobre la numeración

Existen dos carpetas con el prefijo `004`: `004-landing-cinematica` y
`004-registro-observaciones`. La duplicidad se conserva a propósito: renombrarlas
rompería referencias existentes en código y documentación. No hay carpetas `002`
ni `016`.

Las guías de estado y las decisiones vigentes viven en [`docs/`](../docs/README.md);
los documentos de `specs/` conservan el alcance y el contexto de cada entrega.
