import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';

import { CameraService } from '../../mobile/camera.service';
import { MobileConfigService } from '../../mobile/mobile-config.service';
import { Observacion } from '../../models/observacion';
import { AvisosService } from '../../services/avisos.service';
import {
  MAXIMO_BYTES,
  MAXIMO_CARACTERES_NOTAS,
  RegistrarObservacion,
} from './registrar-observacion';

/** Página mínima para que la navegación del detalle tenga una ruta válida. */
@Component({ selector: 'app-pagina-ficticia', template: '', standalone: true })
class PaginaFicticia {}

/**
 * Comportamiento del registro: validación local, límite de 5 MiB, envío con
 * las claves exactas del contrato, protección contra doble envío y
 * navegación al detalle tras un 201.
 */
describe('RegistrarObservacion', () => {
  let fixture: ComponentFixture<RegistrarObservacion>;
  let http: HttpTestingController;
  let router: Router;
  let avisos: AvisosService;

  const parcela = {
    id: '651f2b7c8a1e4d0012ab34cd',
    codigo: 'PAR-001',
    nombre: 'Parcela demostrativa 1',
    ubicacion: 'Escenario simulado',
    simulada: true,
  };

  const observacionCreada: Observacion = {
    id: '651f2b7c8a1e4d0012ab34ef',
    parcela: { id: parcela.id, codigo: 'PAR-001', nombre: 'Parcela demostrativa 1' },
    fecha: '2026-10-22T12:00:00Z',
    notas: 'Notas',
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
      imports: [RegistrarObservacion],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([{ path: 'observaciones/:id', component: PaginaFicticia }]),
      ],
    }).compileComponents();

    router = TestBed.inject(Router);
    avisos = TestBed.inject(AvisosService);
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(RegistrarObservacion);
    fixture.detectChanges();
  });

  afterEach(() => {
    http.verify();
    delete (globalThis as { Capacitor?: unknown }).Capacitor;
  });

  function texto(): string {
    return fixture.nativeElement.textContent as string;
  }

  function responderParcelas(): void {
    http.expectOne('/api/parcelas').flush({ items: [parcela] });
    fixture.detectChanges();
  }

  /** Crea un archivo y lo asigna al campo, disparando el evento de cambio. */
  function elegirArchivo(nombre: string, tipo: string, tamano = 1024): File {
    const archivo = new File([new Uint8Array(tamano)], nombre, { type: tipo });
    const entrada: HTMLInputElement = fixture.nativeElement.querySelector('#imagen');
    Object.defineProperty(entrada, 'files', { value: [archivo], configurable: true });
    entrada.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    return archivo;
  }

  function enviar(): void {
    const formulario: HTMLFormElement = fixture.nativeElement.querySelector('form');
    formulario.dispatchEvent(new Event('submit'));
    fixture.detectChanges();
  }

  it('carga las parcelas simuladas desde la API', () => {
    responderParcelas();

    const seleccion: HTMLSelectElement = fixture.nativeElement.querySelector('#parcela_id');
    expect(seleccion.options.length).toBe(2);
    expect(texto()).toContain('Parcela demostrativa 1');
  });

  it('rechaza un archivo que no es JPEG ni PNG', () => {
    responderParcelas();
    elegirArchivo('documento.pdf', 'application/pdf');

    expect(texto()).toContain('JPEG o PNG');
    expect(fixture.nativeElement.querySelector('.vista-previa')).toBeNull();
  });

  it('rechaza una fotografía mayor de 5 MiB antes de enviar', () => {
    responderParcelas();
    elegirArchivo('grande.jpg', 'image/jpeg', MAXIMO_BYTES + 1);

    expect(texto()).toContain('supera el límite de 5 MiB');
    http.expectNone('/api/observaciones');
  });

  it('crea y libera la vista previa con URL.createObjectURL', () => {
    responderParcelas();
    const crear = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:previa');
    const liberar = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);

    elegirArchivo('mazorca.jpg', 'image/jpeg');
    expect(crear).toHaveBeenCalled();
    expect(fixture.nativeElement.querySelector('.vista-previa img').getAttribute('src')).toBe(
      'blob:previa',
    );

    // Cambiar el archivo libera la URL anterior.
    elegirArchivo('otra.png', 'image/png');
    expect(liberar).toHaveBeenCalledWith('blob:previa');

    crear.mockRestore();
    liberar.mockRestore();
  });

  it('exige la parcela antes de enviar', () => {
    responderParcelas();
    elegirArchivo('mazorca.jpg', 'image/jpeg');
    enviar();

    expect(texto()).toContain('Selecciona una parcela');
    http.expectNone('/api/observaciones');
  });

  it('exige la fotografía antes de enviar', () => {
    responderParcelas();
    enviar();

    expect(texto()).toContain('Selecciona una fotografía');
    http.expectNone('/api/observaciones');
  });

  it('limita las notas a 1000 caracteres', () => {
    responderParcelas();
    const notas: HTMLTextAreaElement = fixture.nativeElement.querySelector('#notas');
    notas.value = 'a'.repeat(MAXIMO_CARACTERES_NOTAS + 1);
    notas.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    elegirArchivo('mazorca.jpg', 'image/jpeg');
    const seleccion: HTMLSelectElement = fixture.nativeElement.querySelector('#parcela_id');
    seleccion.value = seleccion.options[1].value;
    seleccion.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    enviar();

    expect(texto()).toContain('no pueden superar los 1000 caracteres');
    http.expectNone('/api/observaciones');
  });

  it('envía FormData con las claves exactas imagen, parcela_id y notas', () => {
    responderParcelas();
    const archivo = elegirArchivo('mazorca.jpg', 'image/jpeg');
    const seleccion: HTMLSelectElement = fixture.nativeElement.querySelector('#parcela_id');
    seleccion.value = seleccion.options[1].value;
    seleccion.dispatchEvent(new Event('change'));
    const notas: HTMLTextAreaElement = fixture.nativeElement.querySelector('#notas');
    notas.value = 'Mazorca con manchas';
    notas.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    enviar();

    const peticion = http.expectOne('/api/observaciones');
    expect(peticion.request.method).toBe('POST');
    const datos = peticion.request.body as FormData;
    expect(datos.get('imagen')).toBe(archivo);
    expect(datos.get('parcela_id')).toBe(parcela.id);
    expect(datos.get('notas')).toBe('Mazorca con manchas');
    expect(peticion.request.headers.has('Content-Type')).toBe(false);

    peticion.flush(observacionCreada, { status: 201, statusText: 'Created' });
  });

  it('navega al detalle del registro devuelto tras un 201', async () => {
    responderParcelas();
    elegirArchivo('mazorca.jpg', 'image/jpeg');
    const seleccion: HTMLSelectElement = fixture.nativeElement.querySelector('#parcela_id');
    seleccion.value = seleccion.options[1].value;
    seleccion.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    const navegar = vi.spyOn(router, 'navigate').mockResolvedValue(true);
    enviar();

    http
      .expectOne('/api/observaciones')
      .flush(observacionCreada, { status: 201, statusText: 'Created' });
    await fixture.whenStable();

    expect(navegar).toHaveBeenCalledWith(['/observaciones', observacionCreada.id]);
    // El aviso de creación queda disponible para el detalle.
    expect(avisos.consumirCreada(observacionCreada.id)).toBe(true);
    navegar.mockRestore();
  });

  it('evita envíos duplicados mientras la petición está en curso', () => {
    responderParcelas();
    elegirArchivo('mazorca.jpg', 'image/jpeg');
    const seleccion: HTMLSelectElement = fixture.nativeElement.querySelector('#parcela_id');
    seleccion.value = seleccion.options[1].value;
    seleccion.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    enviar();
    const primera = http.expectOne('/api/observaciones');
    fixture.detectChanges();

    // Un segundo envío no debe emitir otra petición mientras la primera sigue.
    enviar();
    http.expectNone('/api/observaciones');

    primera.flush(observacionCreada, { status: 201, statusText: 'Created' });
  });

  it('conserva el formulario y muestra el mensaje del servidor cuando falla', () => {
    responderParcelas();
    elegirArchivo('mazorca.jpg', 'image/jpeg');
    const seleccion: HTMLSelectElement = fixture.nativeElement.querySelector('#parcela_id');
    seleccion.value = seleccion.options[1].value;
    seleccion.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    enviar();
    http
      .expectOne('/api/observaciones')
      .flush(
        { detail: 'El archivo supera el tamaño permitido.' },
        { status: 413, statusText: 'Payload Too Large' },
      );
    fixture.detectChanges();

    expect(texto()).toContain('El archivo supera el tamaño permitido.');
    // El archivo y la parcela se conservan para reintentar.
    expect(fixture.nativeElement.querySelector('#parcela_id').value).toBe(parcela.id);
  });

  it('muestra botones nativos en entorno móvil, previsualiza la foto capturada y la envía en FormData', async () => {
    const camara = TestBed.inject(CameraService);
    const mobileConfig = TestBed.inject(MobileConfigService);
    const fotoNativa = new File([new Uint8Array(512)], 'captura-nativa.jpg', {
      type: 'image/jpeg',
    });
    (globalThis as { Capacitor?: { isNativePlatform: () => boolean } }).Capacitor = {
      isNativePlatform: () => true,
    };
    mobileConfig.restablecer();
    const spyCaptura = vi.spyOn(camara, 'capturarFotografia').mockResolvedValue(fotoNativa);

    fixture.detectChanges();
    responderParcelas();

    const botonCamara = [...fixture.nativeElement.querySelectorAll('button')].find((b) =>
      (b as HTMLButtonElement).textContent?.includes('Tomar fotografía'),
    ) as HTMLButtonElement | undefined;
    expect(botonCamara).toBeTruthy();

    botonCamara!.click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(spyCaptura).toHaveBeenCalledWith('camara');
    expect(texto()).toContain('captura-nativa.jpg');

    const seleccion: HTMLSelectElement = fixture.nativeElement.querySelector('#parcela_id');
    seleccion.value = seleccion.options[1].value;
    seleccion.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    enviar();
    const peticion = http.expectOne('/api/observaciones');
    const cuerpo = peticion.request.body as FormData;
    expect((cuerpo.get('imagen') as File).name).toBe('captura-nativa.jpg');
    peticion.flush(observacionCreada, { status: 201, statusText: 'Created' });
  });

  it('rechaza una fotografía capturada desde cámara si supera los 5 MiB', async () => {
    const camara = TestBed.inject(CameraService);
    const mobileConfig = TestBed.inject(MobileConfigService);
    const fotoPesada = new File([new Uint8Array(MAXIMO_BYTES + 10)], 'pesada.jpg', {
      type: 'image/jpeg',
    });
    (globalThis as { Capacitor?: { isNativePlatform: () => boolean } }).Capacitor = {
      isNativePlatform: () => true,
    };
    mobileConfig.restablecer();
    vi.spyOn(camara, 'capturarFotografia').mockResolvedValue(fotoPesada);

    fixture.detectChanges();
    responderParcelas();

    const botonCamara = [...fixture.nativeElement.querySelectorAll('button')].find((b) =>
      (b as HTMLButtonElement).textContent?.includes('Tomar fotografía'),
    ) as HTMLButtonElement;
    botonCamara.click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(texto()).toContain('La fotografía supera el límite de 5 MiB.');
    expect(fixture.nativeElement.querySelector('.vista-previa')).toBeNull();
  });
});
