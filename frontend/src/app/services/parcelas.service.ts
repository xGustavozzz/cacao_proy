import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';

import { Parcela, RespuestaParcelas } from '../models/parcela';

/**
 * Consulta las parcelas demostrativas disponibles.
 *
 * Usa una ruta relativa `/api`, redirigida al backend por el proxy de
 * Angular. Las parcelas de este avance son simuladas.
 */
@Injectable({ providedIn: 'root' })
export class ParcelasService {
  private readonly http = inject(HttpClient);

  /**
   * Obtiene la lista de parcelas.
   *
   * La API responde `{"items": [...]}`; el servicio devuelve solo los
   * elementos para simplificar su consumo en las páginas.
   */
  listar(): Observable<Parcela[]> {
    return this.http
      .get<RespuestaParcelas>('/api/parcelas')
      .pipe(map((respuesta) => respuesta?.items ?? []));
  }
}
