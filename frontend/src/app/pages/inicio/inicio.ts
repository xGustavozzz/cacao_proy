import { HttpClient } from '@angular/common/http';
import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { timeout } from 'rxjs';

/**
 * Portada del avance.
 *
 * Presenta la identidad del proyecto y comprueba la disponibilidad de la API.
 * El indicador no consulta MongoDB: solo confirma que el backend responde.
 */
@Component({
  selector: 'app-inicio',
  templateUrl: './inicio.html',
  styleUrl: './inicio.css',
})
export class Inicio implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly apiStatus = signal<'loading' | 'available' | 'unavailable'>('loading');

  ngOnInit(): void {
    this.checkApi();
  }

  protected checkApi(): void {
    this.apiStatus.set('loading');
    this.http
      .get<{ status: string; service: string }>('/api/health')
      .pipe(timeout(5000), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (response) =>
          this.apiStatus.set(
            response.status === 'ok' && response.service === 'api' ? 'available' : 'unavailable',
          ),
        error: () => this.apiStatus.set('unavailable'),
      });
  }
}
