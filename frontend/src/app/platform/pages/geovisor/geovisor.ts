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

import { Component, DestroyRef, computed, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { forkJoin, timeout } from 'rxjs';
import { formatearHectareas } from '../../geo/area';
import {
  BaseLayer,
  FincaSinGeometria,
  GeoFeature,
  Incidencia,
  LayerFlags,
  ParcelaSinGeometria,
  PolygonGeometry,
  Territorio,
} from '../../geo/geo.models';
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
import { mensajeDeError } from '../../../utils/errores-api';
import { DestinoImportacion, ImportPanel } from './import-panel';
import { LayerPanel } from './layer-panel';
import { Legend } from './legend';
import { EstadoDibujo } from './draw-controller';
import { MapCanvas, SolicitudDibujo } from './map-canvas';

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
  imports: [FormsModule, RouterLink, MapCanvas, LayerPanel, Legend, ImportPanel],
  templateUrl: './geovisor.html',
  styleUrl: './geovisor.css',
})
export class GeovisorPage extends ViewState {
  private readonly geo = inject(GeoService);
  private readonly destruccion = inject(DestroyRef);
  readonly session = inject(SessionService);

  readonly territorio = signal<Territorio | null>(null);
  readonly incidencia = signal<Incidencia | null>(null);
  readonly capas = signal<LayerFlags>(leerCapas());
  readonly base = signal<BaseLayer>('mapa');
  readonly seleccionada = signal<GeoFeature | null>(null);

  /** Solo administradores delimitan; el resto ve el mapa en lectura. */
  readonly puedeDelimitar = computed(() => this.session.user()?.rol === 'administrador');

  readonly mapa = viewChild(MapCanvas);
  readonly solicitudDibujo = signal<SolicitudDibujo | null>(null);
  readonly trazado = signal<EstadoDibujo | null>(null);
  readonly nombreDibujada = signal('');
  /** Versión con la que se guardará; se refresca tras un conflicto. */
  private versionDibujada = 1;

  readonly areaTrazada = computed(() => formatearHectareas(this.trazado()?.areaHa ?? 0));

  readonly importando = signal(false);

  /**
   * Destinos posibles de una importación: primero lo que falta por delimitar.
   *
   * Las ya delimitadas también aparecen, marcadas, porque reimportar un
   * contorno corregido es un caso real; lo que no puede pasar es que alguien
   * sustituya una sin darse cuenta.
   */
  readonly destinos = computed<DestinoImportacion[]>(() => [
    ...this.pendientes().map((p) => ({
      id: p.id,
      etiqueta: `${p.codigo ?? ''} · ${p.nombre ?? ''}`.trim(),
      version: p.version,
      delimitada: false,
    })),
    ...this.delimitadas().map((f) => ({
      id: f.properties.id,
      etiqueta: `${f.properties.codigo ?? ''} · ${f.properties.nombre ?? ''}`.trim(),
      version: f.properties.version,
      delimitada: true,
    })),
  ]);
  readonly puedeGuardar = computed(() => !!this.trazado()?.geometria && !this.busy());

  desde = '';
  hasta = '';

  readonly porParcela = computed(() => indexarPorParcela(this.incidencia()?.parcelas ?? []));

  readonly delimitadas = computed(() => this.territorio()?.parcelas.features ?? []);
  readonly pendientes = computed(() => this.territorio()?.sin_geometria ?? []);

  /**
   * Fincas sin contorno dentro del FeatureCollection del territorio.
   *
   * Se conserva su versión porque el borrado y el dibujo pasan por el mismo
   * bloqueo optimista que las parcelas.
   */
  readonly fincasPendientes = computed<FincaSinGeometria[]>(() => {
    const t = this.territorio();
    return t?.fincas_sin_geometria ?? [];
  });

  /** Solo un anillo simple se puede editar con el dibujador de vértices. */
  esRedibujable(feature: GeoFeature): feature is GeoFeature & { geometry: PolygonGeometry } {
    return feature.geometry.type === 'Polygon' && feature.geometry.coordinates.length === 1;
  }

  /**
   * Mensaje para un contorno que el dibujador no puede rehacer: los polígonos
   * con huecos o varias partes tienen su propio aviso; cualquier otro tipo
   * (p. ej. un `Point`) no admite edición de vértice a vértice.
   */
  textoNoRedibujable(feature: GeoFeature): string {
    const geometria = feature.geometry;
    const huecosOVariasPartes =
      geometria.type === 'MultiPolygon' ||
      (geometria.type === 'Polygon' && geometria.coordinates.length > 1);
    if (!huecosOVariasPartes) {
      return 'Este tipo de contorno no admite edición de vértice a vértice.';
    }
    return (
      'Este contorno tiene huecos o varias partes y no se puede editar vértice a vértice. ' +
      'Para cambiarlo, impórtalo de nuevo desde un archivo o dibuja uno nuevo desde cero.'
    );
  }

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

  load(alTerminar?: () => void): void {
    this.run(
      forkJoin({
        territorio: this.geo.territorio(),
        incidencia: this.geo.incidencia(this.desde, this.hasta),
      }),
      (datos) => {
        this.territorio.set(datos.territorio);
        this.incidencia.set(datos.incidencia);
        alTerminar?.();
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

  alternarImportacion(): void {
    this.importando.update((valor) => !valor);
  }

  terminarImportacion(guardados: number): void {
    if (guardados > 0) {
      this.notice.set(
        guardados === 1 ? 'Se importó 1 contorno.' : `Se importaron ${guardados} contornos.`,
      );
      this.importando.set(false);
    }
    this.load();
  }

  seleccionar(feature: GeoFeature): void {
    // Seleccionar no debe sacar del modo dibujo: con el dedo es fácil tocar un
    // polígono vecino a mitad de trazado.
    if (this.solicitudDibujo()) return;
    this.seleccionada.set(feature);
  }

  // ---------- Delimitar ----------

  /** Empieza a dibujar una parcela que todavía no tiene contorno. */
  delimitar(parcela: ParcelaSinGeometria): void {
    this.empezar(parcela.id, parcela.codigo ?? '', parcela.version, null, 'parcelas');
  }

  /** Empieza a dibujar una finca que todavía no tiene contorno. */
  delimitarFinca(finca: FincaSinGeometria): void {
    this.empezar(finca.id, finca.codigo ?? '', finca.version, null, 'fincas');
  }

  /**
   * Vuelve a dibujar una geometría ya delimitada, partiendo de su contorno.
   *
   * El dibujador solo maneja un anillo: abrir un `Polygon` con huecos o un
   * `MultiPolygon` y volver a guardarlo borraría las partes que no se mostraron.
   * Se bloquea y se dice cómo rehacerlo sin perder datos.
   */
  redibujar(feature: GeoFeature): void {
    if (!this.esRedibujable(feature)) {
      this.error.set(this.textoNoRedibujable(feature));
      return;
    }
    this.empezar(
      feature.properties.id,
      feature.properties.codigo ?? '',
      feature.properties.version,
      feature.geometry,
      feature.properties.tipo === 'finca' ? 'fincas' : 'parcelas',
    );
  }

  private empezar(
    id: string,
    codigo: string,
    version: number,
    geometria: PolygonGeometry | null,
    coleccion: 'parcelas' | 'fincas',
  ) {
    this.nombreDibujada.set(codigo);
    this.versionDibujada = version;
    this.error.set('');
    this.notice.set('');
    this.solicitudDibujo.set({ id, coleccion, geometria });
  }

  cambiarTrazado(estado: EstadoDibujo): void {
    this.trazado.set(estado);
    // `DrawController` emite `inactivo` al pulsar Escape; sin esto el panel
    // seguiría en modo dibujo aunque el mapa ya hubiera salido de él.
    if (estado.modo === 'inactivo' && this.solicitudDibujo()) {
      this.cancelarDibujo();
    }
  }

  cancelarDibujo(): void {
    this.solicitudDibujo.set(null);
    this.trazado.set(null);
    this.nombreDibujada.set('');
  }

  /**
   * Borra el contorno de una finca o parcela enviando `geometria: null` a su
   * colección. El registro y sus observaciones quedan intactos; solo desaparece
   * del mapa y vuelve a la lista de pendientes.
   */
  borrarContorno(feature: GeoFeature): void {
    const coleccion = feature.properties.tipo === 'finca' ? 'fincas' : 'parcelas';
    const codigo = feature.properties.codigo ?? '';
    const etiqueta = `${codigo} · ${feature.properties.nombre ?? ''}`.trim();
    if (
      !window.confirm(
        `¿Borrar el contorno de ${etiqueta}? El registro y sus observaciones se conservan.`,
      )
    ) {
      return;
    }
    this.busy.set(true);
    this.error.set('');
    this.notice.set('');
    this.geo
      .guardar(coleccion, feature.properties.id, feature.properties.version, null)
      .pipe(timeout(15000), takeUntilDestroyed(this.destruccion))
      .subscribe({
        next: () => {
          this.busy.set(false);
          this.seleccionada.set(null);
          this.notice.set(`Contorno de ${etiqueta} borrado.`);
          this.load();
        },
        error: (fallo: unknown) => {
          this.busy.set(false);
          const mensaje = mensajeDeError(fallo, 'No se pudo borrar el contorno.');
          const conflicto =
            typeof fallo === 'object' &&
            fallo !== null &&
            (fallo as { status?: number }).status === 409;
          // Ante un 409 los datos locales ya no sirven: se recargan y el aviso
          // se pone después, porque `load()` limpia `error` al empezar.
          this.load(() =>
            this.error.set(
              conflicto
                ? mensaje + ' Alguien cambió el registro; se recargaron los datos actuales.'
                : mensaje,
            ),
          );
        },
      });
  }

  /**
   * Guarda el contorno dibujado.
   *
   * No usa `run()` como el resto de la página porque aquí hace falta distinguir
   * el 409 del bloqueo optimista: ante un conflicto no basta con enseñar el
   * error, hay que recargar la versión y devolver el trazado al mapa. Perder
   * diez minutos de dibujo porque otro administrador tocó la misma parcela
   * mientras tanto sería motivo suficiente para no volver a usar esta pantalla.
   */
  guardarTrazado(): void {
    const solicitud = this.solicitudDibujo();
    const geometria = this.trazado()?.geometria;
    if (!solicitud || !geometria) return;
    const enCurso = this.mapa()?.trazadoEnCurso() ?? [];

    this.busy.set(true);
    this.error.set('');
    this.geo
      .guardar(solicitud.coleccion, solicitud.id, this.versionDibujada, geometria)
      .pipe(timeout(15000), takeUntilDestroyed(this.destruccion))
      .subscribe({
        next: (guardada) => {
          this.busy.set(false);
          this.notice.set(
            `${this.nombreDibujada()} delimitada: ${formatearHectareas(guardada.area_ha)}.`,
          );
          this.cancelarDibujo();
          this.load();
        },
        error: (fallo: unknown) => {
          this.busy.set(false);
          const mensaje = mensajeDeError(fallo, 'No se pudo guardar el contorno.');
          const conflicto =
            typeof fallo === 'object' &&
            fallo !== null &&
            (fallo as { status?: number }).status === 409;
          if (!conflicto) {
            this.error.set(mensaje);
            return;
          }
          this.error.set(mensaje + ' Tu trazado se conserva; vuelve a guardarlo.');
          this.refrescarVersionYRecuperar(solicitud.coleccion, solicitud.id, enCurso);
        },
      });
  }

  /** Tras un conflicto: versión nueva del servidor, trazado intacto del usuario. */
  private refrescarVersionYRecuperar(
    coleccion: 'parcelas' | 'fincas',
    id: string,
    vertices: [number, number][],
  ): void {
    this.geo
      .territorio()
      .pipe(timeout(15000), takeUntilDestroyed(this.destruccion))
      .subscribe({
        next: (territorio) => {
          this.territorio.set(territorio);
          // La entidad puede estar en cualquiera de las dos listas: si todavía
          // no tiene contorno no aparece entre las dibujadas, y buscarla solo
          // ahí dejaría la versión vieja y el reintento fallaría igual.
          let version: number | undefined;
          if (coleccion === 'fincas') {
            version =
              territorio.fincas.features.find((f) => f.properties.id === id)?.properties.version ??
              territorio.fincas_sin_geometria.find((f) => f.id === id)?.version;
          } else {
            version =
              territorio.parcelas.features.find((f) => f.properties.id === id)?.properties.version ??
              territorio.sin_geometria.find((p) => p.id === id)?.version;
          }
          if (version) this.versionDibujada = version;
          this.mapa()?.recuperarTrazado(vertices);
        },
        error: () => {
          // El trazado es lo único irreemplazable; se devuelve igualmente.
          this.mapa()?.recuperarTrazado(vertices);
        },
      });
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

