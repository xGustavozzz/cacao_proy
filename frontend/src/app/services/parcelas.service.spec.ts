import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { Parcela } from '../models/parcela';
import { ParcelasService } from './parcelas.service';

describe('ParcelasService', () => {
  let servicio: ParcelasService;
  let http: HttpTestingController;

  const parcelaSimulada: Parcela = {
    id: '651f2b7c8a1e4d0012ab34cd',
    codigo: 'PAR-001',
    nombre: 'Parcela demostrativa 1',
    ubicacion: 'Escenario simulado',
    simulada: true,
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    servicio = TestBed.inject(ParcelasService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
  });

  it('consulta las parcelas en la ruta relativa /api/parcelas', () => {
    servicio.listar().subscribe();

    const peticion = http.expectOne('/api/parcelas');
    expect(peticion.request.method).toBe('GET');
    peticion.flush({ items: [parcelaSimulada] });
  });

  it('devuelve los elementos del contrato sin envoltorio', () => {
    let resultado: Parcela[] = [];
    servicio.listar().subscribe((parcelas) => (resultado = parcelas));

    http.expectOne('/api/parcelas').flush({ items: [parcelaSimulada] });

    expect(resultado.length).toBe(1);
    expect(resultado[0].codigo).toBe('PAR-001');
    expect(resultado[0].simulada).toBe(true);
  });

  it('propaga el error cuando la base de datos no está disponible', () => {
    let estado = 0;
    servicio.listar().subscribe({ error: (error) => (estado = error.status) });

    http
      .expectOne('/api/parcelas')
      .flush({ detail: 'La base de datos no está disponible.' }, { status: 503, statusText: 'Unavailable' });

    expect(estado).toBe(503);
  });
});
