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
        gap: 12px;
        padding: 16px;
        border: 1px solid var(--line);
        background: var(--paper-100);
      }
      .server-config__campo {
        display: grid;
        gap: 6px;
        font-size: 14px;
      }
      .server-config__campo input {
        min-height: 44px;
        padding: 10px 12px;
        border: 1px solid #b9b09f;
      }
      .server-config__acciones {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
      }
      .server-config__acciones button {
        min-height: 44px;
        padding: 10px 14px;
        cursor: pointer;
      }
      .server-config__prueba--ok {
        color: var(--forest-600);
      }
      .server-config__prueba--error {
        color: var(--danger);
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
  readonly mensajeError = this.mensaje;
  readonly error = this.mensaje;
  readonly estadoPrueba = signal<'idle' | 'ok' | 'error'>('idle');
  readonly estadoConexion = this.estadoPrueba;
  readonly detallePrueba = signal('');
  readonly detalle = this.detallePrueba;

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
    const endpoint = this.mobileConfig.resolverUrl('/api/health');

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

  probar(): void {
    this.probarConexion();
  }

  guardarUrl(): void {
    this.guardar();
  }

  restablecerPorDefecto(): void {
    this.restablecer();
  }
}
