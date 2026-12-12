/**
 * Leyenda de la coropleta.
 *
 * La nota del final no es un adorno legal. Un mapa de colores invita a leerse
 * como prevalencia real de campo, y alguien podría decidir una fumigación con
 * él. El índice sale solo de las fotografías que el modelo alcanzó a
 * clasificar, el propio modelo exige revisión humana, y nada de esto mide área
 * afectada. Decirlo donde se mira el color es la única forma de que se lea.
 *
 * Por el mismo motivo "sin clasificar" aparece en la leyenda como un estado
 * propio, no como un hueco: es información —hay trabajo pendiente—, no ausencia
 * de enfermedad.
 */

import { Component, input } from '@angular/core';
import { Incidencia, NivelIncidencia } from '../../geo/geo.models';
import { ETIQUETA_NIVEL, NIVELES, TOKEN_POR_NIVEL } from '../../geo/incidence';

@Component({
  selector: 'app-legend',
  template: `
    <p class="eyebrow">Severidad</p>
    <ul>
      @for (nivel of niveles; track nivel) {
        <li>
          <span class="muestra" [style.background]="'var(' + token(nivel) + ')'"></span>
          <span class="etiqueta">{{ etiqueta(nivel) }}</span>
          <span class="rango">{{ rango(nivel) }}</span>
          <span class="conteo">{{ reparto()[nivel] }}</span>
        </li>
      }
      <li>
        <span class="muestra vacia"></span>
        <span class="etiqueta">Sin clasificar</span>
        <span class="rango">no medible</span>
        <span class="conteo">{{ reparto().sinDatos }}</span>
      </li>
    </ul>
    <p class="nota">{{ datos()?.nota }}</p>
  `,
  styles: `
    :host {
      display: block;
    }
    ul {
      list-style: none;
      margin: var(--space-3) 0 0;
      padding: 0;
      display: grid;
      gap: var(--space-1);
    }
    li {
      display: grid;
      grid-template-columns: 16px 1fr auto auto;
      align-items: center;
      gap: var(--space-3);
      padding: var(--space-1) 0;
      font-size: var(--text-sm);
    }
    .muestra {
      width: 16px;
      height: 16px;
      border: var(--border-hairline) solid var(--line-strong);
      border-radius: var(--radius-sharp);
    }
    /* Sin relleno y punteada, igual que en el mapa: la muestra tiene que
       enseñar exactamente lo que se verá sobre el terreno. */
    .muestra.vacia {
      background: none;
      border: 2px dotted var(--incidencia-sin-datos);
    }
    .rango,
    .conteo {
      color: var(--muted);
      font-size: var(--text-xs);
      font-variant-numeric: tabular-nums;
    }
    .conteo {
      min-width: 2ch;
      text-align: right;
      color: var(--ink);
    }
    .nota {
      margin: var(--space-4) 0 0;
      padding-top: var(--space-3);
      border-top: var(--border-hairline) solid var(--line);
      color: var(--muted);
      font-size: var(--text-xs);
      line-height: var(--leading-snug);
    }
  `,
})
export class Legend {
  readonly datos = input<Incidencia | null>(null);
  /**
   * Conteo por nivel de las parcelas que están en el mapa. Lo calcula la
   * página, que es quien sabe cuántas se dibujan; la leyenda solo lo enseña.
   */
  readonly reparto = input.required<Record<NivelIncidencia | 'sinDatos', number>>();

  readonly niveles = NIVELES;

  token(nivel: NivelIncidencia): string {
    return TOKEN_POR_NIVEL[nivel];
  }

  etiqueta(nivel: NivelIncidencia): string {
    return ETIQUETA_NIVEL[nivel];
  }

  /** Los cortes los decide el servidor; la leyenda los enseña, no los fija. */
  rango(nivel: NivelIncidencia): string {
    const cortes = this.datos()?.cortes;
    if (!cortes) return '';
    const porcentaje = (valor: number) => `${Math.round(valor * 100)} %`;
    if (nivel === 'bajo') return `< ${porcentaje(cortes.bajo)}`;
    if (nivel === 'medio') return `${porcentaje(cortes.bajo)} – ${porcentaje(cortes.medio)}`;
    if (nivel === 'alto') return `${porcentaje(cortes.medio)} – ${porcentaje(cortes.alto)}`;
    return `≥ ${porcentaje(cortes.alto)}`;
  }
}
