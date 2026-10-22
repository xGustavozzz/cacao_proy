import { Routes } from '@angular/router';

/**
 * Rutas del avance inicial.
 *
 * La ruta estática `nueva` se declara antes de la ruta dinámica `:id` para
 * que "nueva" no se interprete como un identificador de observación.
 */
export const routes: Routes = [
  {
    path: 'observaciones',
    loadComponent: () =>
      import('./pages/historial-observaciones/historial-observaciones').then(
        (modulo) => modulo.HistorialObservaciones,
      ),
    title: 'Historial de observaciones',
  },
];
