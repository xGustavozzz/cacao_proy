import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';
import { SessionService } from './session.service';

export const accessGuard: CanActivateFn = async (route, state) => {
  const session = inject(SessionService),
    router = inject(Router);
  const user = await session.ensure();
  if (!user) return router.createUrlTree(['/acceso'], { queryParams: { volver: state.url } });
  if (route.data['admin'] && user.rol !== 'administrador') return router.createUrlTree(['/panel']);
  return true;
};
export const sessionInterceptor: HttpInterceptorFn = (request, next) => {
  if (!request.url.startsWith('/api/')) return next(request);
  const session = inject(SessionService),
    router = inject(Router);
  const writing = !['GET', 'HEAD', 'OPTIONS'].includes(request.method);
  return next(
    request.clone({
      withCredentials: true,
      setHeaders: writing && session.csrf() ? { 'X-CSRF-Token': session.csrf() } : {},
    }),
  ).pipe(
    catchError((error: HttpErrorResponse) => {
      if (error.status === 401 && !request.url.startsWith('/api/auth/')) {
        session.expire();
        void router.navigate(['/acceso'], { queryParams: { volver: router.url } });
      }
      return throwError(() => error);
    }),
  );
};
export function safeDestination(value: string | null): string {
  return value?.startsWith('/') && !value.startsWith('//') && !value.startsWith('/acceso')
    ? value
    : '/panel';
}
