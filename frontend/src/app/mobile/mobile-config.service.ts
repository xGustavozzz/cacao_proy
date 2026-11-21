import { Injectable, signal } from '@angular/core';
import { Capacitor } from '@capacitor/core';

export const CLAVE_API_BASE_URL = 'cacao_api_base_url';
export const URL_EMULADOR_ANDROID = 'http://10.0.2.2:8000';

interface CapacitorGlobal {
  Capacitor?: {
    isNativePlatform?: () => boolean;
  };
}

/**
 * Administra la URL base del servidor API para web y aplicación móvil Android.
 *
 * En navegador web mantiene rutas relativas `/api/...` mediante el proxy local o
 * el mismo origen. En Capacitor nativo usa `http://10.0.2.2:8000` por defecto
 * (o la URL configurada por la persona usuaria en `localStorage`). Nunca
 * almacena credenciales ni tokens de sesión.
 */
@Injectable({ providedIn: 'root' })
export class MobileConfigService {
  readonly entornoNativo = signal<boolean>(this.esEntornoNativo());
  readonly apiBaseUrl = signal<string>(this.leerUrlInicial());

  esEntornoNativo(): boolean {
    return (
      (globalThis as CapacitorGlobal).Capacitor?.isNativePlatform?.() === true ||
      Capacitor.isNativePlatform()
    );
  }

  normalizarUrl(url: string): string {
    const limpia = url.trim().replace(/\/+$/, '');
    if (!limpia) return '';

    let parsed: URL;
    try {
      parsed = new URL(limpia);
    } catch {
      throw new Error('La URL del servidor debe comenzar con http:// o https://.');
    }

    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      throw new Error('Solo se admiten direcciones http:// o https:// para el servidor.');
    }

    return limpia;
  }

  establecerApiBaseUrl(url: string): void {
    const normalizada = this.normalizarUrl(url);
    this.apiBaseUrl.set(normalizada);
    this.guardarEnAlmacenamiento(normalizada);
  }

  restablecer(): void {
    this.guardarEnAlmacenamiento('');
    const nativo = this.esEntornoNativo();
    this.entornoNativo.set(nativo);
    this.apiBaseUrl.set(nativo ? URL_EMULADOR_ANDROID : '');
  }

  resolverUrl(ruta: string): string {
    if (!ruta.startsWith('/api/')) return ruta;
    const base = this.apiBaseUrl();
    return base ? `${base}${ruta}` : ruta;
  }

  private leerUrlInicial(): string {
    const guardada = this.leerDesdeAlmacenamiento();
    if (guardada) {
      try {
        return this.normalizarUrl(guardada);
      } catch {
        this.guardarEnAlmacenamiento('');
      }
    }
    return this.esEntornoNativo() ? URL_EMULADOR_ANDROID : '';
  }

  private leerDesdeAlmacenamiento(): string {
    try {
      return globalThis.localStorage?.getItem(CLAVE_API_BASE_URL) ?? '';
    } catch {
      return '';
    }
  }

  private guardarEnAlmacenamiento(valor: string): void {
    try {
      if (!globalThis.localStorage) return;
      if (valor) {
        globalThis.localStorage.setItem(CLAVE_API_BASE_URL, valor);
      } else {
        globalThis.localStorage.removeItem(CLAVE_API_BASE_URL);
      }
    } catch {
      // Ignora entornos sin almacenamiento persistente disponible.
    }
  }
}
