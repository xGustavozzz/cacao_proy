/**
 * Dibujo y edición de polígonos sobre Leaflet, sin librería de terceros.
 *
 * `leaflet-draw` lleva sin mantenimiento desde 2017 y su accesibilidad es nula;
 * `geoman-free` pesa más que Leaflet entero. Aquí hacen falta tres gestos
 * —poner un vértice, moverlo, quitarlo— y escribirlos cuesta menos que
 * domesticar cualquiera de los dos.
 *
 * No es un componente de Angular: es una clase que `MapCanvas` instancia y
 * conduce. El dibujo es puro estado imperativo sobre el mapa, y envolverlo en
 * plantillas solo añadiría una capa que traducir en los dos sentidos.
 *
 * Los vértices son marcadores del panel de marcadores, no `circleMarker`: con
 * `preferCanvas` los círculos se pintan en el lienzo y ahí no se pueden
 * arrastrar ni enfocar con el teclado.
 */

import type * as Leaflet from 'leaflet';
import { GeoPosition, PolygonGeometry } from '../../geo/geo.models';
import { anilloAGeometria, puntoMedio, verticesDeGeometria } from '../../geo/ring';
import { areaDeTrazado } from '../../geo/area';
import type { LeafletModule } from '../../geo/leaflet.loader';

export type ModoDibujo = 'inactivo' | 'trazando' | 'editando';

export interface EstadoDibujo {
  modo: ModoDibujo;
  vertices: number;
  areaHa: number;
  /** `null` mientras el trazado no sea un polígono válido. */
  geometria: PolygonGeometry | null;
  problema: string | null;
}

/** Radio cómodo para un dedo; `--tap-target` son 44 px de caja total. */
const RADIO_VERTICE = 11;
const RADIO_FANTASMA = 9;

const VACIO: EstadoDibujo = {
  modo: 'inactivo',
  vertices: 0,
  areaHa: 0,
  geometria: null,
  problema: null,
};

export class DrawController {
  private modo: ModoDibujo = 'inactivo';
  private vertices: GeoPosition[] = [];
  private readonly capa: Leaflet.LayerGroup;
  private contorno: Leaflet.Polyline | null = null;

  constructor(
    private readonly L: LeafletModule,
    private readonly mapa: Leaflet.Map,
    private readonly alCambiar: (estado: EstadoDibujo) => void,
  ) {
    this.capa = L.layerGroup().addTo(mapa);
    this.mapa.on('click', this.alPulsarMapa);
    document.addEventListener('keydown', this.alTeclear);
  }

  destruir(): void {
    this.mapa.off('click', this.alPulsarMapa);
    document.removeEventListener('keydown', this.alTeclear);
    this.capa.remove();
  }

  /**
   * Entra en modo dibujo. Con una geometría previa se edita; sin ella se traza
   * desde cero.
   */
  iniciar(geometria?: PolygonGeometry | null): void {
    this.vertices = geometria ? verticesDeGeometria(geometria) : [];
    this.modo = this.vertices.length ? 'editando' : 'trazando';
    this.mapa.getContainer().style.cursor = 'crosshair';
    this.redibujar();
  }

  /** Sale del modo dibujo y descarta el trazado en curso. */
  cancelar(): void {
    this.modo = 'inactivo';
    this.vertices = [];
    this.mapa.getContainer().style.cursor = '';
    this.capa.clearLayers();
    this.contorno = null;
    this.alCambiar({ ...VACIO });
  }

  activo(): boolean {
    return this.modo !== 'inactivo';
  }

  /**
   * Vuelve a cargar el mismo trazado tras un conflicto de versión.
   *
   * Es la razón de que el controlador no se destruya al fallar un guardado:
   * perder diez minutos de dibujo porque otro administrador tocó la parcela
   * mientras tanto haría que nadie volviera a usar esta pantalla.
   */
  recuperar(vertices: GeoPosition[]): void {
    this.vertices = vertices.map((p) => [p[0], p[1]] as GeoPosition);
    this.modo = this.vertices.length ? 'editando' : 'trazando';
    this.redibujar();
  }

  verticesActuales(): GeoPosition[] {
    return this.vertices.map((p) => [p[0], p[1]] as GeoPosition);
  }

  // ---------- Gestos ----------

  private readonly alPulsarMapa = (evento: Leaflet.LeafletMouseEvent): void => {
    if (this.modo === 'inactivo') return;
    this.vertices.push([evento.latlng.lng, evento.latlng.lat]);
    if (this.modo === 'trazando' && this.vertices.length >= 3) this.modo = 'editando';
    this.redibujar();
  };

  private readonly alTeclear = (evento: KeyboardEvent): void => {
    // Escape siempre cancela: es lo que cualquiera intenta primero al verse
    // atrapado en un modo que no sabe cómo abandonar.
    if (evento.key === 'Escape' && this.modo !== 'inactivo') {
      evento.preventDefault();
      this.cancelar();
    }
  };

  private moverVertice(indice: number, posicion: GeoPosition): void {
    this.vertices[indice] = posicion;
    this.redibujar();
  }

  private quitarVertice(indice: number): void {
    // Por debajo de tres vértices deja de haber polígono; es mejor impedir el
    // gesto que dejar el trazado en un estado del que no se puede guardar.
    if (this.vertices.length <= 3) return;
    this.vertices.splice(indice, 1);
    this.redibujar();
  }

  private insertarVertice(indice: number, posicion: GeoPosition): void {
    this.vertices.splice(indice + 1, 0, posicion);
    this.redibujar();
  }

  // ---------- Pintado ----------

  private color(token: string): string {
    return getComputedStyle(document.documentElement).getPropertyValue(token).trim() || '#204e3a';
  }

  private aLatLng(posicion: GeoPosition): [number, number] {
    return [posicion[1], posicion[0]];
  }

  private redibujar(): void {
    this.capa.clearLayers();
    const estado = this.evaluar();

    if (this.vertices.length >= 2) {
      const camino = this.vertices.map((p) => this.aLatLng(p));
      this.contorno = this.L.polyline(this.vertices.length >= 3 ? [...camino, camino[0]] : camino, {
        color: this.color(estado.problema ? '--danger' : '--accent'),
        weight: 2,
        dashArray: estado.geometria ? undefined : '6 4',
        ...(estado.geometria
          ? { fill: true, fillColor: this.color('--accent'), fillOpacity: 0.15 }
          : {}),
      });
      this.capa.addLayer(this.contorno);
    }

    this.pintarCruce(estado);
    this.pintarFantasmas();
    this.pintarVertices();
    this.alCambiar(estado);
  }

  /** Resalta en rojo las dos aristas que se cruzan, si las hay. */
  private pintarCruce(estado: { cruce?: [number, number] | null }): void {
    const indices = estado.cruce ?? null;
    if (!indices) return;
    const cerrado = [...this.vertices, this.vertices[0]];
    for (const i of indices) {
      if (!cerrado[i] || !cerrado[i + 1]) continue;
      this.capa.addLayer(
        this.L.polyline([this.aLatLng(cerrado[i]), this.aLatLng(cerrado[i + 1])], {
          color: this.color('--danger'),
          weight: 5,
          opacity: 0.85,
        }),
      );
    }
  }

  private pintarVertices(): void {
    this.vertices.forEach((posicion, indice) => {
      const marcador = this.L.marker(this.aLatLng(posicion), {
        draggable: true,
        keyboard: true,
        title: `Vértice ${indice + 1} de ${this.vertices.length}. Arrastra para moverlo, doble clic para quitarlo.`,
        icon: this.L.divIcon({
          className: 'vertice-dibujo',
          html: '<span></span>',
          iconSize: [RADIO_VERTICE * 2, RADIO_VERTICE * 2],
          iconAnchor: [RADIO_VERTICE, RADIO_VERTICE],
        }),
      });
      marcador.on('drag', (evento) => {
        const punto = (evento.target as Leaflet.Marker).getLatLng();
        this.vertices[indice] = [punto.lng, punto.lat];
        this.actualizarContorno();
      });
      marcador.on('dragend', (evento) => {
        const punto = (evento.target as Leaflet.Marker).getLatLng();
        this.moverVertice(indice, [punto.lng, punto.lat]);
      });
      marcador.on('dblclick', (evento) => {
        this.L.DomEvent.stop(evento);
        this.quitarVertice(indice);
      });
      this.capa.addLayer(marcador);
    });
  }

  /**
   * Puntos intermedios para insertar vértices.
   *
   * Solo cuando el polígono ya está cerrado: mientras se traza, un fantasma
   * entre el último punto y el primero invita a pulsarlo y rompe el trazado.
   */
  private pintarFantasmas(): void {
    if (this.vertices.length < 3) return;
    for (let i = 0; i < this.vertices.length; i += 1) {
      const siguiente = this.vertices[(i + 1) % this.vertices.length];
      const medio = puntoMedio(this.vertices[i], siguiente);
      const marcador = this.L.marker(this.aLatLng(medio), {
        title: 'Añadir un vértice aquí',
        icon: this.L.divIcon({
          className: 'vertice-fantasma',
          html: '<span></span>',
          iconSize: [RADIO_FANTASMA * 2, RADIO_FANTASMA * 2],
          iconAnchor: [RADIO_FANTASMA, RADIO_FANTASMA],
        }),
      });
      marcador.on('click', (evento) => {
        this.L.DomEvent.stop(evento);
        this.insertarVertice(i, medio);
      });
      this.capa.addLayer(marcador);
    }
  }

  /** Repintado ligero durante el arrastre: solo la línea, no los marcadores. */
  private actualizarContorno(): void {
    if (!this.contorno) return;
    const camino = this.vertices.map((p) => this.aLatLng(p));
    this.contorno.setLatLngs(this.vertices.length >= 3 ? [...camino, camino[0]] : camino);
    this.alCambiar(this.evaluar());
  }

  private evaluar(): EstadoDibujo & { cruce?: [number, number] | null } {
    const area = areaDeTrazado(this.vertices);
    if (this.vertices.length < 3) {
      return {
        modo: this.modo,
        vertices: this.vertices.length,
        areaHa: area,
        geometria: null,
        problema: null, // Todavía no es un error: aún se está trazando.
        cruce: null,
      };
    }
    const resultado = anilloAGeometria(this.vertices);
    return resultado.valido
      ? {
          modo: this.modo,
          vertices: resultado.vertices,
          areaHa: area,
          geometria: resultado.geometria,
          problema: null,
          cruce: null,
        }
      : {
          modo: this.modo,
          vertices: this.vertices.length,
          areaHa: area,
          geometria: null,
          problema: resultado.motivo,
          cruce: resultado.cruce,
        };
  }
}
