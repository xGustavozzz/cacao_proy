import { MetadatosImagen } from './metadatos-imagen';
import { ParcelaResumen } from './parcela';
import { ResultadoVision } from './resultado-vision';

/**
 * Observación fotográfica registrada.
 *
 * `fecha` llega de la API como texto ISO 8601 en UTC y `imagen_url` es una
 * ruta relativa (`/api/imagenes/<nombre>`), nunca una ruta absoluta.
 */
export interface Observacion {
  id: string;
  parcela: ParcelaResumen;
  fecha: string;
  notas: string;
  imagen_url: string;
  imagen: MetadatosImagen;
  resultado: ResultadoVision;
}
