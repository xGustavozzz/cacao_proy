/**
 * Lectura de KML y GeoJSON desde un archivo, en el navegador.
 *
 * KML es lo que exportan Google Earth y los GPS de campo, que es como llega
 * delimitada una finca cuando alguien ya la midió. Se analiza con `DOMParser`,
 * que el navegador ya trae, en vez de añadir `@tmcw/togeojson` (~8 kB) para
 * leer tres etiquetas. Si aparecieran KML raros —estilos, `NetworkLink`,
 * `gx:Track`— esa librería sigue siendo el plan B.
 *
 * Dos trampas del formato gobiernan este archivo:
 *
 * - Las coordenadas van `lon,lat[,alt]` separadas por comas, con espaciado
 *   arbitrario entre tuplas. **La altitud hay que descartarla**: una posición
 *   de tres elementos llega hasta Mongo y la rechaza el índice 2dsphere.
 * - `.kmz` es un ZIP, no un XML. Se detecta y se dice qué hacer, en vez de
 *   fallar con un error de análisis que no explica nada.
 */

import { Geometry, GeoPosition, PolygonGeometry } from './geo.models';

export interface GeometriaImportada {
  nombre: string;
  geometria: Geometry;
}

export class ErrorDeImportacion extends Error {}

/** KML y GeoJSON usan el mismo orden `[lon, lat]`; solo cambia el envoltorio. */
function posicionesDe(texto: string): GeoPosition[] {
  return texto
    .trim()
    .split(/\s+/)
    .map((tupla) => {
      const partes = tupla.split(',');
      const lon = Number(partes[0]);
      const lat = Number(partes[1]);
      // La altitud, `partes[2]`, se descarta deliberadamente.
      return [lon, lat] as GeoPosition;
    })
    .filter(([lon, lat]) => Number.isFinite(lon) && Number.isFinite(lat));
}

function anilloDe(elemento: Element | null): GeoPosition[] | null {
  const coordenadas = elemento?.getElementsByTagName('coordinates')[0]?.textContent;
  if (!coordenadas) return null;
  const posiciones = posicionesDe(coordenadas);
  return posiciones.length >= 3 ? posiciones : null;
}

function poligonoDe(elemento: Element): PolygonGeometry | null {
  const exterior = anilloDe(elemento.getElementsByTagName('outerBoundaryIs')[0] ?? null);
  if (!exterior) return null;
  const huecos: GeoPosition[][] = [];
  for (const interior of Array.from(elemento.getElementsByTagName('innerBoundaryIs'))) {
    const anillo = anilloDe(interior);
    if (anillo) huecos.push(anillo);
  }
  return { type: 'Polygon', coordinates: [exterior, ...huecos] };
}

function nombreDe(elemento: Element): string {
  let actual: Element | null = elemento;
  // El nombre suele colgar del Placemark, no de la geometría.
  while (actual) {
    for (const hijo of Array.from(actual.children)) {
      if (hijo.tagName === 'name' && hijo.textContent?.trim()) return hijo.textContent.trim();
    }
    actual = actual.parentElement;
  }
  return '';
}

function leerKml(texto: string): GeometriaImportada[] {
  const documento = new DOMParser().parseFromString(texto, 'application/xml');
  if (documento.getElementsByTagName('parsererror').length) {
    throw new ErrorDeImportacion('El archivo KML no se pudo leer: su XML está mal formado.');
  }

  const resultados: GeometriaImportada[] = [];
  for (const elemento of Array.from(documento.getElementsByTagName('Polygon'))) {
    const geometria = poligonoDe(elemento);
    if (geometria) resultados.push({ nombre: nombreDe(elemento), geometria });
  }
  // `MultiGeometry` queda cubierto: sus `Polygon` hijos ya salen en la lista de
  // arriba, cada uno como una geometría independiente que se empareja aparte.
  if (!resultados.length) {
    throw new ErrorDeImportacion(
      'No se encontró ningún polígono en el archivo. Un punto o una ruta no sirven para ' +
        'delimitar una parcela.',
    );
  }
  return resultados;
}

function geometriaDeFeature(valor: unknown): Geometry | null {
  if (typeof valor !== 'object' || valor === null) return null;
  const tipo = (valor as { type?: string }).type;
  if (tipo === 'Polygon' || tipo === 'MultiPolygon' || tipo === 'Point') return valor as Geometry;
  return null;
}

function leerGeoJson(texto: string): GeometriaImportada[] {
  let datos: unknown;
  try {
    datos = JSON.parse(texto);
  } catch {
    throw new ErrorDeImportacion('El archivo GeoJSON no se pudo leer: su JSON está mal formado.');
  }

  const resultados: GeometriaImportada[] = [];
  const agregar = (entrada: unknown) => {
    if (typeof entrada !== 'object' || entrada === null) return;
    const objeto = entrada as {
      type?: string;
      features?: unknown[];
      geometry?: unknown;
      properties?: { name?: string; nombre?: string; codigo?: string };
    };
    if (objeto.type === 'FeatureCollection') {
      for (const feature of objeto.features ?? []) agregar(feature);
      return;
    }
    if (objeto.type === 'Feature') {
      const geometria = geometriaDeFeature(objeto.geometry);
      if (geometria) {
        const propiedades = objeto.properties ?? {};
        resultados.push({
          nombre: propiedades.codigo ?? propiedades.nombre ?? propiedades.name ?? '',
          geometria,
        });
      }
      return;
    }
    const suelta = geometriaDeFeature(objeto);
    if (suelta) resultados.push({ nombre: '', geometria: suelta });
  };
  agregar(datos);

  if (!resultados.length) {
    throw new ErrorDeImportacion('No se encontró ninguna geometría en el archivo GeoJSON.');
  }
  return resultados;
}

/**
 * Extrae las geometrías de un archivo subido.
 *
 * El nombre que acompaña a cada una es solo una ayuda para emparejarla a mano:
 * nunca se usa para asignarla automáticamente a una parcela. Un emparejamiento
 * equivocado atribuiría los síntomas de una parcela a otra, y eso se ve mucho
 * después, cuando ya se tomaron decisiones con el mapa.
 */
export function leerGeometrias(nombreArchivo: string, contenido: string): GeometriaImportada[] {
  const extension = nombreArchivo.toLowerCase().split('.').pop() ?? '';
  if (extension === 'kmz') {
    throw new ErrorDeImportacion(
      'Los archivos .kmz están comprimidos. Descomprímelo y sube el .kml que contiene.',
    );
  }
  if (extension === 'kml') return leerKml(contenido);
  if (extension === 'geojson' || extension === 'json') return leerGeoJson(contenido);
  throw new ErrorDeImportacion('Formato no admitido. Sube un archivo .kml o .geojson.');
}
