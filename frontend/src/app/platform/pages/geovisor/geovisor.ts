/**
 * Geovisor: dónde está ocurriendo la moniliasis.
 *
 * Orquesta, no dibuja. El mapa vive en `MapCanvas` y aquí solo hay datos y
 * estado: territorio, incidencia del período y qué capas están encendidas.
 *
 * Hereda de `ViewState`, que trae `busy`, `error` y un `timeout(15000)` sobre
 * cada petición. Ese tiempo límite importa más de lo que parece: un
 * FeatureCollection pedido con 3G en una finca se puede quedar colgado sin
 * error, y una pantalla en blanco para siempre es peor que un aviso.
 */

import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';
import { formatearHectareas } from '../../geo/area';
import { BaseLayer, GeoFeature, Incidencia, LayerFlags, Territorio } from '../../geo/geo.models';
import { GeoService } from '../../geo/geo.service';
import {
  estiloDe,
  indexarPorParcela,
  porcentaje,
  repartoPorNivel,
  resumen,
} from '../../geo/incidence';
import { SessionService } from '../../session.service';
import { ViewState } from '../../view-state';
import { LayerPanel } from './layer-panel';
import { Legend } from './legend';
import { MapCanvas } from './map-canvas';

const CLAVE_CAPAS = 'cacao.geovisor.capas';

const CAPAS_INICIALES: LayerFlags = {
  // La incidencia es la razón por la que se abre esta pantalla: encendida.
  incidencia: true,
  parcelas: true,
  fincas: true,
  // Apagada por defecto: sin GPS propio, los puntos están en la parcela y no
  // donde se tomó la foto. Es útil, pero no debe ser lo primero que se vea.
  observaciones: false,
};

@Component({
  selector: 'app-geovisor',
  imports: [FormsModule, RouterLink, MapCanvas, LayerPanel, Legend],
  templateUrl: './geovisor.html',
  styleUrl: './geovisor.css',
})
export class GeovisorPage extends ViewState {
  private readonly geo = inject(GeoService);
  readonly session = inject(SessionService);

  readonly territorio = signal<Territorio | null>(null);
  readonly incidencia = signal<Incidencia | null>(null);
  readonly capas = signal<LayerFlags>(leerCapas());
  readonly base = signal<BaseLayer>('mapa');
  readonly seleccionada = signal<GeoFeature | null>(null);

  desde = '';
  hasta = '';

  readonly porParcela = computed(() => indexarPorParcela(this.incidencia()?.parcelas ?? []));

  readonly delimitadas = computed(() => this.territorio()?.parcelas.features ?? []);
  readonly pendientes = computed(() => this.territorio()?.sin_geometria ?? []);

  readonly hectareas = computed(() =>
    this.delimitadas().reduce((suma, f) => suma + (f.properties.area_ha ?? 0), 0),
  );

  readonly hectareasTexto = computed(() => this.hectareas().toFixed(1).replace('.', ','));

  /**
   * Reparto por nivel de lo que de verdad se ve en el mapa.
   *
   * Se calcula sobre las parcelas delimitadas, no sobre la respuesta de
   * incidencia: esa solo trae las que tuvieron observaciones en el período, así
   * que una parcela sin ninguna no aparece ahí pero sí se dibuja, en gris.
   */
  readonly reparto = computed(() =>
    repartoPorNivel(this.delimitadas().map((f) => this.porParcela().get(f.properties.id))),
  );

  /**
   * Filas para la tabla que acompaña al mapa.
   *
   * No es un extra de accesibilidad: un mapa no se puede leer con lector de
   * pantalla, no se imprime bien y no se puede ordenar. Quien necesite saber
   * qué parcela está peor lo encuentra antes aquí que mirando colores.
   */
  readonly filas = computed(() =>
    this.delimitadas()
      .map((feature) => {
        const fila = this.porParcela().get(feature.properties.id);
        return {
          id: feature.properties.id,
          codigo: feature.properties.codigo ?? '—',
          nombre: feature.properties.nombre ?? '',
          area: formatearHectareas(feature.properties.area_ha),
          severidad: fila?.severidad ?? null,
          severidadTexto: porcentaje(fila?.severidad ?? null),
          nivel: estiloDe(fila).etiqueta,
          clasificadas: fila?.clasificadas ?? 0,
          pendientes: fila?.pendientes ?? 0,
          detalle: resumen(fila),
        };
      })
      // Lo más severo arriba; las parcelas sin medir al final, no mezcladas,
      // para que nadie las confunda con parcelas de severidad cero.
      .sort((a, b) => (b.severidad ?? -1) - (a.severidad ?? -1)),
  );

  constructor() {
    super();
    this.load();
  }

  load(): void {
    this.run(
      forkJoin({
        territorio: this.geo.territorio(),
        incidencia: this.geo.incidencia(this.desde, this.hasta),
      }),
      (datos) => {
        this.territorio.set(datos.territorio);
        this.incidencia.set(datos.incidencia);
      },
    );
  }

  /** Solo el período: el territorio no cambia al mover las fechas. */
  recargarPeriodo(): void {
    this.run(this.geo.incidencia(this.desde, this.hasta), (datos) => this.incidencia.set(datos));
  }

  alternar(capa: keyof LayerFlags): void {
    const siguiente = { ...this.capas(), [capa]: !this.capas()[capa] };
    this.capas.set(siguiente);
    guardarCapas(siguiente);
  }

  cambiarBase(base: BaseLayer): void {
    this.base.set(base);
  }

  seleccionar(feature: GeoFeature): void {
    this.seleccionada.set(feature);
  }

  detalleSeleccion(): string {
    const feature = this.seleccionada();
    if (!feature) return '';
    return resumen(this.porParcela().get(feature.properties.id));
  }
}

/**
 * Las capas elegidas se recuerdan por navegador. Es una comodidad, no un dato:
 * cualquier fallo de lectura se traga en silencio y se vuelve al estado inicial
 * —en modo privado o con el almacenamiento bloqueado, `localStorage` lanza.
 */
function leerCapas(): LayerFlags {
  try {
    const guardado = localStorage.getItem(CLAVE_CAPAS);
    if (!guardado) return { ...CAPAS_INICIALES };
    const leido = JSON.parse(guardado) as Partial<LayerFlags>;
    return { ...CAPAS_INICIALES, ...leido };
  } catch {
    return { ...CAPAS_INICIALES };
  }
}

function guardarCapas(capas: LayerFlags): void {
  try {
    localStorage.setItem(CLAVE_CAPAS, JSON.stringify(capas));
  } catch {
    // Sin persistencia el geovisor funciona igual; no hay nada que avisar.
  }
}
