/**
 * Parcela demostrativa según el contrato del avance.
 *
 * Todas las parcelas de este avance son simuladas (`simulada: true`);
 * representan un escenario de estudio, no datos de un predio real.
 */
export interface Parcela {
  finca_id?: string | null;
  activo?: boolean;
  version?: number;
  descripcion?: string;
  id: string;
  codigo: string;
  nombre: string;
  ubicacion: string;
  simulada: boolean;
}

/**
 * Referencia embebida de la parcela dentro de una observación.
 * No incluye `ubicacion` ni `simulada`, tal como responde la API.
 */
export interface ParcelaResumen {
  id: string;
  codigo: string;
  nombre: string;
}

/** Respuesta de GET /api/parcelas. */
export interface RespuestaParcelas {
  items: Parcela[];
}
