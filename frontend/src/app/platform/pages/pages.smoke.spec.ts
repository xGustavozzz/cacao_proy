/**
 * Humo de las páginas de la plataforma: cada formulario y cada acción principal
 * debe estar conectada a su endpoint o a su navegación, sin botones muertos.
 *
 * El mapa tiene sus propias specs en `geovisor/`; aquí se comprueba el resto de
 * páginas que componen la aplicación, incluidos los enlaces de paginación y los
 * formularios de edición.
 */

import { provideHttpClient } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router } from '@angular/router';
import { EMPTY, of } from 'rxjs';
import { signal } from '@angular/core';
import { MobileConfigService } from '../../mobile/mobile-config.service';
import { PlatformApi } from '../api.service';
import { SessionService } from '../session.service';
import { AuditPage } from './audit';
import { CaseDetailPage } from './case-detail';
import { CasesPage } from './cases';
import { DashboardPage } from './dashboard';
import { LoginPage } from './login';
import { NewCasePage } from './new-case';
import { ProfilePage } from './profile';
import { TerritoryPage } from './territory';
import { UsersPage } from './users';

const pagina = (items: unknown[] = []) => ({ items, total: items.length, page: 1, pages: 1 });

const caso = {
  id: 'c1',
  parcela_id: 'p1',
  version: 3,
  estado: 'en_revision',
  responsable_id: 'u1',
  revisiones_total: 0,
};

function respuesta(ruta: string): unknown {
  if (ruta.startsWith('casos/c1/observaciones')) return pagina([]);
  if (ruta === 'casos/c1') return caso;
  if (ruta === 'casos') return pagina([]);
  if (ruta.startsWith('observaciones/')) return { id: 'o1', parcela: { id: 'p1' } };
  if (ruta === 'equipo') return { items: [] };
  if (ruta === 'dashboard')
    return {
      periodo: { desde: '2026-01-01', hasta: '2026-01-31', zona: 'UTC' },
      observaciones: 0,
      analisis_pendientes: 0,
      casos_en_periodo: 0,
      por_dia: [],
      total: 0,
    };
  if (ruta === 'parcelas') return { items: [] };
  if (ruta === 'fincas' || ruta === 'usuarios' || ruta === 'auditoria') return pagina();
  return {};
}

describe('Páginas de la plataforma: formularios y acciones', () => {
  let get: ReturnType<typeof vi.fn>;
  let post: ReturnType<typeof vi.fn>;
  let patch: ReturnType<typeof vi.fn>;
  let navigate: ReturnType<typeof vi.fn>;
  let navigateByUrl: ReturnType<typeof vi.fn>;
  let login: ReturnType<typeof vi.fn>;
  let expire: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    get = vi.fn((ruta: string) => of(respuesta(ruta)));
    post = vi.fn(() => of({ id: 'guardado' }));
    patch = vi.fn(() => of({ id: 'guardado' }));
    navigate = vi.fn().mockResolvedValue(true);
    navigateByUrl = vi.fn().mockResolvedValue(true);
    login = vi.fn().mockResolvedValue(undefined);
    expire = vi.fn();

    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        { provide: PlatformApi, useValue: { get, post, patch } },
        {
          provide: SessionService,
          useValue: {
            user: signal({ id: 'u1', nombre: 'Ana', email: 'ana@local', rol: 'administrador' }),
            ensure: vi.fn(),
            login,
            logout: vi.fn().mockResolvedValue(undefined),
            expire,
          },
        },
        { provide: Router, useValue: { url: '/', events: EMPTY, navigate, navigateByUrl } },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              paramMap: { get: () => 'c1' },
              queryParamMap: { get: (clave: string) => (clave === 'observacion' ? 'o1' : null) },
            },
          },
        },
        {
          provide: MobileConfigService,
          useValue: { resolverUrl: (u: string) => u, apiBaseUrl: () => '', entornoNativo: () => false },
        },
      ],
    });
  });

  function crear<T>(tipo: new (...args: never[]) => T): T {
    return TestBed.runInInjectionContext(() => new tipo());
  }

  it('Panel: el formulario de fechas consulta el dashboard con el rango elegido', () => {
    const page = crear(DashboardPage);
    expect(get).toHaveBeenCalledWith('dashboard', {});
    page.desde = '2026-01-01';
    page.load();
    expect(get).toHaveBeenCalledWith('dashboard', { fecha_desde: '2026-01-01' });
    expect(page.plotName('abc123456')).toContain('Parcela');
  });

  it('Parcelas: guarda una alta, edita una existente y limpia el formulario', () => {
    const page = crear(TerritoryPage);
    page.form = {
      codigo: 'PAR-9',
      nombre: 'Nueva',
      ubicacion: 'El Oro',
      descripcion: '',
      finca_id: 'f1',
      activo: true,
    };
    page.save();
    expect(post).toHaveBeenCalledWith('parcelas', expect.objectContaining({ codigo: 'PAR-9' }));

    page.edit({
      id: 'p1',
      codigo: 'PAR-1',
      nombre: 'Una',
      ubicacion: 'El Oro',
      simulada: false,
      version: 4,
      activo: true,
    });
    page.form.nombre = 'Cambiada';
    page.save();
    expect(patch).toHaveBeenCalledWith(
      'parcelas/p1',
      expect.objectContaining({ nombre: 'Cambiada', version: 4 }),
    );

    page.reset();
    expect(page.editing).toBeNull();
    expect(page.form.codigo).toBe('');
    expect(page.error()).toBe('');
  });

  it('Usuarios: alta, edición y paginación llaman a la API correcta', () => {
    const page = crear(UsersPage);
    page.form = {
      nombre: 'Nuevo',
      email: 'nuevo@local',
      password: 'secretoLargo123',
      rol: 'productor',
      activo: true,
      finca_ids: [],
    };
    page.save();
    expect(post).toHaveBeenCalledWith('usuarios', expect.objectContaining({ email: 'nuevo@local' }));

    page.edit({
      id: 'u1',
      nombre: 'Ana',
      email: 'ana@local',
      rol: 'administrador',
      activo: true,
      finca_ids: [],
      version: 2,
    });
    page.save();
    expect(patch).toHaveBeenCalledWith(
      'usuarios/u1',
      expect.objectContaining({ version: 2, nombre: 'Ana' }),
    );

    page.move(1);
    expect(page.page).toBe(2);
    expect(get).toHaveBeenCalledWith('usuarios', { page: 2 });
  });

  it('Seguimiento: los filtros reinician la página y la paginación avanza', () => {
    const page = crear(CasesPage);
    page.page = 3;
    page.estado = 'en_revision';
    page.load(true);
    expect(page.page).toBe(1);
    expect(get).toHaveBeenCalledWith('casos', { page: 1, estado: 'en_revision' });
    page.move(1);
    expect(get).toHaveBeenCalledWith('casos', { page: 2, estado: 'en_revision' });
  });

  it('Detalle de caso: revisar, reabrir y asignar envían la versión y navegan tras abrir', async () => {
    const page = crear(CaseDetailPage);
    expect(page.data()?.id).toBe('c1');

    page.valoracion = 'Con síntomas';
    page.estado = 'en_seguimiento';
    page.proxima = '2027-01-10';
    page.save();
    expect(post).toHaveBeenCalledWith(
      'casos/c1/revisiones',
      expect.objectContaining({ version: 3, valoracion: 'Con síntomas' }),
    );

    page.reapertura = 'Nueva evidencia';
    page.reopen();
    expect(post).toHaveBeenCalledWith('casos/c1/reabrir', {
      version: 3,
      motivo: 'Nueva evidencia',
    });

    page.responsable = 'u2';
    page.assign();
    expect(patch).toHaveBeenCalledWith('casos/c1/responsable', {
      version: 3,
      responsable_id: 'u2',
    });

    page.moveReviews(1);
    page.moveEvidence(1);
    expect(page.reviewPage).toBe(2);
    expect(page.evidencePage).toBe(2);
  });

  it('Abrir caso: carga la observación indicada y crea el caso con su id', () => {
    const page = crear(NewCasePage);
    expect(page.observation()?.id).toBe('o1');
    page.descripcion = 'Revisar planta';
    page.save();
    expect(post).toHaveBeenCalledWith(
      'casos',
      expect.objectContaining({ observacion_id: 'o1', descripcion: 'Revisar planta' }),
    );
    expect(navigate).toHaveBeenCalledWith(['/seguimiento', 'guardado']);
  });

  it('Mi cuenta: rechaza contraseñas distintas y cierra sesión al cambiarla', () => {
    const page = crear(ProfilePage);
    page.actual = 'vieja123456';
    page.nueva = 'nueva12345678';
    page.repeat = 'otra12345678';
    page.save();
    expect(page.error()).toContain('no coinciden');
    expect(post).not.toHaveBeenCalled();

    page.repeat = 'nueva12345678';
    page.save();
    expect(post).toHaveBeenCalledWith('auth/password', {
      actual: 'vieja123456',
      nueva: 'nueva12345678',
    });
    expect(expire).toHaveBeenCalled();
    expect(navigate).toHaveBeenCalledWith(['/acceso']);
  });

  it('Auditoría: carga el historial y avanza de página', () => {
    const page = crear(AuditPage);
    expect(get).toHaveBeenCalledWith('auditoria', { page: 1 });
    page.move(1);
    expect(get).toHaveBeenCalledWith('auditoria', { page: 2 });
  });

  it('Acceso: inicia sesión y navega al destino seguro', async () => {
    const page = crear(LoginPage);
    page.email = 'ana@local';
    page.password = 'secreto';
    await page.submit();
    expect(login).toHaveBeenCalledWith('ana@local', 'secreto');
    expect(navigateByUrl).toHaveBeenCalledWith('/panel');
  });

  it('Todas las páginas renderizan sus botones y formularios sin errores', () => {
    const paginas: { fixture: ReturnType<typeof TestBed.createComponent>; formulario: boolean }[] = [
      { fixture: TestBed.createComponent(DashboardPage), formulario: true },
      { fixture: TestBed.createComponent(TerritoryPage), formulario: true },
      { fixture: TestBed.createComponent(UsersPage), formulario: true },
      { fixture: TestBed.createComponent(CasesPage), formulario: true },
      // Auditoría es una tabla de solo lectura: tiene botones, no formulario.
      { fixture: TestBed.createComponent(AuditPage), formulario: false },
      { fixture: TestBed.createComponent(ProfilePage), formulario: true },
    ];
    for (const { fixture, formulario } of paginas) {
      fixture.detectChanges();
      const raiz = fixture.nativeElement as HTMLElement;
      expect(raiz.querySelector('button')).toBeTruthy();
      expect(!!raiz.querySelector('form')).toBe(formulario);
    }
  });
});
