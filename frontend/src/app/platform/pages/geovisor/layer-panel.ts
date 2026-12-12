/**
 * Panel de capas. Presentacional: no sabe que existe Leaflet.
 *
 * Son casillas y botones de radio nativos a propósito. Un panel de capas hecho
 * con `div`s y `click` se ve igual y deja fuera a quien navega con teclado o
 * lector de pantalla, que en un mapa ya tiene poco a lo que agarrarse.
 */

import { Component, input, output } from '@angular/core';
import { BaseLayer, LayerFlags } from '../../geo/geo.models';

type Capa = keyof LayerFlags;

@Component({
  selector: 'app-layer-panel',
  template: `
    <fieldset>
      <legend>Fondo</legend>
      <div class="opciones">
        @for (opcion of fondos; track opcion.valor) {
          <label class="radio">
            <input
              type="radio"
              name="fondo"
              [value]="opcion.valor"
              [checked]="base() === opcion.valor"
              (change)="baseCambiada.emit(opcion.valor)"
            />
            <span>{{ opcion.etiqueta }}</span>
          </label>
        }
      </div>
    </fieldset>

    <fieldset>
      <legend>Capas</legend>
      <div class="opciones">
        @for (capa of definiciones; track capa.clave) {
          <label class="check">
            <input
              type="checkbox"
              [checked]="capas()[capa.clave]"
              (change)="alternada.emit(capa.clave)"
            />
            <span>
              {{ capa.etiqueta }}
              <small>{{ capa.ayuda }}</small>
            </span>
          </label>
        }
      </div>
    </fieldset>
  `,
  styles: `
    :host {
      display: grid;
      gap: var(--space-5);
    }
    fieldset {
      border: var(--border-hairline) solid var(--line);
      border-radius: var(--radius-sharp);
      padding: var(--space-3) var(--space-4) var(--space-4);
      margin: 0;
    }
    legend {
      font-size: var(--text-micro);
      text-transform: uppercase;
      letter-spacing: var(--tracking-caps);
      color: var(--muted);
      padding: 0 var(--space-2);
    }
    .opciones {
      display: grid;
      gap: var(--space-1);
    }
    label {
      display: flex;
      align-items: start;
      gap: var(--space-3);
      min-height: var(--tap-target);
      padding: var(--space-2) 0;
      margin: 0;
      font-size: var(--text-sm);
      font-weight: 400;
      cursor: pointer;
    }
    label input {
      width: 20px;
      min-height: 20px;
      margin-top: 2px;
      flex: none;
    }
    label small {
      display: block;
      color: var(--muted);
      font-size: var(--text-xs);
      line-height: var(--leading-snug);
    }
  `,
})
export class LayerPanel {
  readonly capas = input.required<LayerFlags>();
  readonly base = input<BaseLayer>('mapa');
  readonly alternada = output<Capa>();
  readonly baseCambiada = output<BaseLayer>();

  readonly fondos: { valor: BaseLayer; etiqueta: string }[] = [
    { valor: 'mapa', etiqueta: 'Mapa' },
    { valor: 'satelite', etiqueta: 'Satélite' },
  ];

  readonly definiciones: { clave: Capa; etiqueta: string; ayuda: string }[] = [
    { clave: 'incidencia', etiqueta: 'Incidencia', ayuda: 'Colorea cada parcela por severidad' },
    { clave: 'parcelas', etiqueta: 'Parcelas', ayuda: 'Contorno neutro, sin color' },
    { clave: 'fincas', etiqueta: 'Fincas', ayuda: 'Límite del predio, como contexto' },
    {
      clave: 'observaciones',
      etiqueta: 'Observaciones',
      ayuda: 'Cuántas hay, situadas en la parcela',
    },
  ];
}
