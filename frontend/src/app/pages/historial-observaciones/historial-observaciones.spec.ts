import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { Observacion } from '../../models/observacion';
import { RespuestaObservaciones } from '../../models/paginacion';
import { HistorialObservaciones } from './historial-observaciones';

/**
 * Comportamiento del historial según los criterios de aceptación: carga,
 * estado vacío, fallo con reintento, filtros, paginación y validación del
 * rango de fechas sin emitir la consulta.
 */
describe('HistorialObservaciones', () => {
  let fixture: ComponentFixture<HistorialObservaciones>;
  let http: HttpTestingController;

  const parcela = {
    id: '651f2b7c8a1e4d0012ab34cd',
    codigo: 'PAR-001',
    nombre: 'Parcela demostrativa 1',
    ubicacion: 'Escenario simulado',
    simulada: true,
  };

  const observacion: Observacion = {
    id: '651f2b7c8a1e4d0012ab34ef',
    parcela: { id: parcela.id, codigo: 'PAR-001', nombre: 'Parcela demostrativa 1' },
    fecha: '2026-10-21T15:04:05Z',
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

  const respuesta = (
    items: Observacion[],
    total = items.length,
    page = 1,
  ): RespuestaObservaciones => ({
    items,
    total,
    page,
    page_size: 20,
  });

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [HistorialObservaciones],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    }).compileComponents();

    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(HistorialObservaciones);
    fixture.detectChanges();
  });

  afterEach(() => {
    http.verify();
  });

  /** Responde la carga de parcelas que la página solicita al iniciar. */
  function responderParcelas(): void {
    http.expectOne('/api/parcelas').flush({ items: [parcela] });
  }

  function texto(): string {
    return fixture.nativeElement.textContent as string;
  }

  function consultaInicial(items: Observacion[] = [], total = 0, page = 1): void {
    responderParcelas();
    http.expectOne((req) => req.url === '/api/observaciones').flush(respuesta(items, total, page));
  }

  it('carga el historial y muestra fecha, parcela y estado del resultado', async () => {
    consultaInicial([observacion], 1);
    await fixture.whenStable();
    fixture.detectChanges();

    expect(texto()).toContain('PAR-001');
    expect(texto()).toContain('2026');
    expect(texto()).toContain('Imagen validada. Modelo de detección pendiente de integrar.');
    expect(texto()).toContain('Estado: pendiente de modelo');
  });

  it('muestra el mensaje exacto cuando no hay resultados', async () => {
    consultaInicial([], 0);
    await fixture.whenStable();
    fixture.detectChanges();

    expect(texto()).toContain('No hay observaciones para los filtros seleccionados');
  });

  it('muestra un error con reintento cuando falla la consulta', async () => {
    responderParcelas();
    const peticion = http.expectOne((req) => req.url === '/api/observaciones');
    peticion.flush(
      { detail: 'La base de datos no está disponible.' },
      { status: 503, statusText: 'Unavailable' },
    );
    await fixture.whenStable();
    fixture.detectChanges();

    expect(texto()).toContain('La base de datos no está disponible.');

    const boton = [...fixture.nativeElement.querySelectorAll('button')].find((b) =>
      (b as HTMLButtonElement).textContent?.includes('Reintentar'),
    ) as HTMLButtonElement;
    expect(boton).toBeTruthy();

    boton.click();
    fixture.detectChanges();
    http.expectOne((req) => req.url === '/api/observaciones').flush(respuesta([observacion], 1));
    await fixture.whenStable();
    fixture.detectChanges();

    expect(texto()).toContain('PAR-001');
  });

  it('construye los filtros y la paginación sin reordenar los registros', async () => {
    responderParcelas();
    fixture.detectChanges();
    const peticion = http.expectOne((req) => req.url === '/api/observaciones');
    expect(peticion.request.params.get('page')).toBe('1');
    expect(peticion.request.params.get('page_size')).toBe('20');
    peticion.flush(respuesta([observacion], 45));
    await fixture.whenStable();
    fixture.detectChanges();

    const seleccion: HTMLSelectElement = fixture.nativeElement.querySelector('#parcela_id');
    seleccion.value = seleccion.options[1].value;
    seleccion.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    const desde: HTMLInputElement = fixture.nativeElement.querySelector('#fecha_desde');
    desde.value = '2026-10-01';
    desde.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    const hasta: HTMLInputElement = fixture.nativeElement.querySelector('#fecha_hasta');
    hasta.value = '2026-10-31';
    hasta.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    const formulario: HTMLFormElement = fixture.nativeElement.querySelector('form');
    formulario.dispatchEvent(new Event('submit'));
    fixture.detectChanges();

    const filtrada = http.expectOne((req) => req.url === '/api/observaciones');
    expect(filtrada.request.params.get('parcela_id')).toBe(parcela.id);
    expect(filtrada.request.params.get('fecha_desde')).toBe('2026-10-01');
    expect(filtrada.request.params.get('fecha_hasta')).toBe('2026-10-31');
    expect(filtrada.request.params.get('page')).toBe('1');
    filtrada.flush(respuesta([observacion], 45));
    await fixture.whenStable();
    fixture.detectChanges();

    expect(texto()).toContain('Página 1 de 3');
  });

  it('no consulta y muestra validación cuando el rango de fechas está invertido', async () => {
    responderParcelas();
    http.expectOne((req) => req.url === '/api/observaciones').flush(respuesta([observacion], 1));
    await fixture.whenStable();

    const desde: HTMLInputElement = fixture.nativeElement.querySelector('#fecha_desde');
    desde.value = '2026-10-31';
    desde.dispatchEvent(new Event('input'));
    const hasta: HTMLInputElement = fixture.nativeElement.querySelector('#fecha_hasta');
    hasta.value = '2026-10-01';
    hasta.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    const formulario: HTMLFormElement = fixture.nativeElement.querySelector('form');
    formulario.dispatchEvent(new Event('submit'));
    fixture.detectChanges();

    expect(texto()).toContain('no puede ser posterior');
    http.expectNone((req) => req.url === '/api/observaciones');
  });

  it('vuelve a la página 1 al cambiar los filtros', async () => {
    responderParcelas();
    fixture.detectChanges();
    http.expectOne((req) => req.url === '/api/observaciones').flush(respuesta([observacion], 45));
    await fixture.whenStable();
    fixture.detectChanges();

    let s = fixture.nativeElement.querySelector('nav[aria-label="Paginación del historial"]');
    let siguiente = [...s.querySelectorAll('button')].find((b) =>
      (b as HTMLButtonElement).textContent?.includes('Siguiente'),
    ) as HTMLButtonElement;
    siguiente.click();
    fixture.detectChanges();

    const segunda = http.expectOne((req) => req.url === '/api/observaciones');
    expect(segunda.request.params.get('page')).toBe('2');
    segunda.flush(respuesta([observacion], 45, 2));
    await fixture.whenStable();
    fixture.detectChanges();

    const seleccion: HTMLSelectElement = fixture.nativeElement.querySelector('#parcela_id');
    seleccion.value = seleccion.options[1].value;
    seleccion.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    (fixture.nativeElement.querySelector('form') as HTMLFormElement).dispatchEvent(
      new Event('submit'),
    );
    fixture.detectChanges();

    const reiniciada = http.expectOne((req) => req.url === '/api/observaciones');
    expect(reiniciada.request.params.get('page')).toBe('1');
    reiniciada.flush(respuesta([observacion], 45));
    await fixture.whenStable();
  });

  it('distingue un fallo de conexión de una lista vacía', async () => {
    responderParcelas();
    http.expectOne((req) => req.url === '/api/observaciones').error(new ProgressEvent('error'));
    await fixture.whenStable();
    fixture.detectChanges();

    expect(texto()).toContain('No se pudo conectar con el servidor configurado. Revisa el Wi-Fi o la URL en Ajustes.');
    expect(texto()).not.toContain('No hay observaciones para los filtros seleccionados');
  });

  it('informa si fallan las parcelas del filtro y permite reintentar', async () => {
    const parcelasPeticion = http.expectOne('/api/parcelas');
    http.expectOne((req) => req.url === '/api/observaciones').flush(respuesta([], 0));
    parcelasPeticion.error(new ProgressEvent('error'));
    await fixture.whenStable();
    fixture.detectChanges();

    expect(texto()).toContain('No se pudo conectar con el servidor configurado. Revisa el Wi-Fi o la URL en Ajustes.');

    const boton = [...fixture.nativeElement.querySelectorAll('button')].find((b) =>
      (b as HTMLButtonElement).textContent?.includes('Reintentar parcelas'),
    ) as HTMLButtonElement;
    boton.click();
    fixture.detectChanges();

    http.expectOne('/api/parcelas').flush({ items: [parcela] });
    await fixture.whenStable();
    fixture.detectChanges();

    const opciones = fixture.nativeElement.querySelectorAll('#parcela_id option');
    expect(opciones.length).toBe(2);
    expect(texto()).not.toContain('No se pudieron cargar las parcelas');
  });

  it('cada elemento enlaza al detalle de la observación', async () => {
    consultaInicial([observacion], 1);
    await fixture.whenStable();
    fixture.detectChanges();

    const enlace: HTMLAnchorElement = fixture.nativeElement.querySelector('.item');
    expect(enlace).toBeTruthy();
    expect(enlace.textContent).toContain('PAR-001');
  });

  it('muestra categoría sugerida, confianza y revisión obligatoria en registros clasificados', async () => {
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

    consultaInicial([observacionClasificada], 1);
    await fixture.whenStable();
    fixture.detectChanges();

    expect(texto()).toContain('Estado: clasificado');
    expect(texto()).toContain('m1 · Síntoma temprano (m1)');
    expect(texto()).toContain('83.9 %');
    expect(texto()).toContain('Revisión humana obligatoria');
  });
});
