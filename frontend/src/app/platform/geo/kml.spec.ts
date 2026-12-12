/**
 * Lectura de archivos delimitados por otros.
 *
 * Lo que más importa aquí es lo que NO debe pasar: que una altitud se cuele
 * como tercera coordenada hasta MongoDB, y que un archivo ilegible produzca un
 * error de análisis en vez de una frase que diga qué hacer.
 */

import { ErrorDeImportacion, leerGeometrias } from './kml';

const kml = (interior: string) =>
  `<?xml version="1.0" encoding="UTF-8"?><kml xmlns="http://www.opengis.net/kml/2.2">
    <Document>${interior}</Document></kml>`;

const CONTORNO = '-79.46,-1.02 -79.4591,-1.02 -79.4591,-1.0191 -79.46,-1.0191 -79.46,-1.02';

const marcador = (nombre: string, coordenadas: string) => `
  <Placemark><name>${nombre}</name><Polygon><outerBoundaryIs><LinearRing>
    <coordinates>${coordenadas}</coordinates>
  </LinearRing></outerBoundaryIs></Polygon></Placemark>`;

describe('KML', () => {
  it('lee un polígono y conserva su nombre para emparejarlo a mano', () => {
    const leido = leerGeometrias('finca.kml', kml(marcador('Parcela Norte', CONTORNO)));
    expect(leido).toHaveLength(1);
    expect(leido[0].nombre).toBe('Parcela Norte');
    expect(leido[0].geometria.type).toBe('Polygon');
    expect(leido[0].geometria).toEqual({
      type: 'Polygon',
      coordinates: [
        [
          [-79.46, -1.02],
          [-79.4591, -1.02],
          [-79.4591, -1.0191],
          [-79.46, -1.0191],
          [-79.46, -1.02],
        ],
      ],
    });
  });

  it('descarta la altitud: una tercera coordenada llegaría hasta Mongo', () => {
    const conAltura = CONTORNO.split(' ')
      .map((tupla) => `${tupla},125.5`)
      .join(' ');
    const leido = leerGeometrias('finca.kml', kml(marcador('Con altura', conAltura)));
    for (const posicion of (leido[0].geometria as { coordinates: number[][][] }).coordinates[0]) {
      expect(posicion).toHaveLength(2);
    }
  });

  it('tolera saltos de línea y sangría entre tuplas, como exporta Google Earth', () => {
    const formateado = `
        -79.46,-1.02
        -79.4591,-1.02
        -79.4591,-1.0191
        -79.46,-1.0191
        -79.46,-1.02
    `;
    const leido = leerGeometrias('finca.kml', kml(marcador('Formateado', formateado)));
    expect((leido[0].geometria as { coordinates: number[][][] }).coordinates[0]).toHaveLength(5);
  });

  it('conserva los huecos del polígono', () => {
    const conHueco = `
      <Placemark><name>Con hueco</name><Polygon>
        <outerBoundaryIs><LinearRing><coordinates>${CONTORNO}</coordinates></LinearRing></outerBoundaryIs>
        <innerBoundaryIs><LinearRing><coordinates>
          -79.4597,-1.0197 -79.4597,-1.0194 -79.4594,-1.0194 -79.4597,-1.0197
        </coordinates></LinearRing></innerBoundaryIs>
      </Polygon></Placemark>`;
    const leido = leerGeometrias('finca.kml', kml(conHueco));
    expect((leido[0].geometria as { coordinates: number[][][] }).coordinates).toHaveLength(2);
  });

  it('separa cada polígono de un MultiGeometry, para emparejarlos uno a uno', () => {
    const multiple = `
      <Placemark><name>Dos lotes</name><MultiGeometry>
        <Polygon><outerBoundaryIs><LinearRing><coordinates>${CONTORNO}</coordinates></LinearRing></outerBoundaryIs></Polygon>
        <Polygon><outerBoundaryIs><LinearRing><coordinates>${CONTORNO}</coordinates></LinearRing></outerBoundaryIs></Polygon>
      </MultiGeometry></Placemark>`;
    const leido = leerGeometrias('finca.kml', kml(multiple));
    expect(leido).toHaveLength(2);
    expect(leido.every((g) => g.nombre === 'Dos lotes')).toBe(true);
  });

  it('lee varios marcadores de un mismo archivo', () => {
    const leido = leerGeometrias(
      'finca.kml',
      kml(marcador('Norte', CONTORNO) + marcador('Sur', CONTORNO)),
    );
    expect(leido.map((g) => g.nombre)).toEqual(['Norte', 'Sur']);
  });

  it('descarta un anillo con menos de tres posiciones', () => {
    expect(() => leerGeometrias('finca.kml', kml(marcador('Corto', '-79.46,-1.02')))).toThrow(
      ErrorDeImportacion,
    );
  });

  it('un XML mal formado da una frase, no un error de análisis', () => {
    expect(() => leerGeometrias('finca.kml', '<kml><Document>')).toThrow(ErrorDeImportacion);
    try {
      leerGeometrias('finca.kml', '<kml><Document>');
    } catch (error) {
      expect((error as Error).message).toContain('mal formado');
    }
  });

  it('un KML sin polígonos explica por qué no sirve', () => {
    const soloPunto =
      '<Placemark><Point><coordinates>-79.46,-1.02</coordinates></Point></Placemark>';
    try {
      leerGeometrias('finca.kml', kml(soloPunto));
      throw new Error('debería haber fallado');
    } catch (error) {
      expect((error as Error).message).toContain('delimitar una parcela');
    }
  });

  it('un .kmz dice qué hacer en vez de fallar al analizarlo', () => {
    // Es un ZIP; intentar leerlo como XML daría un error que no explica nada.
    try {
      leerGeometrias('finca.kmz', 'PKbinario');
      throw new Error('debería haber fallado');
    } catch (error) {
      expect((error as Error).message).toContain('Descomprímelo');
    }
  });

  it('rechaza una extensión que no sabe leer', () => {
    expect(() => leerGeometrias('finca.shp', 'lo que sea')).toThrow(ErrorDeImportacion);
  });
});

describe('GeoJSON', () => {
  const poligono = {
    type: 'Polygon',
    coordinates: [
      [
        [-79.46, -1.02],
        [-79.4591, -1.02],
        [-79.4591, -1.0191],
        [-79.46, -1.02],
      ],
    ],
  };

  it('lee una FeatureCollection y toma el código como nombre', () => {
    const leido = leerGeometrias(
      'parcelas.geojson',
      JSON.stringify({
        type: 'FeatureCollection',
        features: [
          { type: 'Feature', properties: { codigo: 'PAR-010' }, geometry: poligono },
          { type: 'Feature', properties: { name: 'Lote viejo' }, geometry: poligono },
        ],
      }),
    );
    expect(leido.map((g) => g.nombre)).toEqual(['PAR-010', 'Lote viejo']);
  });

  it('acepta una geometría suelta, sin envoltorio de Feature', () => {
    const leido = leerGeometrias('p.geojson', JSON.stringify(poligono));
    expect(leido).toHaveLength(1);
    expect(leido[0].nombre).toBe('');
  });

  it('ignora las entradas sin geometría en vez de romper el archivo entero', () => {
    const leido = leerGeometrias(
      'parcelas.geojson',
      JSON.stringify({
        type: 'FeatureCollection',
        features: [
          { type: 'Feature', properties: {}, geometry: null },
          { type: 'Feature', properties: {}, geometry: poligono },
        ],
      }),
    );
    expect(leido).toHaveLength(1);
  });

  it('un JSON mal formado da una frase legible', () => {
    try {
      leerGeometrias('p.geojson', '{no soy json');
      throw new Error('debería haber fallado');
    } catch (error) {
      expect((error as Error).message).toContain('mal formado');
    }
  });
});
