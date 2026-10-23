import { etiquetaEstado } from './resultado';

describe('Etiqueta del resultado', () => {
  it('describe el estado pendiente de modelo', () => {
    expect(etiquetaEstado('pendiente_modelo')).toBe('Estado: pendiente de modelo');
  });

  it('describe el estado completado sin inventar categoría', () => {
    expect(etiquetaEstado('completado')).toBe('Estado: completado');
  });

  it('muestra el valor recibido si el estado es desconocido', () => {
    expect(etiquetaEstado('revision_manual')).toBe('Estado: revision manual');
  });
});
