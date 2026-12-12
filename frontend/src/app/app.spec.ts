import { Component, signal } from '@angular/core';
import { SessionService } from './platform/session.service';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';

import { App } from './app';

@Component({ selector: 'app-pagina-vacia', template: '', standalone: true })
class PaginaVacia {}

/** El armazón aporta navegación y un único destino de contenido por página. */
describe('App', () => {
  let fixture: ComponentFixture<App>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [
        provideRouter([{ path: 'observaciones', component: PaginaVacia }]),
        {
          provide: SessionService,
          useValue: {
            user: signal({ id: 'prueba', nombre: 'Productor', rol: 'productor' }),
            ensure: () => Promise.resolve(null),
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(App);
    fixture.detectChanges();
  });

  it('ofrece la navegación principal a la portada, el historial y el registro', () => {
    const enlaces = Array.from(
      fixture.nativeElement.querySelectorAll('.navegacion a') as NodeListOf<HTMLAnchorElement>,
    ).map((a) => a.textContent?.trim());

    expect(enlaces).toEqual([
      'Inicio',
      'Panel',
      'Parcelas',
      'Geovisor',
      'Historial',
      'Seguimiento',
      'Registrar',
      'Mi cuenta',
    ]);
  });

  it('no duplica el encabezado principal de las páginas', () => {
    expect(fixture.nativeElement.querySelector('h1')).toBeNull();
  });

  it('enlaza el salto de contenido con el main', () => {
    const enlace: HTMLAnchorElement = fixture.nativeElement.querySelector('.skip-link');
    const main: HTMLElement = fixture.nativeElement.querySelector('main');

    expect(enlace.getAttribute('href')).toBe('/#contenido');
    expect(main.id).toBe('contenido');
    expect(main.getAttribute('tabindex')).toBe('-1');
  });

  it('marca la sección activa para lectores de pantalla', async () => {
    await TestBed.inject(Router).navigateByUrl('/observaciones');
    fixture.detectChanges();

    const activo: HTMLAnchorElement = fixture.nativeElement.querySelector(
      '.navegacion a[aria-current="page"]',
    );
    expect(activo.textContent?.trim()).toBe('Historial');
  });

  it('mantiene el salto de contenido dentro de la ruta actual', async () => {
    await TestBed.inject(Router).navigateByUrl('/observaciones');
    fixture.detectChanges();
    const enlace: HTMLAnchorElement = fixture.nativeElement.querySelector('.skip-link');
    expect(enlace.getAttribute('href')).toBe('/observaciones#contenido');
    expect(fixture.nativeElement.querySelector('.page.landing')).toBeNull();
  });
});
