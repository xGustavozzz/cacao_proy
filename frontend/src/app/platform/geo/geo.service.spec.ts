/**
 * El contrato HTTP del geovisor, fijado contra `specs/015-geovisor/contrato-api.md`.
 *
 * Importa sobre todo que la geometría se escriba en `/{coleccion}/{id}/geometria`
 * y nunca en `/{coleccion}/{id}`: ese endpoint vuelca el cuerpo completo con
 * `$set`, así que una geometría enviada por ahí —o su ausencia— borraría el
 * polígono guardado.
 */

import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideHttpClient } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { Geometry } from './geo.models';
import { GeoService } from './geo.service';

const CUADRADO: Geometry = {
  type: 'Polygon',
  coordinates: [
    [
      [-79.46, -1.02],
      [-79.4591, -1.02],
      [-79.4591, -1.0191],
      [-79.46, -1.0191],
      [-79.46, -1.02],
    ],
  ],
};

describe('GeoService', () => {
  let geo: GeoService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    geo = TestBed.inject(GeoService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('pide el territorio en una sola llamada', () => {
    geo.territorio().subscribe();
    const peticion = http.expectOne('/api/geo/territorio');
    expect(peticion.request.method).toBe('GET');
    peticion.flush({ fincas: {}, parcelas: {}, sin_geometria: [], bbox: null });
  });

  it('omite las fechas vacías en vez de mandarlas en blanco', () => {
    geo.incidencia().subscribe();
    const peticion = http.expectOne('/api/geo/incidencia');
    expect(peticion.request.params.keys()).toEqual([]);
    peticion.flush({ parcelas: [] });
  });

  it('manda solo las fechas que se hayan indicado', () => {
    geo.incidencia('2026-11-01').subscribe();
    const peticion = http.expectOne((r) => r.url === '/api/geo/incidencia');
    expect(peticion.request.params.get('fecha_desde')).toBe('2026-11-01');
    expect(peticion.request.params.has('fecha_hasta')).toBe(false);
    peticion.flush({ parcelas: [] });
  });

  it('escribe la geometría en el sub-recurso, no en el endpoint tabular', () => {
    geo.guardar('parcelas', 'abc123', 3, CUADRADO).subscribe();
    const peticion = http.expectOne('/api/parcelas/abc123/geometria');
    expect(peticion.request.method).toBe('PATCH');
    expect(peticion.request.body).toEqual({ version: 3, geometria: CUADRADO, origen: 'dibujo' });
    // Nunca el tabular: ahí un `$set` completo borraría el polígono.
    http.expectNone('/api/parcelas/abc123');
    peticion.flush({ id: 'abc123', version: 4, area_ha: 1.0014 });
  });

  it('no manda el área: la calcula el servidor', () => {
    geo.guardar('parcelas', 'abc123', 1, CUADRADO).subscribe();
    const peticion = http.expectOne('/api/parcelas/abc123/geometria');
    expect(Object.keys(peticion.request.body as object).sort()).toEqual([
      'geometria',
      'origen',
      'version',
    ]);
    peticion.flush({ id: 'abc123', version: 2 });
  });

  it('borra la geometría enviando null explícitamente', () => {
    geo.guardar('fincas', 'f1', 2, null).subscribe();
    const peticion = http.expectOne('/api/fincas/f1/geometria');
    expect(peticion.request.body).toEqual({ version: 2, geometria: null, origen: 'dibujo' });
    peticion.flush({ id: 'f1', version: 3, geometria: null, area_ha: null, centroide: null });
  });

  it('distingue el origen de una importación del de un dibujo', () => {
    geo.guardar('parcelas', 'p1', 1, CUADRADO, 'importacion').subscribe();
    const peticion = http.expectOne('/api/parcelas/p1/geometria');
    expect((peticion.request.body as { origen: string }).origen).toBe('importacion');
    peticion.flush({ id: 'p1', version: 2 });
  });

  it('la previsualización de importación no escribe: va a su propio endpoint', () => {
    geo.previsualizarImportacion([CUADRADO]).subscribe();
    const peticion = http.expectOne('/api/geo/importaciones');
    expect(peticion.request.method).toBe('POST');
    expect(peticion.request.body).toEqual({ geometrias: [CUADRADO] });
    peticion.flush({ total: 1, validas: 1, resultados: [] });
  });

  it('propaga el 409 del bloqueo optimista para que la vista guarde el trazado', () => {
    let capturado = 0;
    geo.guardar('parcelas', 'p1', 1, CUADRADO).subscribe({
      error: (error: { status: number }) => (capturado = error.status),
    });
    http
      .expectOne('/api/parcelas/p1/geometria')
      .flush({ detail: 'El registro cambió.' }, { status: 409, statusText: 'Conflict' });
    expect(capturado).toBe(409);
  });
});
