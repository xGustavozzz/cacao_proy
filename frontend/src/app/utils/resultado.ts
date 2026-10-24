/**
 * Etiquetas legibles para `resultado.estado`.
 *
 * Hoy la API solo devuelve `pendiente_modelo`, pero el contrato de visión deja
 * abierto `completado` para cuando se integre el modelo. La etiqueta se deriva
 * del valor recibido y nunca se inventa una categoría.
 */
export function etiquetaEstado(estado: string): string {
  const etiquetas: Record<string, string> = {
    pendiente_modelo: 'Estado: pendiente de modelo',
    completado: 'Estado: completado',
  };

  return etiquetas[estado] ?? `Estado: ${estado.replaceAll('_', ' ')}`;
}
