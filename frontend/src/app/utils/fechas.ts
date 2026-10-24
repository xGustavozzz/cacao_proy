import { Injectable } from '@angular/core';

/**
 * Formatea fechas UTC recibidas de la API para mostrarlas en la interfaz.
 *
 * El contrato define las fechas en UTC (ISO 8601 para la fecha de la
 * observación y `YYYY-MM-DD` para los filtros por día). La presentación
 * indica siempre la zona horaria para evitar interpretaciones erróneas.
 */

/**
 * Interpreta la fecha ISO del contrato como UTC cuando no trae zona.
 *
 * El contrato define la fecha en UTC, pero una fecha ISO sin sufijo (`Z` u
 * offset) se interpretaría como hora local. Se añade `Z` para respetar el
 * contrato aunque el backend omita la zona.
 */
function analizarFechaUtc(fechaIso: string): Date {
  const conZona = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(fechaIso) ? fechaIso : `${fechaIso}Z`;
  return new Date(conZona);
}

/** Fecha y hora local con la zona indicada explícitamente. */
export function formatearFechaHora(fechaIso: string): string {
  const fecha = analizarFechaUtc(fechaIso);
  if (Number.isNaN(fecha.getTime())) return fechaIso;

  const fechaHora = new Intl.DateTimeFormat('es-EC', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(fecha);

  return `${fechaHora} (${zonaHoraria()})`;
}

/** Nombre de la zona horaria del navegador, o UTC si no se puede determinar. */
export function zonaHoraria(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
}

/** Fecha del filtro por día, definida en UTC por el contrato. */
export function formatearDiaUtc(fechaUtc: string): string {
  const fecha = new Date(`${fechaUtc}T00:00:00Z`);
  if (Number.isNaN(fecha.getTime())) return fechaUtc;

  const dia = new Intl.DateTimeFormat('es-EC', {
    dateStyle: 'medium',
    timeZone: 'UTC',
  }).format(fecha);

  return `${dia} (UTC)`;
}

@Injectable({ providedIn: 'root' })
export class FechasService {
  /** Fecha y hora local de una observación, con su zona horaria. */
  fechaHora(fechaIso: string): string {
    return formatearFechaHora(fechaIso);
  }

  /** Día UTC del filtro, sin conversión de zona. */
  diaUtc(fechaUtc: string): string {
    return formatearDiaUtc(fechaUtc);
  }
}
