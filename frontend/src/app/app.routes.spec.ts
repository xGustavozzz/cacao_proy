import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { SessionService } from './platform/session.service';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { routes } from './app.routes';
import { DetalleObservacion } from './pages/detalle-observacion/detalle-observacion';
import { Inicio } from './pages/inicio/inicio';
import { RegistrarObservacion } from './pages/registrar-observacion/registrar-observacion';

/**
 * Orden y resolución de las rutas.
 *
 * La ruta estática `observaciones/nueva` debe resolverse antes que
 * `observaciones/:id`; de lo contrario "nueva" se trataría como un
 * identificador. También se comprueba la carga perezosa de cada página.
 */
describe('Rutas de la aplicación', () => {
  let http: HttpTestingController;

  const observacion = {
    id: '651f2b7c8a1e4d0012ab34ef',
    parcela: {
      id: '651f2b7c8a1e4d0012ab34cd',
      codigo: 'PAR-001',
      nombre: 'Parcela demostrativa 1',
    },
    fecha: '2026-10-22T12:00:00Z',
    notas: '',
    imagen_url: '/api/imagenes/6f8a1c2b-9d3e-4a5f-8b7c-1d2e3f4a5b6c.jpg',
    imagen: { formato: 'jpeg', ancho: 1280, alto: 720 },
    resultado: {
      estado: 'pendiente_modelo',
      categoria: null,
      puntuacion: null,
      modelo_version: null,
      mensaje: 'Imagen validada. Modelo de detección pendiente de integrar.',
      orientativo: true,
    },
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      providers: [
        provideRouter(routes),
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: SessionService,
          useValue: { ensure: () => Promise.resolve({ rol: 'productor', id: 'prueba' }) },
        },
      ],
    }).compileComponents();

    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
  });

  function ruta(path: string) {
    return routes.find((ruta) => ruta.path === path);
  }

  it('declara la portada y la ruta estática antes que la dinámica', () => {
    const paths = routes.map((ruta) => ruta.path);

    expect(paths[0]).toBe('');
    expect(paths.indexOf('observaciones/nueva')).toBeLessThan(paths.indexOf('observaciones/:id'));
  });

  it('carga cada página con una importación perezosa', async () => {
    await expect(ruta('')!.loadComponent!()).resolves.toBe(Inicio);
    await expect(ruta('observaciones/nueva')!.loadComponent!()).resolves.toBe(RegistrarObservacion);
    await expect(ruta('observaciones/:id')!.loadComponent!()).resolves.toBe(DetalleObservacion);
  });

  it('abre la portada en la ruta raíz', async () => {
    const harness = await RouterTestingHarness.create('/');
    http.expectOne('/api/health').flush({ status: 'ok', service: 'api' });
    harness.detectChanges();

    expect(harness.routeNativeElement?.querySelector('h1')?.textContent).toContain('observar.');
  });

  it('abre el registro en /observaciones/nueva y no lo trata como identificador', async () => {
    const harness = await RouterTestingHarness.create('/observaciones/nueva');
    http.expectOne('/api/parcelas').flush({ items: [] });
    harness.detectChanges();

    expect(harness.routeNativeElement?.querySelector('h1')?.textContent).toContain(
      'Registrar una observación',
    );
    http.expectNone((req) => req.url === '/api/observaciones/nueva');
  });

  it('abre el detalle con un identificador dinámico', async () => {
    const harness = await RouterTestingHarness.create(`/observaciones/${observacion.id}`);
    http.expectOne(`/api/observaciones/${observacion.id}`).flush(observacion);
    harness.detectChanges();

    expect(harness.routeNativeElement?.querySelector('h1')?.textContent).toContain('Observación');
    expect(harness.routeNativeElement?.textContent).toContain('PAR-001');
  });
});
