import { Routes } from '@angular/router';
import { accessGuard } from './platform/access';
export const routes: Routes = [
  {
    path: '',
    loadComponent: () => import('./pages/inicio/inicio').then((m) => m.Inicio),
    title: 'Inicio · Cacao Observa',
  },
  {
    path: 'acerca-de',
    loadComponent: () => import('./platform/pages/public').then((m) => m.PublicPage),
    data: { section: 'acerca' },
    title: 'Acerca de · Cacao Observa',
  },
  {
    path: 'guia',
    loadComponent: () => import('./platform/pages/public').then((m) => m.PublicPage),
    data: { section: 'guia' },
    title: 'Guía · Cacao Observa',
  },
  {
    path: 'contacto',
    loadComponent: () => import('./platform/pages/public').then((m) => m.PublicPage),
    data: { section: 'contacto' },
    title: 'Contacto · Cacao Observa',
  },
  {
    path: 'acceso',
    loadComponent: () => import('./platform/pages/login').then((m) => m.LoginPage),
    title: 'Acceso · Cacao Observa',
  },
  {
    path: 'panel',
    canActivate: [accessGuard],
    loadComponent: () => import('./platform/pages/dashboard').then((m) => m.DashboardPage),
    title: 'Panel · Cacao Observa',
  },
  {
    path: 'parcelas',
    canActivate: [accessGuard],
    loadComponent: () => import('./platform/pages/territory').then((m) => m.TerritoryPage),
    title: 'Territorio · Cacao Observa',
  },
  {
    path: 'geovisor',
    canActivate: [accessGuard],
    loadComponent: () => import('./platform/pages/geovisor/geovisor').then((m) => m.GeovisorPage),
    title: 'Geovisor · Cacao Observa',
  },
  {
    path: 'usuarios',
    canActivate: [accessGuard],
    data: { admin: true },
    loadComponent: () => import('./platform/pages/users').then((m) => m.UsersPage),
    title: 'Usuarios · Cacao Observa',
  },
  {
    path: 'auditoria',
    canActivate: [accessGuard],
    data: { admin: true },
    loadComponent: () => import('./platform/pages/audit').then((m) => m.AuditPage),
    title: 'Auditoría · Cacao Observa',
  },
  {
    path: 'cuenta',
    canActivate: [accessGuard],
    loadComponent: () => import('./platform/pages/profile').then((m) => m.ProfilePage),
    title: 'Mi cuenta · Cacao Observa',
  },
  {
    path: 'seguimiento',
    canActivate: [accessGuard],
    loadComponent: () => import('./platform/pages/cases').then((m) => m.CasesPage),
    title: 'Seguimiento · Cacao Observa',
  },
  {
    path: 'seguimiento/nuevo',
    canActivate: [accessGuard],
    loadComponent: () => import('./platform/pages/new-case').then((m) => m.NewCasePage),
    title: 'Abrir caso · Cacao Observa',
  },
  {
    path: 'seguimiento/:id',
    canActivate: [accessGuard],
    loadComponent: () => import('./platform/pages/case-detail').then((m) => m.CaseDetailPage),
    title: 'Caso · Cacao Observa',
  },
  {
    path: 'observaciones',
    canActivate: [accessGuard],
    loadComponent: () =>
      import('./pages/historial-observaciones/historial-observaciones').then(
        (m) => m.HistorialObservaciones,
      ),
    title: 'Historial · Cacao Observa',
  },
  {
    path: 'observaciones/nueva',
    canActivate: [accessGuard],
    loadComponent: () =>
      import('./pages/registrar-observacion/registrar-observacion').then(
        (m) => m.RegistrarObservacion,
      ),
    title: 'Registrar observación',
  },
  {
    path: 'observaciones/:id',
    canActivate: [accessGuard],
    loadComponent: () =>
      import('./pages/detalle-observacion/detalle-observacion').then((m) => m.DetalleObservacion),
    title: 'Detalle de la observación',
  },
  { path: '**', redirectTo: '' },
];
