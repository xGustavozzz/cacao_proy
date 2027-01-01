/**
 * Importar contornos desde un archivo delimitado por otros.
 *
 * Son siempre dos pasos, nunca uno. Primero el servidor valida y dice qué
 * mide cada geometría, sin escribir nada; después la persona empareja cada una
 * con su parcela y confirma, y el guardado pasa por los mismos `PATCH` que el
 * dibujo a mano, con su versionado y su auditoría.
 *
 * Esa separación es la decisión de seguridad de esta parte: la importación no
 * abre un camino de escritura que esquive `update()`. Y el emparejamiento es
 * manual a propósito —una heurística por nombre o cercanía acertaría casi
 * siempre, y el casi significa atribuir los síntomas de una parcela a otra, que
 * es un error que se descubre mucho después, cuando ya se decidió algo con él.
 */

import { Component, DestroyRef, computed, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { concatMap, from, toArray } from 'rxjs';
import { Geometry } from '../../geo/geo.models';
import { GeoService } from '../../geo/geo.service';
import { ErrorDeImportacion, leerGeometrias } from '../../geo/kml';
import { formatearHectareas } from '../../geo/area';

interface Candidata {
  nombre: string;
  geometria: Geometry;
  valida: boolean;
  error: string | null;
  areaHa: number | null;
  /** Parcela elegida por la persona; vacío mientras no elija. */
  parcelaId: string;
}

/** Destino posible de una geometría importada. */
export interface DestinoImportacion {
  id: string;
  etiqueta: string;
  version: number;
  delimitada: boolean;
}

@Component({
  selector: 'app-import-panel',
  template: `
    <p class="eyebrow">Importar</p>
    <p class="muted">
      Sube un .kml de Google Earth o un .geojson. Si el archivo es .kmz, descomprímelo antes. Se
      comprueba antes de guardar nada, y cada contorno lo asignas tú a su parcela.
    </p>

    <label class="archivo">
      <span>Archivo de contornos</span>
      <input type="file" accept=".kml,.kmz,.geojson,.json" (change)="elegirArchivo($event)" />
    </label>

    @if (aviso()) {
      <p class="error" role="alert">{{ aviso() }}</p>
    }
    @if (ocupado()) {
      <p role="status">Comprobando el archivo…</p>
    }

    @if (candidatas().length) {
      <p class="resumen">
        {{ validas() }} de {{ candidatas().length }} contornos utilizables.
        @if (validas() < candidatas().length) {
          Los demás se descartan.
        }
      </p>
      <ul class="candidatas">
        @for (candidata of candidatas(); track $index) {
          <li [class.invalida]="!candidata.valida">
            <p class="titulo">
              {{ candidata.nombre || 'Contorno ' + ($index + 1) }}
              <small>{{ formatear(candidata.areaHa) }}</small>
            </p>
            @if (candidata.valida) {
              <label>
                <span class="visualmente-oculto">Parcela de destino</span>
                <select
                  [value]="candidata.parcelaId"
                  (change)="asignar($index, $any($event.target).value)"
                >
                  <option value="">Sin asignar</option>
                  @for (destino of destinos(); track destino.id) {
                    <option [value]="destino.id">
                      {{ destino.etiqueta }}{{ destino.delimitada ? ' (ya delimitada)' : '' }}
                    </option>
                  }
                </select>
              </label>
            } @else {
              <p class="error">{{ candidata.error }}</p>
            }
          </li>
        }
      </ul>

      <div class="acciones">
        <button type="button" [disabled]="!asignadas() || ocupado()" (click)="confirmar()">
          Guardar {{ asignadas() }}
          @if (asignadas() === 1) {
            contorno
          } @else {
            contornos
          }
        </button>
        <button type="button" class="secondary" (click)="limpiar()">Descartar</button>
      </div>
      @if (reemplazos()) {
        <p class="muted">
          {{ reemplazos() }} de las parcelas elegidas ya tienen contorno; se sustituirá por el
          importado.
        </p>
      }
    }
  `,
  styles: `
    :host {
      display: block;
    }
    .muted,
    .resumen {
      font-size: var(--text-xs);
      line-height: var(--leading-snug);
      color: var(--muted);
    }
    .resumen {
      margin-top: var(--space-4);
      color: var(--ink);
    }
    .archivo {
      display: grid;
      gap: var(--space-2);
      margin: var(--space-4) 0;
      font-size: var(--text-sm);
      font-weight: 600;
    }
    .candidatas {
      list-style: none;
      margin: var(--space-3) 0;
      padding: 0;
      display: grid;
      gap: var(--space-3);
    }
    .candidatas li {
      padding: var(--space-3);
      border: var(--border-hairline) solid var(--line);
      border-radius: var(--radius-sharp);
      background: var(--surface-sunken);
    }
    .candidatas li.invalida {
      border-left: var(--border-accent) solid var(--danger-line);
    }
    .titulo {
      display: flex;
      justify-content: space-between;
      gap: var(--space-3);
      margin: 0 0 var(--space-2);
      font-size: var(--text-sm);
    }
    .titulo small {
      color: var(--muted);
      font-variant-numeric: tabular-nums;
    }
    .candidatas label {
      margin: 0;
    }
    .acciones {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-2);
      margin-top: var(--space-4);
    }
  `,
})
export class ImportPanel {
  private readonly geo = inject(GeoService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly limiteBytes = 2 * 1024 * 1024;

  readonly destinos = input.required<DestinoImportacion[]>();
  readonly importado = output<number>();

  readonly candidatas = signal<Candidata[]>([]);
  readonly aviso = signal('');
  readonly ocupado = signal(false);

  readonly validas = computed(() => this.candidatas().filter((c) => c.valida).length);
  readonly asignadas = computed(() => this.candidatas().filter((c) => c.parcelaId).length);
  readonly reemplazos = computed(
    () =>
      this.candidatas().filter(
        (c) => c.parcelaId && this.destinos().find((d) => d.id === c.parcelaId)?.delimitada,
      ).length,
  );

  /**
   * Asigna la parcela destino reemplazando el arreglo entero.
   *
   * Mutar la candidata en su sitio sería lo natural con `[(ngModel)]`, pero la
   * lista vive en una señal: cambiar un campo por dentro no cambia la
   * referencia, los `computed` que cuentan las asignadas no se recalculan y el
   * botón de guardar se queda deshabilitado para siempre.
   */
  asignar(indice: number, parcelaId: string): void {
    this.candidatas.update((lista) =>
      lista.map((candidata, i) => (i === indice ? { ...candidata, parcelaId } : candidata)),
    );
  }

  formatear(hectareas: number | null): string {
    return hectareas === null ? '' : formatearHectareas(hectareas);
  }

  limpiar(): void {
    this.candidatas.set([]);
    this.aviso.set('');
  }

  async elegirArchivo(evento: Event): Promise<void> {
    const entrada = evento.target as HTMLInputElement;
    const archivo = entrada.files?.[0];
    if (!archivo) return;
    if (this.ocupado()) {
      entrada.value = '';
      return;
    }
    this.limpiar();
    if (archivo.size > this.limiteBytes) {
      this.aviso.set('El archivo supera el límite de 2 MiB. Divide el archivo o reduce su tamaño.');
      entrada.value = '';
      return;
    }
    this.ocupado.set(true);
    try {
      const leidas = leerGeometrias(archivo.name, await archivo.text());
      this.previsualizar(leidas);
    } catch (error) {
      this.ocupado.set(false);
      this.aviso.set(
        error instanceof ErrorDeImportacion
          ? error.message
          : 'No se pudo leer el archivo. Comprueba que sea un .kml o .geojson válido.',
      );
    } finally {
      // Permite volver a elegir el mismo archivo tras corregirlo.
      entrada.value = '';
    }
  }

  /** El servidor dice qué es válido y cuánto mide. Aquí no se decide nada. */
  private previsualizar(leidas: { nombre: string; geometria: Geometry }[]): void {
    this.geo
      .previsualizarImportacion(leidas.map((g) => g.geometria))
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (respuesta) => {
          this.ocupado.set(false);
          this.candidatas.set(
            respuesta.resultados.flatMap((resultado, indice) => {
              const leida = leidas[indice];
              if (!leida) return [];
              return [
                {
                  nombre: leida.nombre,
                  // La geometría normalizada del servidor es la que conviene enviar.
                  geometria: resultado.geometria ?? leida.geometria,
                  valida: resultado.valida,
                  error: resultado.error,
                  areaHa: resultado.area_ha ?? null,
                  parcelaId: '',
                },
              ];
            }),
          );
          if (!respuesta.validas) {
            this.aviso.set('Ningún contorno del archivo es utilizable. Revisa los motivos.');
          }
        },
        error: () => {
          this.ocupado.set(false);
          this.aviso.set('No se pudo comprobar el archivo. Intenta de nuevo.');
        },
      });
  }

  /**
   * Guarda los contornos asignados, uno detrás de otro.
   *
   * Secuencial y no en paralelo: `_audit_outbox` admite 32 eventos por
   * documento y una ráfaga podría agotarlo, dejando la escritura en un 503 que
   * pide reconciliar la auditoría.
   */
  confirmar(): void {
    const elegidas = this.candidatas().filter((c) => c.parcelaId && c.valida);
    if (!elegidas.length) return;
    this.ocupado.set(true);
    this.aviso.set('');

    from(elegidas)
      .pipe(
        concatMap((candidata) => {
          const destino = this.destinos().find((d) => d.id === candidata.parcelaId)!;
          return this.geo.guardar(
            'parcelas',
            destino.id,
            destino.version,
            candidata.geometria,
            'importacion',
          );
        }),
        toArray(),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (guardadas) => {
          this.ocupado.set(false);
          this.limpiar();
          this.importado.emit(guardadas.length);
        },
        error: (error: unknown) => {
          this.ocupado.set(false);
          const conflicto =
            typeof error === 'object' &&
            error !== null &&
            (error as { status?: number }).status === 409;
          // Al ir en orden, lo anterior sí quedó guardado. Decirlo evita que
          // alguien repita la importación entera y duplique el trabajo.
          this.aviso.set(
            conflicto
              ? 'Una de las parcelas cambió mientras importabas. Los contornos anteriores sí se ' +
                  'guardaron: recarga y vuelve a subir solo los que falten.'
              : 'La importación se interrumpió. Los contornos anteriores sí se guardaron.',
          );
          this.importado.emit(0);
        },
      });
  }
}
