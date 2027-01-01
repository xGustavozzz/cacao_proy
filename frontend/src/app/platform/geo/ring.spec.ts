/**
 * Lo que puede salir del dibujo hacia el servidor, y lo que no.
 *
 * La regla: arreglar en silencio solo lo que no cambia la intención —cerrar el
 * anillo, quitar un vértice repetido, invertir el sentido— y bloquear lo demás
 * explicándolo. Un contorno que se cruza no se "corrige" adivinando qué quería
 * dibujar la persona; se señala y se deja que lo resuelva.
 */

import { GeoPosition } from './geo.models';
import {
  anilloAGeometria,
  cruceEnAnillo,
  puntoMedio,
  sinRepetidosConsecutivos,
  verticesDeGeometria,
} from './ring';

const A: GeoPosition = [-79.46, -1.02];
const B: GeoPosition = [-79.4591, -1.02];
const C: GeoPosition = [-79.4591, -1.0191];
const D: GeoPosition = [-79.46, -1.0191];

const CUADRADO = [A, B, C, D];
// Las diagonales se cruzan: el "corbatín" que MongoDB rechaza.
const CORBATIN = [A, C, B, D];

describe('Trazado a geometría', () => {
  it('cierra el anillo solo: la persona no marca dos veces la misma esquina', () => {
    const estado = anilloAGeometria(CUADRADO);
    expect(estado.valido).toBe(true);
    if (!estado.valido) return;
    const anillo = estado.geometria.coordinates[0];
    expect(anillo).toHaveLength(5);
    expect(anillo[0]).toEqual(anillo[4]);
    expect(estado.vertices).toBe(4);
  });

  it('acepta un anillo que ya venía cerrado sin duplicar el cierre', () => {
    const estado = anilloAGeometria([...CUADRADO, A]);
    expect(estado.valido).toBe(true);
    if (!estado.valido) return;
    expect(estado.geometria.coordinates[0]).toHaveLength(5);
    expect(estado.vertices).toBe(4);
  });

  it('orienta el contorno en sentido antihorario, como pide la RFC 7946', () => {
    // Invertir el trazado rota el vértice de inicio, así que no se comparan los
    // arreglos: lo que debe coincidir es el sentido, y eso es el signo del área.
    const sentido = (anillo: GeoPosition[]) => {
      let total = 0;
      for (let i = 0; i < anillo.length - 1; i += 1) {
        total += anillo[i][0] * anillo[i + 1][1] - anillo[i + 1][0] * anillo[i][1];
      }
      return Math.sign(total);
    };
    for (const trazado of [CUADRADO, [...CUADRADO].reverse()]) {
      const estado = anilloAGeometria(trazado);
      expect(estado.valido).toBe(true);
      if (!estado.valido) continue;
      expect(sentido(estado.geometria.coordinates[0])).toBe(1);
      // Y el polígono sigue siendo el mismo: mismos vértices, sin inventar ni perder.
      expect(new Set(estado.geometria.coordinates[0].map(String)).size).toBe(4);
    }
  });

  it('descarta el vértice repetido de un toque doble accidental', () => {
    const estado = anilloAGeometria([A, A, B, C, D]);
    expect(estado.valido).toBe(true);
    if (!estado.valido) return;
    expect(estado.vertices).toBe(4);
  });

  it('exige tres vértices distintos y lo dice en castellano', () => {
    for (const trazado of [[], [A], [A, B], [A, A, A]]) {
      const estado = anilloAGeometria(trazado as GeoPosition[]);
      expect(estado.valido).toBe(false);
      if (estado.valido) continue;
      expect(estado.motivo).toContain('tres vértices');
      expect(estado.cruce).toBeNull();
    }
  });

  it('bloquea el contorno cruzado y señala qué aristas se cruzan', () => {
    const estado = anilloAGeometria(CORBATIN);
    expect(estado.valido).toBe(false);
    if (estado.valido) return;
    expect(estado.motivo).toContain('se cruza');
    // Decir dónde está el cruce, no solo que lo hay: en un trazado de treinta
    // vértices, "el polígono se cruza" obliga a buscarlo a ojo.
    expect(estado.cruce).not.toBeNull();
    expect(estado.cruce).toHaveLength(2);
  });

  it('no altera el arreglo de vértices que recibe', () => {
    const original = [...CUADRADO];
    anilloAGeometria(original);
    expect(original).toEqual(CUADRADO);
  });

  it('admite un triángulo, que es el polígono mínimo', () => {
    expect(anilloAGeometria([A, B, C]).valido).toBe(true);
  });
});

describe('Detección de cruces', () => {
  it('reconoce el corbatín y deja pasar el cuadrado', () => {
    expect(cruceEnAnillo([...CORBATIN, A])).not.toBeNull();
    expect(cruceEnAnillo([...CUADRADO, A])).toBeNull();
  });

  it('no marca como cruce dos aristas que solo comparten un vértice', () => {
    expect(cruceEnAnillo([A, B, C, A])).toBeNull();
  });

  it('tolera un vértice repetido: es pulso, no un cruce real', () => {
    expect(cruceEnAnillo([A, B, B, C, A])).toBeNull();
  });
});

describe('Vértices repetidos', () => {
  it('quita solo los consecutivos y respeta el orden', () => {
    expect(sinRepetidosConsecutivos([A, A, B, B, B, C, A])).toEqual([A, B, C, A]);
  });

  it('con una lista vacía no falla', () => {
    expect(sinRepetidosConsecutivos([])).toEqual([]);
  });
});

describe('Geometría a vértices editables', () => {
  it('quita el punto de cierre para que no haya dos vértices superpuestos', () => {
    const vertices = verticesDeGeometria({ type: 'Polygon', coordinates: [[...CUADRADO, A]] });
    expect(vertices).toEqual(CUADRADO);
  });

  it('devuelve copias: mover un vértice no toca la geometría original', () => {
    const geometria = { type: 'Polygon' as const, coordinates: [[...CUADRADO, A]] };
    const vertices = verticesDeGeometria(geometria);
    vertices[0][0] = -70;
    expect(geometria.coordinates[0][0]).toEqual(A);
  });

  it('ida y vuelta: abrir para editar y volver a cerrar no cambia nada', () => {
    const primera = anilloAGeometria(CUADRADO);
    expect(primera.valido).toBe(true);
    if (!primera.valido) return;
    const segunda = anilloAGeometria(verticesDeGeometria(primera.geometria));
    expect(segunda.valido).toBe(true);
    if (!segunda.valido) return;
    expect(segunda.geometria).toEqual(primera.geometria);
  });

  it('bloquea un polígono con huecos en vez de descartarlos en silencio', () => {
    const conHueco = {
      type: 'Polygon' as const,
      coordinates: [
        [...CUADRADO, A],
        [A, B, C, A],
      ],
    };
    expect(() => verticesDeGeometria(conHueco)).toThrow('huecos');
  });
});

describe('Punto medio', () => {
  it('cae justo entre los dos vértices de la arista', () => {
    expect(puntoMedio([0, 0], [10, 20])).toEqual([5, 10]);
    expect(puntoMedio(A, B)[1]).toBeCloseTo(A[1], 10);
  });
});
