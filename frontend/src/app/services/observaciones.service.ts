import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { Observacion } from '../models/observacion';
import { ConsultaObservaciones, RespuestaObservaciones } from '../models/paginacion';

/** Cantidad de registros por página usada por el historial del avance. */
export const TAMANO_PAGINA = 20;

/**
 * Consulta y registra observaciones fotográficas.
 *
 * Todas las peticiones usan rutas relativas `/api` y el proxy de Angular.
 * El `Content-Type` de la carga multipart lo fija el navegador al construir
 * el `FormData`; el cliente no lo define manualmente.
 */
@Injectable({ providedIn: 'root' })
export class ObservacionesService {
  private readonly http = inject(HttpClient);

  /**
   * Lista observaciones con los filtros y la paginación del contrato.
   *
   * La API ordena por fecha descendente y, en empates, por id descendente.
   * Los filtros de fecha son inclusivos por día UTC.
   */
  listar(consulta: ConsultaObservaciones = {}): Observable<RespuestaObservaciones> {
    return this.http.get<RespuestaObservaciones>('/api/observaciones', {
      params: this.construirParametros(consulta),
    });
  }

  /** Obtiene el detalle de una observación por su identificador. */
  obtener(id: string): Observable<Observacion> {
    return this.http.get<Observacion>(`/api/observaciones/${encodeURIComponent(id)}`);
  }

  /**
   * Registra una observación con una fotografía.
   *
   * Envía `FormData` con las claves exactas `imagen`, `parcela_id` y
   * `notas`. El servidor asigna la fecha en UTC y responde 201 solo si el
   * registro se guardó.
   */
  crear(
    parcelaId: string,
    imagen: File,
    notas: string,
    casoId?: string,
    captura?: string,
  ): Observable<Observacion> {
    const datos = new FormData();
    datos.append('imagen', imagen);
    datos.append('parcela_id', parcelaId);
    datos.append('notas', notas ?? '');
    if (casoId) datos.append('caso_id', casoId);
    if (captura) datos.append('fecha_captura', captura);

    return this.http.post<Observacion>('/api/observaciones', datos);
  }

  /**
   * Construye los parámetros de consulta omitiendo valores vacíos.
   *
   * `page_size` por defecto es 20 y `page` por defecto es 1; el contrato
   * admite `page_size` de 1 a 100 y `page` mayor o igual a 1.
   */
  private construirParametros(consulta: ConsultaObservaciones): HttpParams {
    let params = new HttpParams()
      .set('page', String(consulta.page ?? 1))
      .set('page_size', String(consulta.page_size ?? TAMANO_PAGINA));

    if (consulta.parcela_id) params = params.set('parcela_id', consulta.parcela_id);
    if (consulta.fecha_desde) params = params.set('fecha_desde', consulta.fecha_desde);
    if (consulta.fecha_hasta) params = params.set('fecha_hasta', consulta.fecha_hasta);

    return params;
  }
}
