/**
 * Orquestación del geovisor sin arrancar Leaflet.
 *
 * El mapa se sustituye por un stub con los mismos `input()`/`output()`: acá se
 * comprueban las decisiones de la página —qué solicitud de dibujo abre, cuándo
 * cancela, a qué colección y versión escribe, y cómo reacciona a un 409—, no el
 * pintado de teselas ni los gestos del lienzo (eso vive en `draw-controller.spec.ts`).
 */

import { Component, input, output, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { User } from '../../models';
import {
  FincaSinGeometria,
  GeoFeature,
  GeoPosition,
  GeometriaGuardada,
  Incidencia,
  IncidenciaParcela,
  LayerFlags,
  PolygonGeometry,
  Territorio,
} from '../../geo/geo.models';
import { GeoService } from '../../geo/geo.service';
import { SessionService } from '../../session.service';
import { EstadoDibujo } from './draw-controller';
import { GeovisorPage } from './geovisor';
import { MapCanvas, SolicitudDibujo } from './map-canvas';

/** Sustituye a `MapCanvas`: mismos inputs/outputs, cero Leaflet. */
@Component({
  selector: 'app-map-canvas',
  template: '<div class="lienzo-falso"></div>',
})
class MapCanvasFalso {
  readonly territorio = input<Territorio | null>(null);
  readonly incidencia = input<Map<string, IncidenciaParcela>>(new Map());
  readonly capas = input.required<LayerFlags>();
  readonly base = input<'mapa' | 'satelite'>('mapa');
  readonly solicitudDibujo = input<SolicitudDibujo | null>(null);
  readonly seleccionada = output<GeoFeature>();
  readonly trazadoCambiado = output<EstadoDibujo>();

  recuperarTrazado(): void {}
  trazadoEnCurso(): [number, number][] {
    return [];
  }
}

const ADMIN: User = {
  id: 'admin',
  nombre: 'Administradora de prueba',
  email: 'admin@example.test',
  rol: 'administrador',
  activo: true,
  finca_ids: [],
  version: 1,
};

const ANILLO: GeoPosition[] = [
  [-79.46, -1.02],
  [-79.4591, -1.02],
  [-79.4591, -1.0191],
  [-79.46, -1.0191],
  [-79.46, -1.02],
];

const POLIGONO_SIMPLE: PolygonGeometry = { type: 'Polygon', coordinates: [ANILLO] };

const GUARDADA: GeometriaGuardada = {
  id: 'cualquiera',
  version: 4,
  geometria: null,
  area_ha: null,
  centroide: null,
};

const INACTIVO: EstadoDibujo = {
  modo: 'inactivo',
  vertices: 0,
  areaHa: 0,
  geometria: null,
  problema: null,
};

function territorioBase(): Territorio {
  return {
    fincas: { type: 'FeatureCollection', features: [] },
    parcelas: { type: 'FeatureCollection', features: [] },
    sin_geometria: [],
    fincas_sin_geometria: [],
    bbox: null,
  };
}

function incidenciaBase(): Incidencia {
  return {
    periodo: { desde: '2026-01-01', hasta: '2026-12-31', zona: 'El Oro' },
    parcelas: [],
    cortes: { bajo: 0.25, medio: 0.5, alto: 0.75 },
    nota: '',
  };
}

function feature(
  id: string,
  tipo: 'finca' | 'parcela',
  geometry: GeoFeature['geometry'] = POLIGONO_SIMPLE,
  version = 3,
): GeoFeature {
  return {
    type: 'Feature',
    id,
    geometry,
    properties: {
      id,
      tipo,
      codigo: `${tipo}-${id}`,
      nombre: `Nombre ${id}`,
      ubicacion: 'El Oro',
      area_ha: 1.25,
      origen: 'dibujo',
      activo: true,
      version,
    },
  };
}

function fincaPendiente(version = 7): FincaSinGeometria {
  return {
    id: 'finca-sin-contorno',
    codigo: 'FIN-009',
    nombre: 'Finca pendiente',
    ubicacion: 'Machala',
    version,
  };
}

describe('GeovisorPage: orquestación sin Leaflet', () => {
  let fixture: ComponentFixture<GeovisorPage>;
  let page: GeovisorPage;
  let territorioActual: Territorio;
  let geo: {
    territorio: ReturnType<typeof vi.fn>;
    incidencia: ReturnType<typeof vi.fn>;
    guardar: ReturnType<typeof vi.fn>;
    previsualizarImportacion: ReturnType<typeof vi.fn>;
  };

  beforeEach(async () => {
    territorioActual = territorioBase();
    geo = {
      territorio: vi.fn(() => of(territorioActual)),
      incidencia: vi.fn(() => of(incidenciaBase())),
      guardar: vi.fn(() => of(GUARDADA)),
      previsualizarImportacion: vi.fn(),
    };

    await TestBed.configureTestingModule({
      imports: [GeovisorPage],
      providers: [
        provideRouter([]),
        { provide: GeoService, useValue: geo },
        { provide: SessionService, useValue: { user: signal<User | null>(ADMIN) } },
      ],
    })
      .overrideComponent(GeovisorPage, {
        remove: { imports: [MapCanvas] },
        add: { imports: [MapCanvasFalso] },
      })
      .compileComponents();

    fixture = TestBed.createComponent(GeovisorPage);
    page = fixture.componentInstance;
    fixture.detectChanges();
  });

  afterEach(() => vi.restoreAllMocks());

  it('no monta el lienzo de Leaflet en las pruebas', () => {
    expect(fixture.nativeElement.querySelector('.lienzo-falso')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('.lienzo')).toBeNull();
  });

  it('redibujar con un Polygon de un solo anillo entra en dibujo y limpia el error', () => {
    const parcela = feature('p1', 'parcela');
    page.error.set('Aviso anterior');
    page.notice.set('Aviso anterior');

    page.redibujar(parcela);

    expect(page.solicitudDibujo()).toEqual({
      id: 'p1',
      coleccion: 'parcelas',
      geometria: POLIGONO_SIMPLE,
    });
    expect(page.nombreDibujada()).toBe('parcela-p1');
    expect(page.error()).toBe('');
    expect(page.notice()).toBe('');
  });

  it('redibujar un Polygon con huecos no entra en dibujo y avisa', () => {
    const conHueco: PolygonGeometry = {
      type: 'Polygon',
      coordinates: [ANILLO, ANILLO.slice(0, 4).reverse()],
    };
    const parcela = feature('p2', 'parcela', conHueco);

    page.redibujar(parcela);

    expect(page.solicitudDibujo()).toBeNull();
    expect(page.error()).toContain('huecos');
  });

  it('redibujar un MultiPolygon no entra en dibujo y avisa', () => {
    const multiple = feature('p3', 'parcela', {
      type: 'MultiPolygon',
      coordinates: [[ANILLO], [ANILLO]],
    });

    page.redibujar(multiple);

    expect(page.solicitudDibujo()).toBeNull();
    expect(page.error()).toContain('varias partes');
  });

  it('redibujar un Point no entra en dibujo y avisa que el tipo no admite edición de vértice a vértice', () => {
    const punto = feature('p4', 'parcela', { type: 'Point', coordinates: [-79.46, -1.02] });

    page.redibujar(punto);

    expect(page.solicitudDibujo()).toBeNull();
    expect(page.error()).toContain('Este tipo de contorno no admite edición de vértice a vértice.');
    expect(page.error()).not.toContain('huecos');
  });

  it('esRedibujable acepta solo Polygons de un anillo', () => {
    expect(page.esRedibujable(feature('p1', 'parcela', POLIGONO_SIMPLE))).toBe(true);
    expect(
      page.esRedibujable(feature('p2', 'parcela', { type: 'Polygon', coordinates: [ANILLO, ANILLO] })),
    ).toBe(false);
    expect(
      page.esRedibujable(feature('p3', 'parcela', { type: 'MultiPolygon', coordinates: [[ANILLO]] })),
    ).toBe(false);
    expect(
      page.esRedibujable(feature('p4', 'parcela', { type: 'Point', coordinates: [-79.46, -1.02] })),
    ).toBe(false);
  });

  it('cambiarTrazado con modo inactivo (Escape) cancela la solicitud activa', () => {
    const activo: EstadoDibujo = {
      modo: 'editando',
      vertices: 5,
      areaHa: 1.25,
      geometria: POLIGONO_SIMPLE,
      problema: null,
    };
    page.redibujar(feature('p1', 'parcela'));
    page.cambiarTrazado(activo);
    expect(page.trazado()).toEqual(activo);

    page.cambiarTrazado(INACTIVO);

    expect(page.solicitudDibujo()).toBeNull();
    expect(page.trazado()).toBeNull();
    expect(page.nombreDibujada()).toBe('');
  });

  it('cambiarTrazado con otro modo conserva la solicitud y actualiza el trazado', () => {
    const solicitud = { id: 'f1', coleccion: 'fincas' as const, geometria: null };
    page.delimitarFinca({ ...fincaPendiente(), id: 'f1' });
    const trazando: EstadoDibujo = {
      modo: 'trazando',
      vertices: 2,
      areaHa: 0,
      geometria: null,
      problema: null,
    };

    page.cambiarTrazado(trazando);

    expect(page.solicitudDibujo()).toEqual(solicitud);
    expect(page.trazado()).toEqual(trazando);
    expect(page.areaTrazada()).toBe('0,00 ha');
  });

  it('fincasPendientes usa fincas_sin_geometria del backend aunque fincas.features esté vacío', () => {
    const fincas = [fincaPendiente()];
    territorioActual = {
      ...territorioBase(),
      fincas_sin_geometria: fincas,
    };
    page.territorio.set(territorioActual);

    expect(page.fincasPendientes()).toEqual(fincas);
  });

  it('delimitarFinca abre el dibujo en fincas, sin geometría y con la versión de la finca', () => {
    const finca = fincaPendiente(7);

    page.delimitarFinca(finca);

    expect(page.solicitudDibujo()).toEqual({
      id: finca.id,
      coleccion: 'fincas',
      geometria: null,
    });
    expect(page.nombreDibujada()).toBe('FIN-009');
    // La versión se guarda para el PATCH: se comprueba al guardar el trazado.
    page.cambiarTrazado({
      modo: 'editando',
      vertices: 5,
      areaHa: 1.25,
      geometria: POLIGONO_SIMPLE,
      problema: null,
    });
    page.guardarTrazado();
    expect(geo.guardar).toHaveBeenCalledWith('fincas', finca.id, 7, POLIGONO_SIMPLE);
  });

  it('tras un 409 en guardarTrazado de una finca, el reintento usa la versión nueva de la finca pendiente', () => {
    const finca = fincaPendiente(1);
    territorioActual = {
      ...territorioBase(),
      fincas_sin_geometria: [finca],
    };
    geo.guardar.mockReturnValueOnce(
      throwError(() => ({ status: 409, error: { detail: 'El registro cambió.' } })),
    );
    page.delimitarFinca(finca);
    page.cambiarTrazado({
      modo: 'editando',
      vertices: 5,
      areaHa: 1.25,
      geometria: POLIGONO_SIMPLE,
      problema: null,
    });
    // El servidor ya tiene la finca con versión 2, todavía sin contorno.
    territorioActual = {
      ...territorioBase(),
      fincas_sin_geometria: [{ ...finca, version: 2 }],
    };

    page.guardarTrazado();

    expect(geo.guardar).toHaveBeenCalledWith('fincas', finca.id, 1, POLIGONO_SIMPLE);
    // El territorio recuperado muestra la finca aún pendiente con versión 2.
    expect(page.territorio()?.fincas_sin_geometria).toEqual([{ ...finca, version: 2 }]);
    // El reintento conserva el trazado y usa la versión recuperada.
    page.guardarTrazado();
    expect(geo.guardar).toHaveBeenLastCalledWith('fincas', finca.id, 2, POLIGONO_SIMPLE);
  });

  it('borrarContorno de una finca envía geometría null a fincas con id y versión', () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    const finca = feature('f1', 'finca', POLIGONO_SIMPLE, 5);
    page.seleccionada.set(finca);

    page.borrarContorno(finca);

    expect(geo.guardar).toHaveBeenCalledWith('fincas', 'f1', 5, null);
    expect(page.seleccionada()).toBeNull();
    expect(page.notice()).toContain('borrado');
    expect(page.busy()).toBe(false);
    expect(geo.territorio).toHaveBeenCalledTimes(2); // carga inicial + recarga tras borrar
  });

  it('borrarContorno de una parcela envía geometría null a parcelas con id y versión', () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    const parcela = feature('p9', 'parcela', POLIGONO_SIMPLE, 8);

    page.borrarContorno(parcela);

    expect(geo.guardar).toHaveBeenCalledWith('parcelas', 'p9', 8, null);
    expect(page.notice()).toContain('borrado');
  });

  it('borrarContorno no guarda nada si se rechaza la confirmación', () => {
    vi.spyOn(window, 'confirm').mockReturnValue(false);
    const parcela = feature('p9', 'parcela');

    page.borrarContorno(parcela);

    expect(geo.guardar).not.toHaveBeenCalled();
    expect(page.seleccionada()).toBeNull();
    expect(page.notice()).toBe('');
  });

  it('borrarContorno con 409 recarga el territorio y avisa del conflicto', () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    const recargado = { ...territorioBase(), bbox: [-80, -2, -79, -1] as [number, number, number, number] };
    geo.guardar.mockReturnValueOnce(
      throwError(() => ({ status: 409, error: { detail: 'El registro cambió.' } })),
    );
    const parcela = feature('p9', 'parcela');
    const llamadasAntes = geo.territorio.mock.calls.length;
    // El territorio del servidor cambió mientras se confirmaba el borrado.
    territorioActual = recargado;

    page.borrarContorno(parcela);

    expect(geo.territorio).toHaveBeenCalledTimes(llamadasAntes + 1);
    expect(page.territorio()).toEqual(recargado);
    expect(page.error()).toContain('El registro cambió.');
    expect(page.error()).toContain('Alguien cambió el registro; se recargaron los datos actuales.');
    expect(page.busy()).toBe(false);
  });

  it('borrarContorno con otro error muestra el mensaje sin hablar de conflicto', () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    geo.guardar.mockReturnValueOnce(
      throwError(() => ({ status: 503, error: { detail: 'Servicio no disponible.' } })),
    );
    const llamadasAntes = geo.territorio.mock.calls.length;

    page.borrarContorno(feature('p9', 'parcela'));

    expect(page.error()).toBe('Servicio no disponible.');
    expect(page.error()).not.toContain('Alguien cambió el registro');
    expect(geo.territorio).toHaveBeenCalledTimes(llamadasAntes + 1);
    expect(page.busy()).toBe(false);
  });
});
