/**
 * Área de un polígono en hectáreas. Port exacto de `app/platform/geo.py`.
 *
 * Existe en el cliente por una razón concreta: mientras alguien dibuja una
 * parcela con el dedo necesita ver cuántas hectáreas lleva. Si esa cifra no
 * coincidiera con la que el servidor guarda al confirmar, el número dejaría de
 * ser creíble y con él todo el mapa.
 *
 * Por eso: mismas constantes, mismo orden de operaciones, mismo redondeo, y
 * los casos numéricos viven en `specs/011-geovisor/casos-area.json`, que leen
 * tanto el test de Python como `area.spec.ts`. Cualquier cambio en la fórmula
 * tiene que pasar por ese fixture, en los dos lados.
 */

import { AreaGeometry, Geometry, GeoPosition } from './geo.models';

/** Radio medio de la IUGG, el mismo que usa Chamberlain & Duquette (2007). */
export const RADIO_TIERRA_M = 6371008.8;

const M2_POR_HECTAREA = 10000;

const radianes = (grados: number) => (grados * Math.PI) / 180;

/** Excedente esférico de un anillo cerrado, en metros cuadrados. */
function areaAnilloM2(anillo: GeoPosition[]): number {
  let total = 0;
  for (let i = 0; i < anillo.length - 1; i += 1) {
    const [lon1, lat1] = anillo[i];
    const [lon2, lat2] = anillo[i + 1];
    total += radianes(lon2 - lon1) * (2 + Math.sin(radianes(lat1)) + Math.sin(radianes(lat2)));
  }
  return Math.abs((total * RADIO_TIERRA_M * RADIO_TIERRA_M) / 2);
}

function poligonos(geometria: AreaGeometry): GeoPosition[][][] {
  return geometria.type === 'Polygon' ? [geometria.coordinates] : geometria.coordinates;
}

/**
 * Hectáreas con cuatro decimales, restando los huecos. `null` para un `Point`,
 * que no tiene superficie.
 */
export function areaHectareas(geometria: Geometry): number | null {
  if (geometria.type === 'Point') return null;
  let total = 0;
  for (const anillos of poligonos(geometria)) {
    total += areaAnilloM2(anillos[0]);
    for (const hueco of anillos.slice(1)) total -= areaAnilloM2(hueco);
  }
  return Math.round((Math.max(total, 0) / M2_POR_HECTAREA) * 10000) / 10000;
}

/**
 * Área de un trazado todavía abierto, para mostrarla mientras se dibuja.
 *
 * Cierra el anillo sobre la marcha sin tocar el arreglo del usuario: con menos
 * de tres vértices devuelve 0 en vez de una cifra sin sentido.
 */
export function areaDeTrazado(vertices: GeoPosition[]): number {
  if (vertices.length < 3) return 0;
  const primero = vertices[0];
  const ultimo = vertices[vertices.length - 1];
  const cerrado =
    primero[0] === ultimo[0] && primero[1] === ultimo[1] ? vertices : [...vertices, primero];
  return areaHectareas({ type: 'Polygon', coordinates: [cerrado] }) ?? 0;
}

/** Hectáreas tal y como se le enseñan a una persona: dos decimales y coma. */
export function formatearHectareas(hectareas: number | null): string {
  if (hectareas === null) return 'sin delimitar';
  return `${hectareas.toFixed(2).replace('.', ',')} ha`;
}
