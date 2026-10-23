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

  it('interpreta como UTC una fecha sin zona horaria', () => {
    const sinZona = formatearFechaHora('2026-10-23T05:21:04.574000');
    const conZ = formatearFechaHora('2026-10-23T05:21:04.574Z');

    expect(sinZona).toBe(conZ);
  });

  it('respeta el offset cuando la fecha lo incluye', () => {
    const conOffset = formatearFechaHora('2026-10-23T00:21:04-05:00');
    const enUtc = formatearFechaHora('2026-10-23T05:21:04Z');

    expect(conOffset).toBe(enUtc);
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
