import { etiquetaCategoria, etiquetaEstado, formatearPuntuacion } from './resultado';

describe('Etiqueta del resultado', () => {
  it('describe el estado pendiente de modelo', () => {
    expect(etiquetaEstado('pendiente_modelo')).toBe('Estado: pendiente de modelo');
  });

  it('describe el estado clasificado sin perder la naturaleza orientativa', () => {
    expect(etiquetaEstado('clasificado')).toBe('Estado: clasificado');
  });

  it('describe el estado completado sin inventar categoría', () => {
    expect(etiquetaEstado('completado')).toBe('Estado: completado');
  });

  it('muestra el valor recibido si el estado es desconocido', () => {
    expect(etiquetaEstado('revision_manual')).toBe('Estado: revision manual');
  });
});

describe('Etiqueta de categoría orientativa', () => {
  it('describe las clases del modelo de cacao (h0, m1, m2, m3)', () => {
    expect(etiquetaCategoria('h0')).toBe('h0 · Sin síntomas visibles');
    expect(etiquetaCategoria('m1')).toBe('m1 · Síntoma temprano (m1)');
    expect(etiquetaCategoria('m2')).toBe('m2 · Síntoma intermedio (m2)');
    expect(etiquetaCategoria('m3')).toBe('m3 · Síntoma avanzado (m3)');
  });

  it('maneja valores nulos o vacíos sin inventar categoría', () => {
    expect(etiquetaCategoria(null)).toBe('Sin categoría asignada');
    expect(etiquetaCategoria(undefined)).toBe('Sin categoría asignada');
    expect(etiquetaCategoria('   ')).toBe('Sin categoría asignada');
  });

  it('formatea cualquier categoría personalizada sustituyendo guiones bajos', () => {
    expect(etiquetaCategoria('posible_moniliasis')).toBe('posible moniliasis');
  });
});

describe('Formato de puntuación', () => {
  it('convierte una probabilidad de 0 a 1 a porcentaje con un decimal', () => {
    expect(formatearPuntuacion(0.839)).toBe('83.9 %');
    expect(formatearPuntuacion(1)).toBe('100.0 %');
    expect(formatearPuntuacion(0)).toBe('0.0 %');
  });

  it('conserva la escala si el valor ya supera 1', () => {
    expect(formatearPuntuacion(87.5)).toBe('87.5 %');
  });

  it('devuelve Sin puntuación para nulos o valores inválidos', () => {
    expect(formatearPuntuacion(null)).toBe('Sin puntuación');
    expect(formatearPuntuacion(undefined)).toBe('Sin puntuación');
    expect(formatearPuntuacion(Number.NaN)).toBe('Sin puntuación');
  });
});
