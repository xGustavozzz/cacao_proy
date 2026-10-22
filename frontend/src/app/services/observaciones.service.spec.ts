import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { Observacion } from '../models/observacion';
import { RespuestaObservaciones } from '../models/paginacion';
import { ObservacionesService, TAMANO_PAGINA } from './observaciones.service';

describe('ObservacionesService', () => {
  let servicio: ObservacionesService;
  let http: HttpTestingController;

  const observacion: Observacion = {
    id: '651f2b7c8a1e4d0012ab34ef',
    parcela: { id: '651f2b7c8a1e4d0012ab34cd', codigo: 'PAR-001', nombre: 'Parcela demostrativa 1' },
    fecha: '2026-10-21T15:04:05Z',
    notas: 'Notas de prueba',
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

  const respuestaPaginada: RespuestaObservaciones = {
    items: [observacion],
    total: 1,
    page: 1,
    page_size: 20,
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    servicio = TestBed.inject(ObservacionesService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
  });

  it('lista observaciones con la paginación por defecto', () => {
    servicio.listar().subscribe();

    const peticion = http.expectOne(
      (req) => req.url === '/api/observaciones' && req.method === 'GET',
    );
    expect(peticion.request.params.get('page')).toBe('1');
    expect(peticion.request.params.get('page_size')).toBe(String(TAMANO_PAGINA));
    expect(peticion.request.params.has('parcela_id')).toBe(false);
    peticion.flush(respuestaPaginada);
  });

  it('envía los filtros de parcela y rango de fechas en UTC', () => {
    servicio
      .listar({
        parcela_id: '651f2b7c8a1e4d0012ab34cd',
        fecha_desde: '2026-10-01',
        fecha_hasta: '2026-10-31',
        page: 3,
      })
      .subscribe();

    const peticion = http.expectOne(
      (req) => req.url === '/api/observaciones' && req.method === 'GET',
    );
    expect(peticion.request.params.get('parcela_id')).toBe('651f2b7c8a1e4d0012ab34cd');
    expect(peticion.request.params.get('fecha_desde')).toBe('2026-10-01');
    expect(peticion.request.params.get('fecha_hasta')).toBe('2026-10-31');
    expect(peticion.request.params.get('page')).toBe('3');
    peticion.flush(respuestaPaginada);
  });

  it('devuelve la respuesta paginada con items, total, page y page_size', () => {
    let resultado: RespuestaObservaciones | undefined;
    servicio.listar().subscribe((respuesta) => (resultado = respuesta));

    http.expectOne((req) => req.url === '/api/observaciones').flush(respuestaPaginada);

    expect(resultado?.total).toBe(1);
    expect(resultado?.page).toBe(1);
    expect(resultado?.page_size).toBe(20);
    expect(resultado?.items[0].resultado.estado).toBe('pendiente_modelo');
  });

  it('mantiene page y page_size cuando no hay coincidencias', () => {
    let resultado: RespuestaObservaciones | undefined;
    servicio.listar({ page: 2 }).subscribe((respuesta) => (resultado = respuesta));

    http
      .expectOne((req) => req.url === '/api/observaciones')
      .flush({ items: [], total: 0, page: 2, page_size: 20 });

    expect(resultado?.items).toEqual([]);
    expect(resultado?.total).toBe(0);
    expect(resultado?.page).toBe(2);
    expect(resultado?.page_size).toBe(20);
  });

  it('obtiene el detalle codificando el identificador en la ruta', () => {
    let resultado: Observacion | undefined;
    servicio.obtener('651f2b7c8a1e4d0012ab34ef').subscribe((detalle) => (resultado = detalle));

    http.expectOne('/api/observaciones/651f2b7c8a1e4d0012ab34ef').flush(observacion);

    expect(resultado?.id).toBe('651f2b7c8a1e4d0012ab34ef');
    expect(resultado?.imagen_url).toBe(observacion.imagen_url);
  });

  it('propaga el 404 cuando la observación no existe', () => {
    let estado = 0;
    servicio
      .obtener('651f2b7c8a1e4d0012ab0000')
      .subscribe({ error: (error) => (estado = error.status) });

    http
      .expectOne('/api/observaciones/651f2b7c8a1e4d0012ab0000')
      .flush({ detail: 'Observación no encontrada.' }, { status: 404, statusText: 'Not Found' });

    expect(estado).toBe(404);
  });

  it('envía FormData con las claves exactas imagen, parcela_id y notas', () => {
    const archivo = new File(['contenido'], 'mazorca.jpg', { type: 'image/jpeg' });
    servicio.crear('651f2b7c8a1e4d0012ab34cd', archivo, 'Mazorca con manchas').subscribe();

    const peticion = http.expectOne((req) => req.method === 'POST' && req.url === '/api/observaciones');

    const datos = peticion.request.body as FormData;
    expect(datos instanceof FormData).toBe(true);
    expect(datos.get('imagen')).toBe(archivo);
    expect(datos.get('parcela_id')).toBe('651f2b7c8a1e4d0012ab34cd');
    expect(datos.get('notas')).toBe('Mazorca con manchas');

    peticion.flush(observacion, { status: 201, statusText: 'Created' });
  });

  it('no fija manualmente el Content-Type de la carga multipart', () => {
    const archivo = new File(['contenido'], 'mazorca.png', { type: 'image/png' });
    servicio.crear('651f2b7c8a1e4d0012ab34cd', archivo, '').subscribe();

    const peticion = http.expectOne((req) => req.method === 'POST');
    expect(peticion.request.headers.has('Content-Type')).toBe(false);

    peticion.flush(observacion, { status: 201, statusText: 'Created' });
  });

  it('envía notas vacías como cadena cuando no se escriben notas', () => {
    const archivo = new File(['contenido'], 'mazorca.jpg', { type: 'image/jpeg' });
    servicio.crear('651f2b7c8a1e4d0012ab34cd', archivo, '').subscribe();

    const peticion = http.expectOne((req) => req.method === 'POST');
    expect((peticion.request.body as FormData).get('notas')).toBe('');

    peticion.flush(observacion, { status: 201, statusText: 'Created' });
  });
});
