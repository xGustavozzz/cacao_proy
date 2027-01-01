import { Component, computed, inject, signal, OnInit } from '@angular/core';
import { SessionService } from './platform/session.service';
import { MobileConfigService } from './mobile/mobile-config.service';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter, map } from 'rxjs';

/**
 * Armazón de la aplicación: identidad, navegación principal y contenido.
 *
 * Las páginas se cargan en el `router-outlet`; cada una define su propio
 * `h1`, por lo que el armazón no repite encabezados de nivel 1.
 */
@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App implements OnInit {
  protected readonly session = inject(SessionService);
  protected readonly mobileConfig = inject(MobileConfigService);
  protected readonly logoutError = signal('');
  ngOnInit(): void {
    void this.session.ensure();
  }
  protected async logout(): Promise<void> {
    this.logoutError.set('');
    try {
      await this.session.logout();
      await this.router.navigate(['/']);
    } catch {
      this.logoutError.set('No se pudo cerrar la sesión. Intenta nuevamente.');
    }
  }
  private readonly router = inject(Router);
  private readonly currentUrl = toSignal(
    this.router.events.pipe(
      filter((event): event is NavigationEnd => event instanceof NavigationEnd),
      map((event) => event.urlAfterRedirects),
    ),
    { initialValue: this.router.url },
  );
  protected readonly isLanding = computed(() => this.currentUrl().split(/[?#]/)[0] === '/');
  protected readonly isPublic = computed(() =>
    ['/', '/acerca-de', '/guia', '/contacto', '/acceso'].includes(
      this.currentUrl().split(/[?#]/)[0],
    ),
  );
}
