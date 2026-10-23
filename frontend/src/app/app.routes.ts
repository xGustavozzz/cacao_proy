import { Routes } from '@angular/router';

/**
 * Rutas del avance inicial.
 *
 * La ruta estática `nueva` se declara antes de la ruta dinámica `:id` para
 * que "nueva" no se interprete como un identificador de observación. La
 * portada (`''`) es una página independiente del armazón.
 */
export const routes: Routes = [
  {
    path: '',
    loadComponent: () => import('./pages/inicio/inicio').then((modulo) => modulo.Inicio),
    title: 'Inicio · Cacao Observa',
  },
  {
    path: 'observaciones',
    loadComponent: () =>
      import('./pages/historial-observaciones/historial-observaciones').then(
        (modulo) => modulo.HistorialObservaciones,
      ),
    title: 'Historial de observaciones',
  },
  {
    path: 'observaciones/nueva',
    loadComponent: () =>
      import('./pages/registrar-observacion/registrar-observacion').then(
        (modulo) => modulo.RegistrarObservacion,
      ),
    title: 'Registrar observación',
  },
  {
    path: 'observaciones/:id',
    loadComponent: () =>
      import('./pages/detalle-observacion/detalle-observacion').then(
        (modulo) => modulo.DetalleObservacion,
      ),
    title: 'Detalle de la observación',
  },
];
