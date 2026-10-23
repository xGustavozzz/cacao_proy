import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { App } from './app';

/** El armazón aporta navegación y un único destino de contenido por página. */
describe('App', () => {
  let fixture: ComponentFixture<App>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [provideRouter([])],
    }).compileComponents();

    fixture = TestBed.createComponent(App);
    fixture.detectChanges();
  });

  it('ofrece la navegación principal a la portada, el historial y el registro', () => {
    const enlaces = Array.from(
      fixture.nativeElement.querySelectorAll('.navegacion a') as NodeListOf<HTMLAnchorElement>,
    ).map((a) => a.textContent?.trim());

    expect(enlaces).toEqual(['Inicio', 'Historial', 'Registrar']);
  });

  it('no duplica el encabezado principal de las páginas', () => {
    expect(fixture.nativeElement.querySelector('h1')).toBeNull();
  });

  it('enlaza el salto de contenido con el main', () => {
    const enlace: HTMLAnchorElement = fixture.nativeElement.querySelector('.skip-link');
    const main: HTMLElement = fixture.nativeElement.querySelector('main');

    expect(enlace.getAttribute('href')).toBe('#contenido');
    expect(main.id).toBe('contenido');
  });
});
