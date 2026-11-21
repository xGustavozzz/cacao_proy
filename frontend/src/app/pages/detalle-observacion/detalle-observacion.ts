import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { timeout } from 'rxjs';

import { MobileConfigService } from '../../mobile/mobile-config.service';
import { Observacion } from '../../models/observacion';
import { AvisosService } from '../../services/avisos.service';
import { ObservacionesService } from '../../services/observaciones.service';
import { mensajeDeError } from '../../utils/errores-api';
import { FechasService } from '../../utils/fechas';
import { etiquetaCategoria, etiquetaEstado, formatearPuntuacion } from '../../utils/resultado';

type EstadoDetalle = 'cargando' | 'listo' | 'no-encontrado' | 'error';

/**
 * Detalle de una observación.
 *
 * Muestra la fotografía servida por `imagen_url`, la parcela, la fecha, las
 * notas, la metadata y el resultado. Con `pendiente_modelo` no se dibuja
 * clasificación ni puntuación: los campos de clasificación son `null`.
 */
@Component({
  selector: 'app-detalle-observacion',
  imports: [RouterLink],
  templateUrl: './detalle-observacion.html',
  styleUrl: './detalle-observacion.css',
})
export class DetalleObservacion implements OnInit {
  private readonly observaciones = inject(ObservacionesService);
  private readonly avisos = inject(AvisosService);
  private readonly fechas = inject(FechasService);
  private readonly mobileConfig = inject(MobileConfigService);
  private readonly ruta = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly estado = signal<EstadoDetalle>('cargando');
  protected readonly observacion = signal<Observacion | null>(null);
  protected readonly mensajeError = signal('');
  /** Confirmación mostrada cuando se llega desde un registro exitoso. */
  protected readonly recienCreada = signal(false);

  protected readonly etiquetaEstado = etiquetaEstado;
  protected readonly etiquetaCategoria = etiquetaCategoria;
  protected readonly formatearPuntuacion = formatearPuntuacion;

  ngOnInit(): void {
    // La confirmación solo aparece si se llega desde un registro exitoso.
    const id = this.ruta.snapshot.paramMap.get('id');
    if (id) {
      this.recienCreada.set(this.avisos.consumirCreada(id));
    }
    this.cargar();
  }

  protected fechaHora(fechaIso: string): string {
    return this.fechas.fechaHora(fechaIso);
  }

  protected resolverImagen(url: string): string {
    return this.mobileConfig.resolverUrl(url);
  }

  protected reintentar(): void {
    this.cargar();
  }

  private cargar(): void {
    const id = this.ruta.snapshot.paramMap.get('id');
    if (!id) {
      this.estado.set('no-encontrado');
      return;
    }

    this.estado.set('cargando');
    this.mensajeError.set('');

    this.observaciones
      .obtener(id)
      .pipe(timeout(10000), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (observacion) => {
          this.observacion.set(observacion);
          this.estado.set('listo');
        },
        error: (error: HttpErrorResponse) => {
          // Un id con formato inválido (422) tampoco corresponde a una
          // observación existente; no se presenta como fallo de conexión.
          if (error.status === 404 || error.status === 422) {
            this.estado.set('no-encontrado');
            return;
          }
          this.mensajeError.set(
            mensajeDeError(
              error,
              'No se pudo cargar la observación. Verifica que el backend esté en ejecución.',
            ),
          );
          this.estado.set('error');
        },
      });
  }
}
