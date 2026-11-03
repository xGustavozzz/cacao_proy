import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { Inicio } from './inicio';

describe('Inicio', () => {
  let fixture: ComponentFixture<Inicio>;
  let http: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Inicio],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(Inicio);
    fixture.detectChanges();
  });

  afterEach(() => {
    http.verify();
  });

  function estado(): string {
    return (
      (fixture.nativeElement.querySelector('[role="status"]') as HTMLElement).textContent ?? ''
    );
  }

  it('muestra la conexión disponible cuando responde la API', async () => {
    http.expectOne('/api/health').flush({ status: 'ok', service: 'api' });
    await fixture.whenStable();

    expect(estado()).toContain('Conexión disponible');
  });

  it('permite reintentar tras un fallo de conexión', async () => {
    http.expectOne('/api/health').error(new ProgressEvent('error'));
    await fixture.whenStable();

    expect(estado()).toContain('No se pudo conectar');

    const button: HTMLButtonElement = fixture.nativeElement.querySelector('button');
    button.click();
    fixture.detectChanges();
    expect(button.disabled).toBe(true);

    http.expectOne('/api/health').flush({ status: 'ok', service: 'api' });
    await fixture.whenStable();
    expect(button.disabled).toBe(false);
    expect(estado()).toContain('Conexión disponible');
  });

  it('rechaza una respuesta que no corresponde al contrato de disponibilidad', async () => {
    http.expectOne('/api/health').flush({ status: 'ok', service: 'otro-servicio' });
    await fixture.whenStable();

    expect(estado()).toContain('No se pudo conectar');
  });

  it('aclara que el indicador no comprueba MongoDB', async () => {
    http.expectOne('/api/health').flush({ status: 'ok', service: 'api' });
    await fixture.whenStable();

    expect(fixture.nativeElement.textContent as string).toContain('no comprueba MongoDB');
  });
});
