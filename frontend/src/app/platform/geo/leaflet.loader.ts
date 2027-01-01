/**
 * Carga perezosa y memoizada de Leaflet.
 *
 * El import dinámico deja la librería (~43 kB gzip) en un chunk aparte, que
 * solo descarga quien abre el geovisor. El resto de la aplicación —y sobre todo
 * la portada, que es lo primero que ve alguien con datos móviles— no paga nada.
 *
 * La promesa se guarda, no el módulo: si dos componentes piden Leaflet a la vez
 * durante la primera carga, comparten la misma descarga en lugar de lanzar dos.
 */

import type * as Leaflet from 'leaflet';

export type LeafletModule = typeof Leaflet;

let pendiente: Promise<LeafletModule> | null = null;

export function cargarLeaflet(): Promise<LeafletModule> {
  pendiente ??= import('leaflet').then((modulo) => {
    // Los bundlers tratan 'leaflet' como CommonJS: el namespace del
    // import() expone la librería en `default`.
    const moduloReal = (modulo as unknown as { default?: LeafletModule }).default ?? modulo;
    return moduloReal;
  });
  return pendiente;
}

/** Solo para los tests: olvida la carga memoizada. */
export function reiniciarCargaDeLeaflet(): void {
  pendiente = null;
}
