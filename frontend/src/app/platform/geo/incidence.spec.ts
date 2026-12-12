/**
 * La regla que estos tests protegen es una sola: una parcela sin fotografías
 * clasificadas no se pinta de verde.
 *
 * Es el fallo más caro que el geovisor puede cometer. Un productor que ve su
 * parcela en verde cuando en realidad nadie ha analizado sus cincuenta fotos no
 * sale a revisarla, y la moniliasis se propaga mientras el mapa le dice que
 * está tranquilo.
 */

import { IncidenciaParcela } from './geo.models';
import {
  ETIQUETA_NIVEL,
  TOKEN_POR_NIVEL,
  TOKEN_SIN_DATOS,
  estiloDe,
  indexarPorParcela,
  porcentaje,
  repartoPorNivel,
  resumen,
} from './incidence';

function fila(parcial: Partial<IncidenciaParcela> = {}): IncidenciaParcela {
  return {
    parcela_id: 'p1',
    observaciones: 0,
    clasificadas: 0,
    pendientes: 0,
    sintomaticas: 0,
    prevalencia: null,
    severidad: null,
    nivel: null,
    por_categoria: {},
    ...parcial,
  };
}

describe('Estilo de una parcela sin datos', () => {
  it('con cero clasificadas usa trama gris, nunca un color de la rampa', () => {
    const estilo = estiloDe(fila({ observaciones: 50, pendientes: 50 }));
    expect(estilo.token).toBe(TOKEN_SIN_DATOS);
    expect(estilo.sinRelleno).toBe(true);
    expect(Object.values(TOKEN_POR_NIVEL)).not.toContain(estilo.token);
  });

  it('sin fila de incidencia tampoco se colorea', () => {
    expect(estiloDe(undefined).token).toBe(TOKEN_SIN_DATOS);
    expect(estiloDe(undefined).sinRelleno).toBe(true);
  });

  it('no confunde severidad 0 con ausencia de datos', () => {
    const sana = estiloDe(fila({ observaciones: 4, clasificadas: 4, severidad: 0, nivel: 'bajo' }));
    expect(sana.token).toBe(TOKEN_POR_NIVEL.bajo);
    expect(sana.sinRelleno).toBe(false);
  });
});

describe('Estilo por nivel', () => {
  for (const nivel of ['bajo', 'medio', 'alto', 'critico'] as const) {
    it(`usa el token de ${nivel} y nunca lo trama`, () => {
      const estilo = estiloDe(fila({ clasificadas: 10, severidad: 0.3, nivel }));
      expect(estilo.token).toBe(TOKEN_POR_NIVEL[nivel]);
      expect(estilo.sinRelleno).toBe(false);
      expect(estilo.etiqueta).toBe(ETIQUETA_NIVEL[nivel]);
    });
  }

  it('cada nivel tiene su propio token: la rampa no repite colores', () => {
    const tokens = Object.values(TOKEN_POR_NIVEL);
    expect(new Set(tokens).size).toBe(tokens.length);
    expect(tokens).not.toContain(TOKEN_SIN_DATOS);
  });
});

describe('Resumen en texto', () => {
  it('sin observaciones lo dice, sin cifras', () => {
    expect(resumen(fila())).toBe('Sin observaciones en el período.');
    expect(resumen(undefined)).toBe('Sin observaciones en el período.');
  });

  it('con todo pendiente nombra el trabajo que falta, no un nivel', () => {
    const texto = resumen(fila({ observaciones: 50, pendientes: 50 }));
    expect(texto).toContain('50 fotografías sin analizar');
    expect(texto).not.toContain('Baja');
  });

  it('concuerda el singular de una sola fotografía', () => {
    expect(resumen(fila({ observaciones: 1, pendientes: 1 }))).toContain('1 fotografía sin');
  });

  it('con datos nombra el nivel, el porcentaje y sobre cuántas se midió', () => {
    const texto = resumen(
      fila({ observaciones: 6, clasificadas: 4, pendientes: 2, severidad: 0.3333, nivel: 'alto' }),
    );
    expect(texto).toContain('Alta');
    expect(texto).toContain('33,3 %');
    expect(texto).toContain('sobre 4 clasificadas');
    expect(texto).toContain('2 sin analizar');
  });

  it('no menciona pendientes cuando no hay ninguno', () => {
    const texto = resumen(fila({ observaciones: 4, clasificadas: 4, severidad: 0, nivel: 'bajo' }));
    expect(texto).not.toContain('sin analizar');
  });
});

describe('Porcentaje', () => {
  it('devuelve un guion para null en vez de 0 %', () => {
    expect(porcentaje(null)).toBe('—');
    expect(porcentaje(0)).toBe('0,0 %');
  });

  it('usa coma decimal', () => {
    expect(porcentaje(0.3333)).toBe('33,3 %');
    expect(porcentaje(1)).toBe('100,0 %');
  });
});

describe('Reparto para la leyenda', () => {
  it('cuenta las parcelas sin medir aparte, no dentro de "baja"', () => {
    const reparto = repartoPorNivel([
      fila({ parcela_id: 'a', clasificadas: 5, severidad: 0.05, nivel: 'bajo' }),
      fila({ parcela_id: 'b', clasificadas: 5, severidad: 0.6, nivel: 'critico' }),
      fila({ parcela_id: 'c', observaciones: 9, pendientes: 9 }),
      fila({ parcela_id: 'd' }),
    ]);
    expect(reparto).toEqual({ bajo: 1, medio: 0, alto: 0, critico: 1, sinDatos: 2 });
  });

  it('cuenta la parcela dibujada que no tiene fila de incidencia', () => {
    // `/geo/incidencia` solo devuelve las parcelas con observaciones en el
    // período, pero el mapa dibuja todas las delimitadas. Si estas no se
    // contaran, la leyenda diría "1 sin clasificar" junto a cinco polígonos
    // grises y parecería que los otros cuatro sí están medidos.
    const reparto = repartoPorNivel([
      fila({ parcela_id: 'a', clasificadas: 1, severidad: 0, nivel: 'bajo' }),
      undefined,
      undefined,
      undefined,
    ]);
    expect(reparto).toEqual({ bajo: 1, medio: 0, alto: 0, critico: 0, sinDatos: 3 });
  });

  it('con una lista vacía deja todos los conteos en cero', () => {
    expect(repartoPorNivel([])).toEqual({ bajo: 0, medio: 0, alto: 0, critico: 0, sinDatos: 0 });
  });
});

describe('Índice por parcela', () => {
  it('permite unir la incidencia con el mapa sin volver a descargar polígonos', () => {
    const indice = indexarPorParcela([fila({ parcela_id: 'x' }), fila({ parcela_id: 'y' })]);
    expect(indice.get('x')?.parcela_id).toBe('x');
    expect(indice.get('z')).toBeUndefined();
    expect(indice.size).toBe(2);
  });
});
