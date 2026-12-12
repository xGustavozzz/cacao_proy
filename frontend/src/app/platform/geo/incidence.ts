/**
 * Cómo se traduce la incidencia a color, y qué se hace cuando no hay datos.
 *
 * El caso que gobierna este archivo es el de la parcela con fotos sin analizar.
 * El servidor devuelve `severidad: null` —no 0— precisamente para que no se
 * pueda pintar de verde por descuido. Aquí eso se convierte en un polígono sin
 * relleno —solo su contorno punteado, dejando ver el terreno debajo— y en un
 * texto que lo dice en voz alta.
 *
 * Que sea ausencia de relleno y no un gris tenue está medido: el gris de "sin
 * datos" y el cobre de "media" tienen contraste 1,00 entre sí, luminancia
 * idéntica, así que ningún tono los separaría en escala de grises ni con
 * daltonismo. Una coropleta invita a leerse como prevalencia real de campo, y
 * decidir una fumigación con esto sería daño real.
 */

import { IncidenciaParcela, NivelIncidencia } from './geo.models';

export const NIVELES: readonly NivelIncidencia[] = ['bajo', 'medio', 'alto', 'critico'] as const;

/** Token CSS de cada nivel. El color real lo resuelve el navegador. */
export const TOKEN_POR_NIVEL: Record<NivelIncidencia, string> = {
  bajo: '--incidencia-baja',
  medio: '--incidencia-media',
  alto: '--incidencia-alta',
  critico: '--incidencia-critica',
};

export const TOKEN_SIN_DATOS = '--incidencia-sin-datos';

export const ETIQUETA_NIVEL: Record<NivelIncidencia, string> = {
  bajo: 'Baja',
  medio: 'Media',
  alto: 'Alta',
  critico: 'Crítica',
};

export interface EstiloIncidencia {
  /** Nombre del token CSS a usar como trazo y relleno. */
  token: string;
  /** Sin relleno, solo contorno punteado: "no hay datos", no "está sana". */
  sinRelleno: boolean;
  etiqueta: string;
}

const SIN_DATOS: EstiloIncidencia = {
  token: TOKEN_SIN_DATOS,
  sinRelleno: true,
  etiqueta: 'Sin observaciones clasificadas',
};

/**
 * Estilo de una parcela. Sin fila de incidencia o con `clasificadas === 0`, el
 * resultado es gris y sin relleno. **Nunca** un color de la rampa.
 */
export function estiloDe(fila: IncidenciaParcela | undefined): EstiloIncidencia {
  if (!fila || fila.clasificadas === 0 || fila.nivel === null) return SIN_DATOS;
  return {
    token: TOKEN_POR_NIVEL[fila.nivel],
    sinRelleno: false,
    etiqueta: ETIQUETA_NIVEL[fila.nivel],
  };
}

/** Índice por `parcela_id`, para unir con el FeatureCollection ya descargado. */
export function indexarPorParcela(
  filas: readonly IncidenciaParcela[],
): Map<string, IncidenciaParcela> {
  return new Map(filas.map((fila) => [fila.parcela_id, fila]));
}

/** Porcentaje legible, o un guion cuando el valor es `null`. */
export function porcentaje(valor: number | null): string {
  if (valor === null) return '—';
  return `${(valor * 100).toFixed(1).replace('.', ',')} %`;
}

/**
 * Resumen honesto de una parcela para el popup y la tabla alternativa.
 *
 * Cuando no hay nada clasificado no inventa un nivel: dice cuántas fotos
 * esperan análisis, que es la acción que de verdad corresponde.
 */
export function resumen(fila: IncidenciaParcela | undefined): string {
  if (!fila || fila.observaciones === 0) return 'Sin observaciones en el período.';
  if (fila.clasificadas === 0) {
    const fotos = fila.pendientes === 1 ? '1 fotografía' : `${fila.pendientes} fotografías`;
    return `${fotos} sin analizar. Todavía no hay nada que medir.`;
  }
  const pendientes = fila.pendientes > 0 ? ` · ${fila.pendientes} sin analizar` : '';
  return (
    `${ETIQUETA_NIVEL[fila.nivel!]} · severidad ${porcentaje(fila.severidad)} ` +
    `sobre ${fila.clasificadas} clasificadas${pendientes}`
  );
}

/**
 * Conteo por nivel para la leyenda.
 *
 * Recibe una entrada por **parcela dibujada**, no por fila de la API, y por eso
 * admite `undefined`: `/geo/incidencia` solo devuelve las parcelas que tuvieron
 * alguna observación en el período, mientras que el mapa pinta todas las
 * delimitadas. Contando solo las filas, la leyenda diría "1 sin clasificar"
 * junto a un mapa con cinco polígonos grises, y quien lo mirase concluiría que
 * los otros cuatro sí están medidos.
 */
export function repartoPorNivel(
  parcelas: readonly (IncidenciaParcela | undefined)[],
): Record<NivelIncidencia | 'sinDatos', number> {
  const reparto = { bajo: 0, medio: 0, alto: 0, critico: 0, sinDatos: 0 };
  for (const fila of parcelas) {
    if (!fila || fila.clasificadas === 0 || fila.nivel === null) reparto.sinDatos += 1;
    else reparto[fila.nivel] += 1;
  }
  return reparto;
}
