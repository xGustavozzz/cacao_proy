import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { timeout } from 'rxjs';

import { MobileConfigService } from '../../mobile/mobile-config.service';
import { Observacion } from '../../models/observacion';
import { ConsultaObservaciones } from '../../models/paginacion';
import { Parcela } from '../../models/parcela';
import { ObservacionesService, TAMANO_PAGINA } from '../../services/observaciones.service';
import { ParcelasService } from '../../services/parcelas.service';
import { mensajeDeError } from '../../utils/errores-api';
import { FechasService } from '../../utils/fechas';
import { etiquetaCategoria, etiquetaEstado, formatearPuntuacion } from '../../utils/resultado';

type EstadoCarga = 'inicial' | 'cargando' | 'listo' | 'error';

/**
 * Historial de observaciones.
 *
 * Consume `GET /api/observaciones` con los filtros y la paginación del
 * contrato. El orden lo define la API (fecha descendente e id descendente),
 * por lo que el componente nunca reordena los registros recibidos.
 */
@Component({
  selector: 'app-historial-observaciones',
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './historial-observaciones.html',
  styleUrl: './historial-observaciones.css',
})
export class HistorialObservaciones implements OnInit {
  private readonly observaciones = inject(ObservacionesService);
  private readonly parcelas = inject(ParcelasService);
  private readonly fechas = inject(FechasService);
  private readonly mobileConfig = inject(MobileConfigService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly tamanoPagina = TAMANO_PAGINA;
  protected readonly estado = signal<EstadoCarga>('inicial');
  protected readonly lista = signal<Observacion[]>([]);
  protected readonly parcelasDisponibles = signal<Parcela[]>([]);
  protected readonly total = signal(0);
  protected readonly pagina = signal(1);
  protected readonly mensajeError = signal('');
  protected readonly errorParcelas = signal('');

  protected readonly filtros = new FormGroup({
    parcela_id: new FormControl('', { nonNullable: true }),
    fecha_desde: new FormControl('', { nonNullable: true }),
    fecha_hasta: new FormControl('', { nonNullable: true }),
  });

  ngOnInit(): void {
    this.cargarParcelas();
    this.consultar();
  }

  /** Total de páginas calculado con el total que informa la API. */
  protected get totalPaginas(): number {
    return Math.max(1, Math.ceil(this.total() / this.tamanoPagina));
  }

  /** Indica si el rango de fechas está invertido; en ese caso no se consulta. */
  protected get rangoInvertido(): boolean {
    const { fecha_desde: desde, fecha_hasta: hasta } = this.filtros.getRawValue();
    return Boolean(desde && hasta && desde > hasta);
  }

  protected get hayFiltros(): boolean {
    const f = this.filtros.getRawValue();
    return Boolean(f.parcela_id || f.fecha_desde || f.fecha_hasta);
  }

  protected fechaHora(fechaIso: string): string {
    return this.fechas.fechaHora(fechaIso);
  }

  protected resolverImagen(url: string): string {
    return this.mobileConfig.resolverUrl(url);
  }

  /** Etiqueta derivada del `resultado.estado` que informa la API. */
  protected etiquetaEstado(estado: string): string {
    return etiquetaEstado(estado);
  }

  protected readonly etiquetaCategoria = etiquetaCategoria;
  protected readonly formatearPuntuacion = formatearPuntuacion;

  /** Aplica los filtros: valida el rango y siempre vuelve a la página 1. */
  protected aplicarFiltros(): void {
    if (this.rangoInvertido) return;
    this.pagina.set(1);
    this.consultar();
  }

  /** Limpia los filtros y recarga desde la página 1. */
  protected limpiarFiltros(): void {
    this.filtros.reset({ parcela_id: '', fecha_desde: '', fecha_hasta: '' });
    this.pagina.set(1);
    this.consultar();
  }

  /** Navega a una página concreta dentro de los límites del total. */
  protected irAPagina(destino: number): void {
    if (destino < 1 || destino > this.totalPaginas || destino === this.pagina()) return;
    this.pagina.set(destino);
    this.consultar();
  }

  /** Reintenta la consulta tras un fallo, conservando los filtros actuales. */
  protected reintentar(): void {
    this.consultar();
  }

  /** Reintenta la carga de parcelas que alimenta el filtro. */
  protected reintentarParcelas(): void {
    this.cargarParcelas();
  }

  private cargarParcelas(): void {
    this.errorParcelas.set('');

    this.parcelas
      .listar()
      .pipe(timeout(5000), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (parcelas) => this.parcelasDisponibles.set(parcelas),
        // La falta de parcelas no impide consultar el historial; se informa
        // del fallo del filtro sin tapar el resultado de la consulta.
        error: (error: HttpErrorResponse) => {
          this.parcelasDisponibles.set([]);
          this.errorParcelas.set(
            mensajeDeError(error, 'No se pudieron cargar las parcelas para el filtro.'),
          );
        },
      });
  }

  private consultar(): void {
    if (this.rangoInvertido) return;

    this.estado.set('cargando');
    this.mensajeError.set('');

    this.observaciones
      .listar(this.construirConsulta())
      .pipe(timeout(10000), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (respuesta) => {
          this.lista.set(respuesta.items);
          this.total.set(respuesta.total);
          this.pagina.set(respuesta.page);
          this.estado.set('listo');
        },
        error: (error: HttpErrorResponse) => {
          this.lista.set([]);
          this.total.set(0);
          this.mensajeError.set(
            mensajeDeError(
              error,
              'No se pudo conectar con la API. Verifica que el backend esté en ejecución.',
            ),
          );
          this.estado.set('error');
        },
      });
  }

  private construirConsulta(): ConsultaObservaciones {
    const valores = this.filtros.getRawValue();
    return {
      page: this.pagina(),
      page_size: this.tamanoPagina,
      parcela_id: valores.parcela_id || undefined,
      fecha_desde: valores.fecha_desde || undefined,
      fecha_hasta: valores.fecha_hasta || undefined,
    };
  }
}
