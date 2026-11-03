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
  caso_id?: string | null;
  autor?: { id: string; nombre: string } | null;
  fecha_captura?: string | null;
  id: string;
  parcela: ParcelaResumen;
  fecha: string;
  notas: string;
  imagen_url: string;
  imagen: MetadatosImagen;
  resultado: ResultadoVision;
}
