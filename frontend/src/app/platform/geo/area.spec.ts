/**
 * El área del cliente tiene que dar lo mismo que la del servidor.
 *
 * Mientras alguien dibuja una parcela con el dedo, el área se calcula aquí; al
 * confirmar, la guarda Python. Si las dos cifras no coinciden, el usuario ve
 * cambiar las hectáreas al pulsar "guardar" y deja de creerse el número.
 *
 * El fixture se lee del disco a propósito, en vez de copiarlo: es el mismo
 * archivo que consume `backend/tests/test_geo.py`. Si alguien toca la fórmula
 * en un solo lado, uno de los dos tests se cae.
 */

import fixtureCrudo from '../../../../../specs/015-geovisor/casos-area.json';
import { Geometry } from './geo.models';
import { areaDeTrazado, areaHectareas, formatearHectareas } from './area';

interface Caso {
  nombre: string;
  area_ha: number;
  geometria: Geometry;
}

// Se importa el archivo real, no una copia: es el mismo que lee
// `backend/tests/test_geo.py`. El tipado explícito hace falta porque el JSON
// llega con las coordenadas como `number[]` en vez de tuplas.
const fixture = fixtureCrudo as unknown as { tolerancia_ha: number; casos: Caso[] };

describe('Área compartida con el backend', () => {
  it('lee el fixture compartido y no está vacío', () => {
    expect(fixture.casos.length).toBeGreaterThan(3);
  });

  for (const caso of fixture.casos) {
    it(`coincide con el servidor: ${caso.nombre}`, () => {
      const calculada = areaHectareas(caso.geometria);
      expect(calculada).not.toBeNull();
      expect(Math.abs(calculada! - caso.area_ha)).toBeLessThanOrEqual(fixture.tolerancia_ha);
    });
  }
});

describe('Área de un punto', () => {
  it('no inventa superficie', () => {
    expect(areaHectareas({ type: 'Point', coordinates: [-79.46, -1.02] })).toBeNull();
  });
});

describe('Área mientras se dibuja', () => {
  const cuadrado: [number, number][] = [
    [-79.46, -1.02],
    [-79.4591, -1.02],
    [-79.4591, -1.0191],
    [-79.46, -1.0191],
  ];

  it('vale 0 con menos de tres vértices, en vez de una cifra sin sentido', () => {
    expect(areaDeTrazado([])).toBe(0);
    expect(areaDeTrazado([cuadrado[0]])).toBe(0);
    expect(areaDeTrazado([cuadrado[0], cuadrado[1]])).toBe(0);
  });

  it('cierra el anillo sola y da lo mismo que el polígono cerrado', () => {
    const abierta = areaDeTrazado(cuadrado);
    const cerrada = areaHectareas({ type: 'Polygon', coordinates: [[...cuadrado, cuadrado[0]]] });
    expect(abierta).toBe(cerrada);
  });

  it('no modifica el arreglo de vértices que recibe', () => {
    const vertices = [...cuadrado];
    areaDeTrazado(vertices);
    expect(vertices).toHaveLength(cuadrado.length);
  });

  it('no depende del sentido en que se dibuje', () => {
    expect(areaDeTrazado([...cuadrado].reverse())).toBe(areaDeTrazado(cuadrado));
  });
});

describe('Hectáreas para leer', () => {
  it('usa coma decimal, como el resto de la aplicación', () => {
    expect(formatearHectareas(2.8731)).toBe('2,87 ha');
  });

  it('dice "sin delimitar" en vez de 0 cuando no hay geometría', () => {
    expect(formatearHectareas(null)).toBe('sin delimitar');
  });
});
