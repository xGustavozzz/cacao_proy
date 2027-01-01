/**
 * Saneado de anillos antes de enviarlos al servidor. Port de `app/platform/geo.py`.
 *
 * El objetivo es no mandar nunca algo que sabemos que será rechazado. Un
 * polígono inválido en una colección con índice 2dsphere provoca un `WriteError`
 * de MongoDB; el servidor lo convierte en un 422 legible, pero el viaje de ida
 * y vuelta igualmente le cuesta al usuario un intento fallido sobre un trazado
 * que acaba de hacer con el dedo bajo el sol.
 *
 * La división es deliberada: lo que se puede arreglar solo se arregla
 * —cerrar el anillo, quitar vértices repetidos, orientar según RFC 7946— y lo
 * que no, se bloquea y se señala. Un cruce no se "corrige" adivinando qué
 * quería dibujar la persona.
 */

import { GeoPosition, PolygonGeometry } from './geo.models';

/** Área firmada en grados²; el signo da la orientación del anillo. */
function areaFirmada(anillo: GeoPosition[]): number {
  let total = 0;
  for (let i = 0; i < anillo.length - 1; i += 1) {
    total += anillo[i][0] * anillo[i + 1][1] - anillo[i + 1][0] * anillo[i][1];
  }
  return total / 2;
}

function orientacion(a: GeoPosition, b: GeoPosition, c: GeoPosition): number {
  const valor = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  if (Math.abs(valor) < 1e-14) return 0;
  return valor > 0 ? 1 : -1;
}

function seCruzan(p1: GeoPosition, p2: GeoPosition, p3: GeoPosition, p4: GeoPosition): boolean {
  const o1 = orientacion(p1, p2, p3);
  const o2 = orientacion(p1, p2, p4);
  const o3 = orientacion(p3, p4, p1);
  const o4 = orientacion(p3, p4, p2);
  // Los casos colineales se dejan pasar: dos aristas alineadas que se tocan son
  // una tolerancia de dibujo, no el "corbatín" que rompe el índice.
  return o1 !== o2 && o3 !== o4 && o1 !== 0 && o2 !== 0 && o3 !== 0 && o4 !== 0;
}

/**
 * Índices de las dos aristas que se cruzan, o `null` si el anillo es simple.
 *
 * Devuelve dónde está el problema, no solo que lo hay: la interfaz resalta esas
 * aristas en rojo, porque "el polígono se cruza" sin señalar el punto obliga a
 * buscar el error a ojo en un trazado de treinta vértices.
 */
export function cruceEnAnillo(anillo: GeoPosition[]): [number, number] | null {
  const aristas: [GeoPosition, GeoPosition][] = [];
  for (let i = 0; i < anillo.length - 1; i += 1) aristas.push([anillo[i], anillo[i + 1]]);
  for (let i = 0; i < aristas.length; i += 1) {
    for (let j = i + 2; j < aristas.length; j += 1) {
      // La primera y la última comparten el vértice de cierre.
      if (i === 0 && j === aristas.length - 1) continue;
      if (seCruzan(aristas[i][0], aristas[i][1], aristas[j][0], aristas[j][1])) return [i, j];
    }
  }
  return null;
}

const mismaPosicion = (a: GeoPosition, b: GeoPosition): boolean => a[0] === b[0] && a[1] === b[1];

/** Quita vértices consecutivos repetidos; conserva el orden. */
export function sinRepetidosConsecutivos(vertices: GeoPosition[]): GeoPosition[] {
  return vertices.filter((punto, i) => i === 0 || !mismaPosicion(punto, vertices[i - 1]));
}

export type EstadoAnillo =
  | { valido: true; geometria: PolygonGeometry; vertices: number }
  | { valido: false; motivo: string; cruce: [number, number] | null };

/**
 * Convierte los vértices de un trazado en un `Polygon` listo para enviar.
 *
 * Arregla lo arreglable y rechaza lo demás explicando el motivo en los mismos
 * términos que usaría el servidor, para que el usuario no reciba dos mensajes
 * distintos para el mismo problema.
 */
export function anilloAGeometria(vertices: GeoPosition[]): EstadoAnillo {
  let limpios = sinRepetidosConsecutivos(vertices);
  // Trabajar siempre con el anillo abierto facilita contar vértices reales.
  if (limpios.length > 1 && mismaPosicion(limpios[0], limpios[limpios.length - 1])) {
    limpios = limpios.slice(0, -1);
  }
  if (limpios.length < 3) {
    return {
      valido: false,
      motivo: 'Un polígono necesita al menos tres vértices distintos.',
      cruce: null,
    };
  }

  const cerrado = [...limpios, limpios[0]];
  const cruce = cruceEnAnillo(cerrado);
  if (cruce) {
    return {
      valido: false,
      motivo: 'El contorno se cruza consigo mismo. Mueve un vértice para deshacer el cruce.',
      cruce,
    };
  }

  // RFC 7946: contorno antihorario. MongoDB lo tolera en polígonos pequeños,
  // los clientes de teselas no siempre.
  const orientado = areaFirmada(cerrado) > 0 ? cerrado : [...cerrado].reverse();
  return {
    valido: true,
    geometria: { type: 'Polygon', coordinates: [orientado] },
    vertices: limpios.length,
  };
}

/**
 * Vértices editables de un `Polygon` de un solo anillo: su contorno, sin el
 * punto de cierre. Un polígono con huecos se bloquea en vez de descartar en
 * silencio los anillos interiores al abrirlo para editarlo.
 */
export function verticesDeGeometria(geometria: PolygonGeometry): GeoPosition[] {
  if (geometria.coordinates.length > 1) {
    throw new Error('Un polígono con huecos no se puede editar como un anillo simple.');
  }
  const anillo = geometria.coordinates[0] ?? [];
  if (anillo.length > 1 && mismaPosicion(anillo[0], anillo[anillo.length - 1])) {
    return anillo.slice(0, -1).map((p) => [p[0], p[1]] as GeoPosition);
  }
  return anillo.map((p) => [p[0], p[1]] as GeoPosition);
}

/** Punto medio de una arista, donde se ofrece insertar un vértice nuevo. */
export function puntoMedio(a: GeoPosition, b: GeoPosition): GeoPosition {
  return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
}
