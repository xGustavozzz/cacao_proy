import { formatearDiaUtc, formatearFechaHora } from './fechas';

/**
 * El contrato define la fecha de la observación en UTC y el filtro por día
 * también en UTC. La presentación debe ser clara sobre la zona horaria.
 */
describe('Utilidades de fecha', () => {
  it('muestra la fecha y hora con la zona horaria indicada', () => {
    const texto = formatearFechaHora('2026-10-21T15:04:05Z');

    expect(texto).toContain('2026');
    expect(texto).toMatch(/\(.+\)$/);
  });

  it('indica UTC en el día del filtro', () => {
    const texto = formatearDiaUtc('2026-10-01');

    expect(texto).toContain('2026');
    expect(texto).toContain('(UTC)');
  });

  it('no altera un valor que no es una fecha válida', () => {
    expect(formatearFechaHora('sin-fecha')).toBe('sin-fecha');
    expect(formatearDiaUtc('sin-fecha')).toBe('sin-fecha');
  });
});
