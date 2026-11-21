/**
 * Utilidades compartidas para las respuestas de error de FastAPI.
 *
 * El backend responde con el campo `detail`, que puede llegar como texto o
 * como una lista de validaciones. Este módulo convierte ese campo en un
 * mensaje legible sin exponer detalles internos de la infraestructura.
 */

/** Validación individual tal como la devuelve FastAPI en errores 422. */
interface ValidacionFastAPI {
  loc?: unknown[];
  msg?: string;
  type?: string;
}

interface CuerpoError {
  detail?: string | ValidacionFastAPI[];
}

/**
 * Extrae un mensaje legible del cuerpo de error devuelto por la API.
 *
 * @param error Error capturado por `HttpClient` en el canal de fallo.
 * @param mensajeConexion Mensaje usado cuando no hubo respuesta del servidor.
 */
export function mensajeDeError(error: unknown, mensajeConexion: string): string {
  if (!esErrorHttp(error)) return mensajeConexion;

  // Un status 0 corresponde a un fallo de red, no a una respuesta de la API.
  if (error.status === 0) {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      return 'Sin conexión a internet en el dispositivo';
    }
    return 'No se pudo conectar con el servidor configurado. Revisa el Wi-Fi o la URL en Ajustes.';
  }

  const detalle = error.error?.detail;
  if (typeof detalle === 'string' && detalle.trim()) return detalle;

  if (Array.isArray(detalle)) {
    const mensajes = detalle
      .map((validacion) => validacion?.msg)
      .filter((mensaje): mensaje is string => Boolean(mensaje));
    if (mensajes.length) return mensajes.join(' ');
  }

  return `La API respondió con el estado ${error.status}.`;
}

function esErrorHttp(error: unknown): error is { status: number; error?: CuerpoError } {
  return (
    typeof error === 'object' &&
    error !== null &&
    'status' in error &&
    typeof (error as { status: unknown }).status === 'number'
  );
}
