import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { PublicPage } from './public';

describe('Recorrido de las páginas públicas', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'acerca-de', component: PublicPage, data: { section: 'acerca' } },
          { path: 'guia', component: PublicPage, data: { section: 'guia' } },
          { path: 'contacto', component: PublicPage, data: { section: 'contacto' } },
        ]),
      ],
    });
  });

  for (const path of ['/acerca-de', '/guia', '/contacto']) {
    it(`mantiene el enlace al recorrido dentro de ${path}`, async () => {
      const harness = await RouterTestingHarness.create(path);
      const link =
        harness.routeNativeElement!.querySelector<HTMLAnchorElement>('app-public-hero a')!;
      expect(link.getAttribute('href')).toBe(`${path}#recorrido`);
      link.click();
      await harness.fixture.whenStable();
      expect(TestBed.inject(Router).url).toBe(`${path}#recorrido`);
      expect(harness.routeNativeElement!.querySelector('#recorrido')).not.toBeNull();
    });
  }
});
