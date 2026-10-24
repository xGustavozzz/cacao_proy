import { Injectable, signal } from '@angular/core';

/**
 * Avisos breves que sobreviven a una navegación dentro de la misma sesión.
 *
 * Se usa para confirmar el registro de una observación en su detalle sin
 * confiar en el estado del historial del navegador: al recargar la página o
 * abrir un registro anterior la confirmación ya no se muestra.
 */
@Injectable({ providedIn: 'root' })
export class AvisosService {
  private readonly creadaId = signal<string | null>(null);

  /** Registra que la observación indicada se acaba de crear. */
  marcarCreada(observacionId: string): void {
    this.creadaId.set(observacionId);
  }

  /**
   * Indica si la observación se acaba de crear y consume el aviso.
   *
   * El aviso se consume una sola vez para no repetirlo si se vuelve a abrir
   * el detalle.
   */
  consumirCreada(observacionId: string): boolean {
    if (this.creadaId() !== observacionId) return false;

    this.creadaId.set(null);
    return true;
  }
}
