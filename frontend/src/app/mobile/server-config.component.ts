import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { timeout } from 'rxjs';

import { MobileConfigService } from './mobile-config.service';
import { mensajeDeError } from '../utils/errores-api';

@Component({
  selector: 'app-server-config',
  standalone: true,
  imports: [FormsModule],
  template: `
    <section class="server-config" aria-labelledby="server-config-title">
      <h2 id="server-config-title">Configuración del servidor</h2>
      <p class="server-config__estado">
        URL activa:
        <strong>{{ mobileConfig.apiBaseUrl() || 'Proxy web (/api)' }}</strong>
      </p>

      <label class="server-config__campo">
        URL del servidor
        <input
          type="url"
          name="apiBaseUrl"
          [ngModel]="url()"
          (ngModelChange)="url.set($event)"
          placeholder="http://192.168.1.45:8000"
          autocomplete="url"
        />
      </label>

      @if (mensaje()) {
        <p class="server-config__mensaje" role="status">{{ mensaje() }}</p>
      }

      <div class="server-config__acciones">
        <button type="button" (click)="guardar()">Guardar</button>
        <button type="button" (click)="probarConexion()">Probar conexión</button>
        <button type="button" (click)="restablecer()">Restablecer por defecto</button>
      </div>

      @if (estadoPrueba() !== 'idle') {
        <p
          class="server-config__prueba"
          [class.server-config__prueba--ok]="estadoPrueba() === 'ok'"
          [class.server-config__prueba--error]="estadoPrueba() === 'error'"
          role="status"
        >
          {{ detallePrueba() }}
        </p>
      }
    </section>
  `,
  styles: [
    `
      .server-config {
        display: grid;
        gap: var(--space-3);
        padding: var(--space-4);
        border: var(--border-hairline) solid var(--line);
        border-radius: var(--radius-sharp);
        background: var(--surface);
      }
      .server-config__campo {
        display: grid;
        gap: var(--space-2);
        font-size: var(--text-sm);
        font-weight: 600;
      }
      .server-config__campo input {
        width: 100%;
        min-height: var(--tap-target);
        padding: 13px;
        border: var(--border-hairline) solid var(--line-field);
        border-radius: var(--radius-sharp);
        background: var(--surface-field);
        font: inherit;
        color: var(--ink);
      }
      .server-config__campo input:focus-visible {
        outline: var(--border-accent) solid var(--focus);
        outline-offset: 4px;
      }
      .server-config__acciones {
        display: flex;
        flex-wrap: wrap;
        gap: var(--space-2);
      }
      .server-config__prueba--ok {
        color: var(--success-ink);
      }
      .server-config__prueba--error {
        color: var(--danger-ink);
      }
    `,
  ],
})
export class ServerConfigComponent {
  readonly mobileConfig = inject(MobileConfigService);
  readonly config = this.mobileConfig;
  private readonly http = inject(HttpClient);

  readonly url = signal(this.mobileConfig.apiBaseUrl());
  readonly mensaje = signal('');
  readonly estadoPrueba = signal<'idle' | 'ok' | 'error'>('idle');
  readonly detallePrueba = signal('');

  guardar(): void {
    this.mensaje.set('');
    try {
      this.mobileConfig.establecerApiBaseUrl(this.url());
      this.mensaje.set('URL guardada correctamente.');
    } catch (error) {
      this.mensaje.set(
        error instanceof Error ? error.message : 'No se pudo guardar la URL del servidor.',
      );
    }
  }

  probarConexion(): void {
    this.estadoPrueba.set('idle');
    this.detallePrueba.set('');
    let base: string;
    try {
      base = this.mobileConfig.normalizarUrl(this.url());
    } catch (error) {
      this.estadoPrueba.set('error');
      this.detallePrueba.set(
        error instanceof Error ? error.message : 'La URL del servidor no es válida.',
      );
      return;
    }
    const endpoint = base ? `${base}/api/health` : '/api/health';

    this.http
      .get<{ status?: string }>(endpoint)
      .pipe(timeout(5000))
      .subscribe({
        next: (respuesta) => {
          if (respuesta?.status === 'ok') {
            this.estadoPrueba.set('ok');
            this.detallePrueba.set('Conexión correcta: la API respondió ok.');
          } else {
            this.estadoPrueba.set('error');
            this.detallePrueba.set('La API respondió, pero sin estado ok.');
          }
        },
        error: (error: unknown) => {
          this.estadoPrueba.set('error');
          this.detallePrueba.set(
            mensajeDeError(
              error,
              'No se pudo conectar con el servidor configurado. Revisa el Wi-Fi o la URL en Ajustes.',
            ),
          );
        },
      });
  }

  restablecer(): void {
    this.mobileConfig.restablecer();
    this.url.set(this.mobileConfig.apiBaseUrl());
    this.mensaje.set('Configuración restablecida por defecto.');
  }
}
