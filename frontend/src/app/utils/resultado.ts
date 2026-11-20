/**
 * Utilidades para presentar los resultados del módulo de visión sin inventar
 * categorías ni diagnósticos definitivos.
 */

const ETIQUETAS_ESTADO: Record<string, string> = {
  pendiente_modelo: 'Estado: pendiente de modelo',
  clasificado: 'Estado: clasificado',
  completado: 'Estado: completado',
};

const ETIQUETAS_CATEGORIA: Record<string, string> = {
  h0: 'h0 · Sin síntomas visibles',
  m1: 'm1 · Síntoma temprano (m1)',
  m2: 'm2 · Síntoma intermedio (m2)',
  m3: 'm3 · Síntoma avanzado (m3)',
};

/** Etiqueta legible para `resultado.estado`. */
export function etiquetaEstado(estado: string): string {
  return ETIQUETAS_ESTADO[estado] ?? `Estado: ${estado.replaceAll('_', ' ')}`;
}

/** Describe de forma orientativa la categoría reportada por la API. */
export function etiquetaCategoria(categoria: string | null | undefined): string {
  const normalizada = categoria?.trim();
  if (!normalizada) return 'Sin categoría asignada';

  const clave = normalizada.toLowerCase();
  return ETIQUETAS_CATEGORIA[clave] ?? normalizada.replaceAll('_', ' ');
}

/** Formatea la puntuación de confianza (0 a 1 o escala porcentual) para lectura humana. */
export function formatearPuntuacion(puntuacion: number | null | undefined): string {
  if (
    puntuacion === null ||
    puntuacion === undefined ||
    !Number.isFinite(puntuacion) ||
    puntuacion < 0
  ) {
    return 'Sin puntuación';
  }

  const porcentaje = puntuacion <= 1 ? puntuacion * 100 : puntuacion;
  return `${porcentaje.toFixed(1)} %`;
}
