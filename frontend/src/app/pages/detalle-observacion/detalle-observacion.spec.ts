import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';

import { Observacion } from '../../models/observacion';
import { AvisosService } from '../../services/avisos.service';
import { DetalleObservacion } from './detalle-observacion';

/**
 * Comportamiento del detalle: visualización de `pendiente_modelo` sin
 * clasificación ni puntuación inventadas, registro inexistente, carga y
 * errores con reintento.
 */
describe('DetalleObservacion', () => {
  let fixture: ComponentFixture<DetalleObservacion>;
  let http: HttpTestingController;

  const observacion: Observacion = {
    id: '651f2b7c8a1e4d0012ab34ef',
    parcela: {
      id: '651f2b7c8a1e4d0012ab34cd',
      codigo: 'PAR-001',
      nombre: 'Parcela demostrativa 1',
    },
    fecha: '2026-10-22T12:00:00Z',
    notas: 'Mazorca con manchas',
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

  async function crear(id = observacion.id, recienCreada = false): Promise<void> {
    await TestBed.configureTestingModule({
      imports: [DetalleObservacion],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { paramMap: convertToParamMap({ id }) } },
        },
      ],
    }).compileComponents();

    if (recienCreada) {
      TestBed.inject(AvisosService).marcarCreada(id);
    }

    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(DetalleObservacion);
    fixture.detectChanges();
  }

  function texto(): string {
    return fixture.nativeElement.textContent as string;
  }

  afterEach(() => {
    http.verify();
  });

  it('muestra pendiente_modelo sin clasificación ni puntuación inventadas', async () => {
    await crear();
    http.expectOne(`/api/observaciones/${observacion.id}`).flush(observacion);
    await fixture.whenStable();
    fixture.detectChanges();

    expect(texto()).toContain('Imagen registrada. Modelo de detección pendiente de integrar.');
    expect(texto()).toContain('Resultado orientativo, sujeto a revisión');
    expect(texto()).not.toMatch(/\d+ %/);
    expect(texto().toLowerCase()).not.toContain('sana');
    expect(texto().toLowerCase()).not.toContain('enferma');
    expect(texto()).not.toContain('posible_moniliasis');
  });

  it('muestra la fotografía usando la ruta relativa de imagen_url', async () => {
    await crear();
    http.expectOne(`/api/observaciones/${observacion.id}`).flush(observacion);
    await fixture.whenStable();
    fixture.detectChanges();

    const imagen: HTMLImageElement = fixture.nativeElement.querySelector('.fotografia');
    expect(imagen.getAttribute('src')).toBe(observacion.imagen_url);
  });

  it('muestra parcela, fecha, notas y metadata de la imagen', async () => {
    await crear();
    http.expectOne(`/api/observaciones/${observacion.id}`).flush(observacion);
    await fixture.whenStable();
    fixture.detectChanges();

    expect(texto()).toContain('PAR-001');
    expect(texto()).toContain('Mazorca con manchas');
    expect(texto()).toContain('1280');
    expect(texto()).toContain('720');
    expect(texto()).toContain('jpeg');
  });

  it('muestra la confirmación cuando la observación se acaba de registrar', async () => {
    await crear(observacion.id, true);
    http.expectOne(`/api/observaciones/${observacion.id}`).flush(observacion);
    await fixture.whenStable();
    fixture.detectChanges();

    expect(texto()).toContain('Observación registrada correctamente.');
  });

  it('no muestra la confirmación al abrir un registro existente', async () => {
    await crear();
    http.expectOne(`/api/observaciones/${observacion.id}`).flush(observacion);
    await fixture.whenStable();
    fixture.detectChanges();

    expect(texto()).not.toContain('Observación registrada correctamente.');
  });

  it('informa cuando la observación no existe', async () => {
    await crear('651f2b7c8a1e4d0012ab0000');
    http
      .expectOne('/api/observaciones/651f2b7c8a1e4d0012ab0000')
      .flush({ detail: 'Observación no encontrada.' }, { status: 404, statusText: 'Not Found' });
    await fixture.whenStable();
    fixture.detectChanges();

    expect(texto()).toContain('No existe una observación con ese identificador');
  });

  it('muestra un error de conexión con reintento', async () => {
    await crear();
    http.expectOne(`/api/observaciones/${observacion.id}`).error(new ProgressEvent('error'));
    await fixture.whenStable();
    fixture.detectChanges();

    expect(texto()).toContain('No se pudo conectar con el servidor configurado. Revisa el Wi-Fi o la URL en Ajustes.');

    const boton: HTMLButtonElement = fixture.nativeElement.querySelector('button');
    boton.click();
    fixture.detectChanges();

    http.expectOne(`/api/observaciones/${observacion.id}`).flush(observacion);
    await fixture.whenStable();
    fixture.detectChanges();

    expect(texto()).toContain('PAR-001');
  });

  it('distingue un 404 de un fallo de conexión', async () => {
    await crear();
    http
      .expectOne(`/api/observaciones/${observacion.id}`)
      .flush({ detail: 'No encontrada' }, { status: 404, statusText: 'Not Found' });
    await fixture.whenStable();
    fixture.detectChanges();

    expect(texto()).toContain('No existe una observación');
    expect(texto()).not.toContain('No se pudo conectar con el servidor configurado. Revisa el Wi-Fi o la URL en Ajustes.');
  });

  it('trata un identificador con formato inválido como inexistente', async () => {
    await crear();
    http
      .expectOne(`/api/observaciones/${observacion.id}`)
      .flush(
        { detail: 'El identificador de observación no es válido.' },
        { status: 422, statusText: 'Unprocessable Entity' },
      );
    await fixture.whenStable();
    fixture.detectChanges();

    expect(texto()).toContain('No existe una observación');
    expect(texto()).not.toContain('No se pudo conectar con el servidor configurado. Revisa el Wi-Fi o la URL en Ajustes.');
  });

  it('muestra categoría sugerida, confianza, versión y revisión obligatoria cuando el estado es clasificado', async () => {
    const observacionClasificada: Observacion = {
      ...observacion,
      resultado: {
        estado: 'clasificado',
        categoria: 'm1',
        puntuacion: 0.839,
        modelo_version: 'efficientnet_b0-unfrozen-last-block-augment',
        mensaje: 'Resultado orientativo de un modelo experimental.',
        orientativo: true,
        revision_requerida: true,
      },
    };

    await crear();
    http.expectOne(`/api/observaciones/${observacion.id}`).flush(observacionClasificada);
    await fixture.whenStable();
    fixture.detectChanges();

    expect(texto()).toContain('Resultado orientativo de un modelo experimental.');
    expect(texto()).toContain('Estado: clasificado');
    expect(texto()).toContain('m1 · Síntoma temprano (m1)');
    expect(texto()).toContain('83.9 %');
    expect(texto()).toContain('efficientnet_b0-unfrozen-last-block-augment');
    expect(texto()).toContain('Resultado orientativo, sujeto a revisión');
    expect(texto()).toContain('Revisión humana obligatoria');
  });
});
