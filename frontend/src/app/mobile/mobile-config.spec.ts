import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { sessionInterceptor } from '../platform/access';
import { SessionService } from '../platform/session.service';
import { apiBaseUrlInterceptor } from './api-base-url.interceptor';
import {
  CLAVE_API_BASE_URL,
  MobileConfigService,
  URL_EMULADOR_ANDROID,
} from './mobile-config.service';

describe('Configuración de red móvil e interceptor', () => {
  let http: HttpTestingController;
  let config: MobileConfigService;
  let client: HttpClient;

  beforeEach(() => {
    globalThis.localStorage.removeItem(CLAVE_API_BASE_URL);
    delete (globalThis as { Capacitor?: unknown }).Capacitor;

    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors([sessionInterceptor, apiBaseUrlInterceptor])),
        provideHttpClientTesting(),
      ],
    });

    http = TestBed.inject(HttpTestingController);
    config = TestBed.inject(MobileConfigService);
    client = TestBed.inject(HttpClient);
  });

  afterEach(() => {
    http.verify();
    globalThis.localStorage.removeItem(CLAVE_API_BASE_URL);
    delete (globalThis as { Capacitor?: unknown }).Capacitor;
  });

  it('inicia con ruta relativa vacía en navegador web', () => {
    expect(config.esEntornoNativo()).toBe(false);
    expect(config.apiBaseUrl()).toBe('');
    expect(config.resolverUrl('/api/parcelas')).toBe('/api/parcelas');
  });

  it('normaliza, persiste en localStorage y rechaza esquemas inseguros', () => {
    config.establecerApiBaseUrl('  http://192.168.1.50:8000///  ');
    expect(config.apiBaseUrl()).toBe('http://192.168.1.50:8000');
    expect(globalThis.localStorage.getItem(CLAVE_API_BASE_URL)).toBe('http://192.168.1.50:8000');
    expect(config.resolverUrl('/api/observaciones')).toBe(
      'http://192.168.1.50:8000/api/observaciones',
    );
    expect(config.resolverUrl('https://externo.example/img.jpg')).toBe(
      'https://externo.example/img.jpg',
    );

    expect(() => config.normalizarUrl('javascript:alert(1)')).toThrow();
    expect(() => config.normalizarUrl('ftp://servidor.local')).toThrow();
    expect(() => config.normalizarUrl('sin-esquema')).toThrow();
  });

  it('restablece al valor por defecto web o emulador Android según entorno', () => {
    config.establecerApiBaseUrl('https://api.cacao.example');
    config.restablecer();
    expect(config.apiBaseUrl()).toBe('');
    expect(globalThis.localStorage.getItem(CLAVE_API_BASE_URL)).toBeNull();

    (globalThis as { Capacitor?: { isNativePlatform: () => boolean } }).Capacitor = {
      isNativePlatform: () => true,
    };
    config.restablecer();
    expect(config.esEntornoNativo()).toBe(true);
    expect(config.apiBaseUrl()).toBe(URL_EMULADOR_ANDROID);
  });

  it('mantiene rutas relativas en modo web sin modificar el origen', () => {
    client.get('/api/parcelas').subscribe();
    const req = http.expectOne('/api/parcelas');
    expect(req.request.withCredentials).toBe(true);
    req.flush({ items: [] });
  });

  it('reescribe peticiones /api/ en modo móvil conservando credenciales y CSRF, sin tocar URLs externas', () => {
    TestBed.inject(SessionService).csrf.set('csrf-movil-123');
    config.establecerApiBaseUrl(URL_EMULADOR_ANDROID);

    client.post('/api/observaciones', {}).subscribe();
    const movil = http.expectOne(`${URL_EMULADOR_ANDROID}/api/observaciones`);
    expect(movil.request.withCredentials).toBe(true);
    expect(movil.request.headers.get('X-CSRF-Token')).toBe('csrf-movil-123');
    movil.flush({});

    client.post('https://example.test/webhook', {}).subscribe();
    const externa = http.expectOne('https://example.test/webhook');
    expect(externa.request.headers.has('X-CSRF-Token')).toBe(false);
    externa.flush({});
  });
});
