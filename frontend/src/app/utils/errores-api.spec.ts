import { mensajeDeError } from './errores-api';

/**
 * El contrato de FastAPI usa el campo `detail`, que puede llegar como texto
 * o como lista de validaciones. Estas pruebas cubren ambos casos y la
 * distinción entre un fallo de conexión y un error con respuesta.
 */
describe('mensajeDeError', () => {
  const mensajeConexion = 'No se pudo conectar con la API.';

  it('devuelve el detail cuando llega como texto', () => {
    const error = { status: 404, error: { detail: 'Observación no encontrada.' } };
    expect(mensajeDeError(error, mensajeConexion)).toBe('Observación no encontrada.');
  });

  it('une los mensajes cuando detail llega como lista de validaciones', () => {
    const error = {
      status: 422,
      error: {
        detail: [{ loc: ['body', 'notas'], msg: 'demasiado largo' }, { msg: 'imagen inválida' }],
      },
    };
    expect(mensajeDeError(error, mensajeConexion)).toBe('demasiado largo imagen inválida');
  });

  it('usa el mensaje de conexión cuando no hubo respuesta del servidor', () => {
    expect(mensajeDeError({ status: 0 }, mensajeConexion)).toBe(
      'No se pudo conectar con el servidor configurado. Revisa el Wi-Fi o la URL en Ajustes.',
    );
    expect(mensajeDeError(new ProgressEvent('error'), mensajeConexion)).toBe(mensajeConexion);
  });

  it('informa el límite de tamaño con el mensaje del servidor', () => {
    const error = { status: 413, error: { detail: 'El archivo supera los 5 MiB.' } };
    expect(mensajeDeError(error, mensajeConexion)).toContain('5 MiB');
  });

  it('mantiene un mensaje neutro cuando la respuesta no trae detail', () => {
    expect(mensajeDeError({ status: 500, error: {} }, mensajeConexion)).toBe(
      'La API respondió con el estado 500.',
    );
  });
});
