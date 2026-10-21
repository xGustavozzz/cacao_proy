/**
 * Metadatos de la fotografía registrada.
 *
 * El contrato reserva `formato` para `jpeg` o `png`. Los valores de `ancho`
 * y `alto` los asigna el servidor a partir del contenido real del archivo.
 */
export interface MetadatosImagen {
  formato: 'jpeg' | 'png';
  ancho: number;
  alto: number;
}
