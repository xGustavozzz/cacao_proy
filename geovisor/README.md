# Geovisor independiente — conservado, no se usa

Este fue el primer geovisor del proyecto, hecho por Vladimir: un servidor
Express propio en el puerto 3060 con su página HTML y su propia semilla de
datos. **Los tres archivos están comentados y no se ejecutan.**

El geovisor que usa el proyecto es el integrado en la aplicación:

| Parte | Dónde |
|---|---|
| Pantalla | [`frontend/src/app/platform/pages/geovisor/`](../frontend/src/app/platform/pages/geovisor/) |
| API | [`backend/app/platform/geo_router.py`](../backend/app/platform/geo_router.py) |
| Contrato | [`specs/015-geovisor/contrato-api.md`](../specs/015-geovisor/contrato-api.md) |
| Ruta | `/geovisor`, detrás del acceso |

## Por qué se conserva

Porque de aquí salieron **las coordenadas correctas**. Mi semilla usaba Quevedo
y Mocache, en Los Ríos, heredadas de un script generado que nadie contrastó
contra el terreno; las de este prototipo son Machala, El Guabo, Pasaje y Santa
Rosa, que es la provincia del proyecto y de la universidad. Son las que hoy
usa `backend/scripts/seed_geo_demo.py`.

Borrarlo habría tirado esa decisión junto con el código.

## Por qué no se usa

Tres motivos concretos, ninguno de ellos un juicio sobre la idea:

- **No tiene autenticación ni alcance territorial.** Cualquiera que alcance el
  puerto 3060 ve todas las parcelas de todas las fincas. En un mapa eso es más
  revelador que en una tabla: enseña dónde está el predio de cada productor.
- **Lee un campo `geo` que el modelo real no tiene.** La geometría del proyecto
  vive en `geometria`, y es un polígono, no un punto: sin superficie no se
  puede calcular área ni colorear una coropleta.
- **No arranca en otra máquina.** `server.js` añade a `module.paths` una ruta
  fija del ordenador de Vladimir para encontrar `express`.

## Si alguna vez hiciera falta recuperarlo

El código original, sin comentar, está en el historial:

```bash
git show origin/feat/geovisor-territorial:geovisor/server.js
```
