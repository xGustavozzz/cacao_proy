/**
 * Respuesta paginada del contrato.
 *
 * El servidor ordena por fecha descendente y, en empates, por id
 * descendente; el frontend no debe reordenar solo la página recibida.
 */
export interface RespuestaPaginada<T> {
  items: T[];
  total: number;
  page: number;
  page_size: number;
}

/** Parámetros de consulta admitidos por GET /api/observaciones. */
export interface ConsultaObservaciones {
  parcela_id?: string;
  /** Filtro por día en UTC, formato YYYY-MM-DD, inclusivo. */
  fecha_desde?: string;
  /** Filtro por día en UTC, formato YYYY-MM-DD, inclusivo. */
  fecha_hasta?: string;
  /** Entero mayor o igual a 1. Por defecto 1. */
  page?: number;
  /** Entero de 1 a 100. Por defecto 20. */
  page_size?: number;
}

import { Observacion } from './observacion';

/** Respuesta de GET /api/observaciones. */
export type RespuestaObservaciones = RespuestaPaginada<Observacion>;
