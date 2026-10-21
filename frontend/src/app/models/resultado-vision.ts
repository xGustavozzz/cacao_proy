/**
 * Resultado del análisis de la imagen.
 *
 * Mientras no exista un modelo de visión validado, el único estado posible
 * es `pendiente_modelo` y las propiedades de clasificación permanecen en
 * `null`. El estado `completado` queda reservado para una integración futura
 * con un modelo real y su mapeo de clases documentado.
 */
export interface ResultadoVision {
  estado: 'pendiente_modelo';
  categoria: null;
  puntuacion: null;
  modelo_version: null;
  mensaje: string;
  orientativo: boolean;
}
