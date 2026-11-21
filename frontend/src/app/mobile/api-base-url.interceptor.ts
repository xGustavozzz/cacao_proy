import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';

import { MobileConfigService } from './mobile-config.service';

/**
 * Reescribe rutas relativas `/api/...` hacia la URL configurada del servidor
 * cuando la aplicación se ejecuta fuera de un mismo origen (por ejemplo,
 * dentro del WebView nativo de Capacitor en Android).
 */
export const apiBaseUrlInterceptor: HttpInterceptorFn = (request, next) => {
  if (!request.url.startsWith('/api/')) return next(request);

  const destino = inject(MobileConfigService).resolverUrl(request.url);
  if (destino === request.url) return next(request);

  return next(request.clone({ url: destino }));
};
