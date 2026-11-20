/** Estados posibles del análisis devuelto por la API de visión. */
export type EstadoResultadoVision =
  | 'pendiente_modelo'
  | 'clasificado'
  | 'completado'
  | (string & {});

/**
 * Resultado del análisis de la imagen.
 *
 * Con `VISION_MODEL_PATH` apagado el backend devuelve `pendiente_modelo` y los
 * campos de clasificación permanecen en `null`. Cuando el clasificador real
 * está activo devuelve `clasificado` con `categoria`, `puntuacion`,
 * `modelo_version` y `revision_requerida: true` (siempre como sugerencia
 * orientativa sujeta a revisión humana).
 */
export interface ResultadoVision {
  estado: EstadoResultadoVision;
  categoria: string | null;
  puntuacion: number | null;
  modelo_version: string | null;
  mensaje: string;
  orientativo: boolean;
  revision_requerida?: boolean;
}
