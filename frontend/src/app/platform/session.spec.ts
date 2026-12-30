import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import {
  ActivatedRouteSnapshot,
  Router,
  RouterStateSnapshot,
  provideRouter,
} from '@angular/router';
import { accessGuard, safeDestination, sessionInterceptor } from './access';
import { SessionService } from './session.service';
import { User } from './models';

describe('Sesión y autorización web', () => {
  let http: HttpTestingController;
  const user: User = {
    id: 'persona',
    nombre: 'Persona de prueba',
    email: 'persona@example.test',
    rol: 'productor',
    activo: true,
    finca_ids: [],
    version: 1,
  };
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors([sessionInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());
  it('recupera la sesión una vez para peticiones simultáneas', async () => {
    const service = TestBed.inject(SessionService);
    const first = service.ensure(),
      second = service.ensure();
    expect(first).toBe(second);
    http.expectOne('/api/auth/me').flush({ usuario: user, csrf_token: 'csrf' });
    expect(await first).toEqual(user);
    expect(service.csrf()).toBe('csrf');
  });
  it('conserva el usuario si ensure falla por red o timeout', async () => {
    const service = TestBed.inject(SessionService);
    service.user.set(user);
    service.csrf.set('csrf');
    const pending = service.ensure();
    http.expectOne('/api/auth/me').error(new ProgressEvent('error'));
    expect(await pending).toBeNull();
    expect(service.user()).toEqual(user);
    expect(service.csrf()).toBe('csrf');
  });
  it('expira la sesión solo ante un 401 o 403 real', async () => {
    const service = TestBed.inject(SessionService);
    service.user.set(user);
    service.csrf.set('csrf');
    const pending = service.ensure();
    http.expectOne('/api/auth/me').flush({}, { status: 401, statusText: 'Unauthorized' });
    expect(await pending).toBeNull();
    expect(service.user()).toBeNull();
    expect(service.csrf()).toBe('');
  });
  it('envía CSRF en escrituras de la API y nunca a un sitio externo', () => {
    TestBed.inject(SessionService).csrf.set('csrf-secreto');
    const client = TestBed.inject(HttpClient);
    client.post('/api/fincas', {}).subscribe();
    const local = http.expectOne('/api/fincas');
    expect(local.request.headers.get('X-CSRF-Token')).toBe('csrf-secreto');
    expect(local.request.withCredentials).toBe(true);
    local.flush({});
    client.post('https://example.test/', {}).subscribe();
    const external = http.expectOne('https://example.test/');
    expect(external.request.headers.has('X-CSRF-Token')).toBe(false);
    external.flush({});
  });
  it('rechaza la navegación administrativa de un productor', async () => {
    const service = TestBed.inject(SessionService);
    vi.spyOn(service, 'ensure').mockResolvedValue(user);
    const result = await TestBed.runInInjectionContext(() =>
      accessGuard(
        { data: { admin: true } } as unknown as ActivatedRouteSnapshot,
        { url: '/usuarios' } as RouterStateSnapshot,
      ),
    );
    expect(TestBed.inject(Router).serializeUrl(result as import('@angular/router').UrlTree)).toBe(
      '/panel',
    );
  });
  it('redirige a acceso cuando falta sesión', async () => {
    vi.spyOn(TestBed.inject(SessionService), 'ensure').mockResolvedValue(null);
    const result = await TestBed.runInInjectionContext(() =>
      accessGuard({ data: {} } as ActivatedRouteSnapshot, { url: '/panel' } as RouterStateSnapshot),
    );
    expect(
      TestBed.inject(Router).serializeUrl(result as import('@angular/router').UrlTree),
    ).toContain('/acceso?volver=');
  });
  it('acepta solo destinos internos al volver del acceso', () => {
    expect(safeDestination('https://otro.test')).toBe('/panel');
    expect(safeDestination('//otro.test')).toBe('/panel');
    expect(safeDestination('/acceso')).toBe('/panel');
    expect(safeDestination('/observaciones/nueva')).toBe('/observaciones/nueva');
  });
});
