/**
 * El único punto de la aplicación que habla con Leaflet.
 *
 * Todo lo imperativo —crear el mapa, construir capas, destruirlo— vive aquí, y
 * el resto del geovisor se comunica con señales. Esa frontera es lo que evita
 * los fallos típicos de mezclar una librería de mapas con Angular:
 *
 * - `map.remove()` en `onDestroy`. Sin eso, cada visita al geovisor deja
 *   listeners y teselas vivas; tras unas cuantas navegaciones el móvil se
 *   arrastra y la culpa parece ser del dispositivo.
 * - `preferCanvas: true`. Cuarenta polígonos en SVG van a tirones en un Android
 *   de gama baja, y este mapa se mira sobre todo en el campo.
 * - Un `effect()` por capa, cada uno reconstruyendo solo su propio
 *   `LayerGroup`: cambiar el período repinta la coropleta sin volver a crear
 *   los polígonos ni perder el encuadre.
 * - `ResizeObserver` → `invalidateSize()`, o el mapa se queda en gris al girar
 *   el teléfono, que es exactamente cuando alguien lo está usando.
 * - Los popups son cadenas, no componentes: Leaflet los inserta y los destruye
 *   fuera del ciclo de Angular.
 */

import {
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  effect,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import type * as Leaflet from 'leaflet';
import { formatearHectareas } from '../../geo/area';
import {
  BaseLayer,
  BoundingBox,
  GeoFeature,
  IncidenciaParcela,
  LayerFlags,
  Territorio,
} from '../../geo/geo.models';
import { estiloDe, resumen } from '../../geo/incidence';
import { LeafletModule, cargarLeaflet } from '../../geo/leaflet.loader';
import { PolygonGeometry } from '../../geo/geo.models';
import { DrawController, EstadoDibujo } from './draw-controller';

/** Qué entidad se está delimitando, en qué colección y con qué contorno de partida. */
export interface SolicitudDibujo {
  id: string;
  coleccion: 'parcelas' | 'fincas';
  geometria: PolygonGeometry | null;
}

interface CapaBase {
  url: string;
  atribucion: string;
  maxZoom: number;
}

/**
 * Capas base de teselas.
 *
 * Ninguna es de Google: su licencia no permite usarlas fuera de su propio SDK.
 * Tampoco de CARTO, que era la primera opción por su gris cálido: comprobado
 * en el navegador, sus teselas públicas ahora devuelven una imagen que dice
 * "API KEY REQUIRED" encima del mapa. Un fondo que exige registrarse y rotar
 * una clave es una dependencia que este proyecto no puede sostener.
 *
 * Las dos son de Esri, sin clave, con la misma atribución y el mismo esquema
 * de teselas, así que cambiar de fondo no cambia nada más.
 */
const CAPAS_BASE: Record<BaseLayer, CapaBase> = {
  mapa: {
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}',
    atribucion: 'Fondo &copy; Esri, HERE, Garmin, &copy; OpenStreetMap',
    maxZoom: 16,
  },
  satelite: {
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    atribucion: 'Imágenes &copy; Esri, Maxar, Earthstar Geographics',
    maxZoom: 18,
  },
};

/**
 * Encuadre de respaldo cuando no hay nada delimitado: El Oro, entre Machala y
 * Pasaje. Solo se ve en una base recién creada, pero importa que sea la
 * provincia del proyecto — abrir el mapa a 250 km de las parcelas hace pensar
 * que algo está roto antes de haber empezado.
 */
const CENTRO_POR_DEFECTO: [number, number] = [-3.3, -79.87];
const ZOOM_POR_DEFECTO = 11;

const escapar = (texto: string | null | undefined): string =>
  (texto ?? '').replace(
    /[&<>"']/g,
    (caracter) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[caracter]!,
  );

@Component({
  selector: 'app-map-canvas',
  template: `<div
    #lienzo
    class="lienzo"
    role="application"
    [attr.aria-label]="etiqueta()"
    [class.cargando]="!listo()"
  ></div>`,
  styles: `
    :host {
      display: block;
      position: relative;
    }
    .lienzo {
      width: 100%;
      height: 100%;
      min-height: 320px;
      background: var(--surface-sunken);
    }
    .lienzo.cargando::after {
      content: 'Cargando el mapa…';
      position: absolute;
      inset: 0;
      display: grid;
      place-items: center;
      color: var(--muted);
      font-size: var(--text-sm);
    }
  `,
})
export class MapCanvas {
  readonly territorio = input<Territorio | null>(null);
  readonly incidencia = input<Map<string, IncidenciaParcela>>(new Map());
  readonly capas = input.required<LayerFlags>();
  readonly base = input<BaseLayer>('mapa');
  /** `null` sale del modo dibujo; un objeto entra en él. */
  readonly solicitudDibujo = input<SolicitudDibujo | null>(null);
  readonly seleccionada = output<GeoFeature>();
  readonly trazadoCambiado = output<EstadoDibujo>();

  readonly listo = signal(false);
  private readonly lienzo = viewChild.required<ElementRef<HTMLDivElement>>('lienzo');

  private L: LeafletModule | null = null;
  private mapa: Leaflet.Map | null = null;
  private teselas: Leaflet.TileLayer | null = null;
  private readonly grupos = new Map<string, Leaflet.LayerGroup>();
  private encuadrado: string | null = null;
  private dibujo: DrawController | null = null;

  constructor() {
    const destroy = inject(DestroyRef);

    afterNextRender(() => {
      void this.iniciar();
    });

    destroy.onDestroy(() => {
      this.destruido = true;
      this.esperandoMedidas?.disconnect();
      this.observador?.disconnect();
      // Leaflet no se limpia solo: sin esto quedan listeners de `resize` y
      // peticiones de teselas en vuelo por cada visita al geovisor.
      this.dibujo?.destruir();
      this.mapa?.remove();
      this.mapa = null;
    });

    // Un efecto por capa. Cada uno vacía y rellena solo su propio grupo, para
    // que repintar la coropleta no toque los polígonos ni el encuadre.
    effect(() => this.pintarFincas());
    effect(() => this.pintarParcelas());
    effect(() => this.pintarIncidencia());
    effect(() => this.pintarObservaciones());
    effect(() => this.cambiarBase());
    effect(() => this.encuadrar());
    effect(() => this.sincronizarDibujo());
  }

  etiqueta(): string {
    const total = this.territorio()?.parcelas.features.length ?? 0;
    return total
      ? `Mapa con ${total} parcelas delimitadas. Debajo hay una tabla con los mismos datos.`
      : 'Mapa del territorio. Todavía no hay parcelas delimitadas.';
  }

  private observador: ResizeObserver | null = null;

  /**
   * Espera a que el contenedor tenga medidas antes de seguir.
   *
   * Leaflet lee el tamaño del elemento al construir el mapa y al crear el
   * renderizador de lienzo, y no vuelve a mirarlo por su cuenta. Con un
   * contenedor de 0×0 —el panel todavía sin repartir el espacio, una pestaña
   * en segundo plano, un acordeón cerrado— salen dos averías a la vez: el
   * lienzo se crea de ancho cero, así que el primer trazado de los polígonos
   * cae en la nada, y `fitBounds` calcula el zoom contra una caja vacía y
   * devuelve el máximo. El mapa aparece en blanco y parece que no hay datos.
   *
   * Medido en un panel colapsado: contenedor 0×0, lienzo de ancho 0 y el mapa
   * en zoom 16 —el máximo que se le permite— sobre menos de dos kilómetros.
   * `invalidateSize` arregla después el tamaño, pero nadie vuelve a encuadrar,
   * así que la vista se queda donde la dejó el cálculo imposible. Esperar aquí
   * evita las dos averías de raíz.
   */
  private esperarMedidas(elemento: HTMLElement): Promise<void> {
    if (elemento.clientWidth > 0 && elemento.clientHeight > 0) return Promise.resolve();
    return new Promise((resolver) => {
      const observador = new ResizeObserver(() => {
        if (elemento.clientWidth > 0 && elemento.clientHeight > 0) {
          observador.disconnect();
          resolver();
        }
      });
      observador.observe(elemento);
      this.esperandoMedidas = observador;
    });
  }

  private esperandoMedidas: ResizeObserver | null = null;
  private destruido = false;

  private async iniciar(): Promise<void> {
    const L = await cargarLeaflet();
    if (!this.lienzo() || this.destruido) return;
    await this.esperarMedidas(this.lienzo().nativeElement);
    // La espera puede resolverse después de abandonar la página.
    if (this.destruido || !this.lienzo()) return;
    this.L = L;
    this.mapa = L.map(this.lienzo().nativeElement, {
      center: CENTRO_POR_DEFECTO,
      zoom: ZOOM_POR_DEFECTO,
      // Lienzo en vez de SVG: decenas de polígonos sobre un teléfono modesto.
      preferCanvas: true,
      zoomControl: true,
      attributionControl: true,
    });
    this.cambiarBase();
    this.listo.set(true);

    // Al girar el teléfono o abrir el panel de capas el contenedor cambia de
    // tamaño y Leaflet no se da cuenta por sí mismo: el mapa queda en gris.
    this.observador = new ResizeObserver(() => {
      this.mapa?.invalidateSize();
      // También reintenta el encuadre: si el primero ocurrió con el
      // contenedor sin medir, `encuadrar` no se dio por hecho y este es el
      // momento en que por fin hay tamaño con el que calcular el zoom.
      this.encuadrar();
    });
    this.observador.observe(this.lienzo().nativeElement);

    this.encuadrar();
    this.repintarCapas();
    this.dibujo = new DrawController(L, this.mapa, (estado) => this.trazadoCambiado.emit(estado));
    this.sincronizarDibujo();
  }

  private dibujando: string | null = null;

  /** Entra o sale del modo dibujo según lo que pida la página. */
  private sincronizarDibujo(): void {
    const solicitud = this.solicitudDibujo();
    if (!this.dibujo) return;
    if (!solicitud) {
      this.dibujando = null;
      if (this.dibujo.activo()) this.dibujo.cancelar();
      return;
    }
    // Reiniciar solo al cambiar de parcela. Sin esta guarda, cualquier otra
    // señal que haga correr el efecto volvería a cargar el contorno original y
    // borraría el trazado que la persona lleva hecho.
    const clave = `${solicitud.coleccion}:${solicitud.id}`;
    if (this.dibujando === clave) return;
    this.dibujando = clave;
    this.dibujo.iniciar(solicitud.geometria);
  }

  /**
   * Devuelve al mapa un trazado que no se llegó a guardar.
   *
   * Lo llama la página tras un 409: el dibujo sigue en memoria y se puede
   * reintentar con la versión recargada, en vez de volver a trazarlo entero.
   */
  recuperarTrazado(vertices: [number, number][]): void {
    this.dibujo?.recuperar(vertices);
  }

  /** Vértices del trazado en curso, para conservarlos ante un conflicto. */
  trazadoEnCurso(): [number, number][] {
    return this.dibujo?.verticesActuales() ?? [];
  }

  /** Color real de un token del sistema de diseño, resuelto por el navegador. */
  private color(token: string): string {
    const valor = getComputedStyle(document.documentElement).getPropertyValue(token).trim();
    return valor || '#63746a';
  }

  private grupo(nombre: string): Leaflet.LayerGroup | null {
    if (!this.L || !this.mapa) return null;
    let grupo = this.grupos.get(nombre);
    if (!grupo) {
      grupo = this.L.layerGroup().addTo(this.mapa);
      this.grupos.set(nombre, grupo);
    }
    grupo.clearLayers();
    return grupo;
  }

  private cambiarBase(): void {
    const eleccion = this.base();
    if (!this.L || !this.mapa) return;
    const definicion = CAPAS_BASE[eleccion];
    this.teselas?.remove();
    this.teselas = this.L.tileLayer(definicion.url, {
      attribution: definicion.atribucion,
      maxZoom: definicion.maxZoom,
    }).addTo(this.mapa);
    this.teselas.bringToBack();
  }

  private pintarFincas(): void {
    // Todas las señales se leen arriba, antes de cualquier salida anticipada.
    // Es una regla, no un estilo: un `effect` solo se suscribe a lo que llega a
    // leer, y la primera pasada ocurre antes de que el mapa exista. Si una
    // lectura quedara detrás de un `return`, esa dependencia no se registraría
    // nunca y la capa dejaría de responder a su interruptor para siempre.
    const datos = this.territorio();
    const visible = this.capas().fincas;
    const grupo = this.grupo('fincas');
    if (!grupo || !this.L || !datos || !visible) return;

    for (const feature of datos.fincas.features) {
      const capa =
        feature.geometry.type === 'Point'
          ? this.L.circleMarker(this.aLatLng(feature.geometry.coordinates), {
              radius: 7,
              color: this.color('--copper'),
              weight: 2,
              fillColor: this.color('--surface'),
              fillOpacity: 1,
            })
          : this.L.geoJSON(feature.geometry, {
              style: {
                color: this.color('--copper'),
                weight: 2,
                // Discontinuo: el contorno de la finca es contexto, no el dato.
                dashArray: '6 4',
                fill: false,
              },
            });
      capa.bindPopup(
        `<strong>${escapar(feature.properties.nombre)}</strong><br>` +
          `Finca ${escapar(feature.properties.codigo)}<br>` +
          `${formatearHectareas(feature.properties.area_ha)}`,
      );
      grupo.addLayer(capa);
    }
  }

  private pintarParcelas(): void {
    const datos = this.territorio();
    const { parcelas, incidencia } = this.capas();
    const grupo = this.grupo('parcelas');
    // Con la coropleta encendida los polígonos neutros estorbarían debajo.
    if (!grupo || !this.L || !datos || !parcelas || incidencia) return;

    for (const feature of datos.parcelas.features) {
      grupo.addLayer(this.poligonoDeParcela(feature, this.color('--line-strong'), 0.35, false));
    }
  }

  private pintarIncidencia(): void {
    const datos = this.territorio();
    const filas = this.incidencia();
    const visible = this.capas().incidencia;
    const grupo = this.grupo('incidencia');
    if (!grupo || !this.L || !datos || !visible) return;

    for (const feature of datos.parcelas.features) {
      const estilo = estiloDe(filas.get(feature.properties.id));
      grupo.addLayer(
        this.poligonoDeParcela(
          feature,
          this.color(estilo.token),
          // Sin relleno, no con un relleno tenue. Medido: el cobre de
          // "media" y el gris de "sin datos" tienen contraste 1,00 entre sí
          // —luminancia idéntica—, así que en escala de grises o con daltonismo
          // no se distinguirían por color de ninguna manera. Dejar ver el mapa
          // a través es una diferencia de clase, no de tono, y esa sí se ve
          // siempre: lo que hay debajo es terreno sin medir.
          estilo.sinRelleno ? 0 : 0.45,
          estilo.sinRelleno,
          filas.get(feature.properties.id),
        ),
      );
    }
  }

  private poligonoDeParcela(
    feature: GeoFeature,
    color: string,
    opacidad: number,
    discontinuo: boolean,
    fila?: IncidenciaParcela,
  ): Leaflet.Layer {
    const capa = this.L!.geoJSON(feature.geometry, {
      style: {
        color,
        weight: 2,
        opacity: 0.9,
        fillColor: color,
        fillOpacity: opacidad,
        fill: opacidad > 0,
        ...(discontinuo ? { dashArray: '3 5', weight: 2.5 } : {}),
      },
    });
    capa.bindPopup(
      `<strong>${escapar(feature.properties.codigo)}</strong> ${escapar(feature.properties.nombre)}<br>` +
        `${formatearHectareas(feature.properties.area_ha)}<br>` +
        `${escapar(resumen(fila))}`,
    );
    capa.on('click', () => this.seleccionada.emit(feature));
    return capa;
  }

  private pintarObservaciones(): void {
    const datos = this.territorio();
    const filas = this.incidencia();
    const visible = this.capas().observaciones;
    const grupo = this.grupo('observaciones');
    if (!grupo || !this.L || !datos || !visible) return;

    for (const feature of datos.parcelas.features) {
      const fila = filas.get(feature.properties.id);
      if (!fila?.observaciones) continue;
      const centro = this.centroDe(feature);
      if (!centro) continue;
      grupo.addLayer(
        this.L.marker(centro, {
          icon: this.L.divIcon({
            className: 'marca-observaciones',
            html: `<span>${fila.observaciones}</span>`,
            iconSize: [28, 28],
          }),
        })
          // Decir dónde está el dato es obligatorio: las observaciones no
          // guardan GPS propio todavía, así que este punto es la parcela, no
          // el sitio exacto donde se tomó la fotografía. Fingir precisión
          // sería el peor error que este mapa podría cometer.
          .bindPopup(
            `<strong>${fila.observaciones} observaciones</strong><br>` +
              `${escapar(feature.properties.codigo)}<br>` +
              '<em>Ubicación de la parcela, no del punto exacto de la fotografía.</em>',
          ),
      );
    }
  }

  private aLatLng(posicion: [number, number]): [number, number] {
    // GeoJSON va [lon, lat]; Leaflet espera [lat, lon]. Invertirlo es el error
    // clásico y manda las parcelas de Los Ríos al golfo de Guinea.
    return [posicion[1], posicion[0]];
  }

  private centroDe(feature: GeoFeature): [number, number] | null {
    if (!this.L) return null;
    if (feature.geometry.type === 'Point') return this.aLatLng(feature.geometry.coordinates);
    const limites = this.L.geoJSON(feature.geometry).getBounds();
    if (!limites.isValid()) return null;
    const centro = limites.getCenter();
    return [centro.lat, centro.lng];
  }

  private encuadrar(): void {
    const caja = this.territorio()?.bbox ?? null;
    if (!this.L || !this.mapa || !caja) return;

    // Encuadrar contra un contenedor todavía sin tamaño es peor que no
    // encuadrar: Leaflet calcula el zoom a partir del ancho y el alto, y con
    // cero devuelve el máximo permitido. El mapa se quedaba en zoom 16 mirando
    // menos de dos kilómetros de campo vacío, con las parcelas fuera de
    // pantalla y el lienzo en blanco; parecía que no había datos.
    //
    // No se marca como encuadrado en ese caso, así que el `ResizeObserver`
    // vuelve a llamar aquí en cuanto el contenedor tiene medidas de verdad.
    const contenedor = this.mapa.getContainer();
    if (contenedor.clientWidth < 50 || contenedor.clientHeight < 50) return;

    const clave = caja.join(',');
    // Después de la primera vez (o de que cambie el territorio) no se
    // reencuadra: hacerlo en cada repintado le quitaría el mapa de las manos a
    // quien está navegándolo.
    if (this.encuadrado === clave) return;
    this.encuadrado = clave;
    this.mapa.invalidateSize({ animate: false });
    this.mapa.fitBounds(this.limitesDe(caja), { padding: [24, 24], maxZoom: 16 });
  }

  /** Reconstruye los cuatro grupos de capas con la vista actual. */
  private repintarCapas(): void {
    this.pintarFincas();
    this.pintarParcelas();
    this.pintarIncidencia();
    this.pintarObservaciones();
  }

  private limitesDe(caja: BoundingBox): Leaflet.LatLngBoundsExpression {
    const [oeste, sur, este, norte] = caja;
    return [
      [sur, oeste],
      [norte, este],
    ];
  }
}
