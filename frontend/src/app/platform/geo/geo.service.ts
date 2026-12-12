/**
 * Acceso a la API del geovisor.
 *
 * Usa `PlatformApi` sin ampliarlo: `sessionInterceptor` ya inyecta el CSRF y
 * `apiBaseUrlInterceptor` ya reescribe la base a `10.0.2.2:8000` dentro de
 * Android, así que el geovisor funciona en el móvil sin tocar nada de red.
 * Por eso también todas las escrituras son `PATCH`, el verbo que `PlatformApi`
 * ya expone.
 */

import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { PlatformApi } from '../api.service';
import {
  Geometry,
  GeometriaGuardada,
  GeometryOrigin,
  Incidencia,
  PrevisualizacionImportacion,
  Territorio,
} from './geo.models';

@Injectable({ providedIn: 'root' })
export class GeoService {
  private readonly api = inject(PlatformApi);

  territorio(): Observable<Territorio> {
    return this.api.get<Territorio>('geo/territorio');
  }

  incidencia(desde = '', hasta = ''): Observable<Incidencia> {
    return this.api.get<Incidencia>('geo/incidencia', {
      ...(desde ? { fecha_desde: desde } : {}),
      ...(hasta ? { fecha_hasta: hasta } : {}),
    });
  }

  /**
   * Guarda la geometría de una parcela o finca.
   *
   * `geometria: null` la borra. No existe un endpoint tabular equivalente a
   * propósito: `PATCH /parcelas/{id}` vuelca el cuerpo completo con `$set`, así
   * que si la geometría viajara en ese formulario, cada guardado de la tabla la
   * borraría en silencio.
   */
  guardar(
    coleccion: 'parcelas' | 'fincas',
    id: string,
    version: number,
    geometria: Geometry | null,
    origen: Exclude<GeometryOrigin, 'semilla'> = 'dibujo',
  ): Observable<GeometriaGuardada> {
    return this.api.patch<GeometriaGuardada>(`${coleccion}/${id}/geometria`, {
      version,
      geometria,
      origen,
    });
  }

  /** Valida un archivo importado. No escribe nada: solo informa. */
  previsualizarImportacion(geometrias: Geometry[]): Observable<PrevisualizacionImportacion> {
    return this.api.post<PrevisualizacionImportacion>('geo/importaciones', { geometrias });
  }
}
