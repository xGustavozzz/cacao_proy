import { Injectable, InjectionToken, inject } from '@angular/core';
import { Camera, CameraPlugin, CameraResultType, CameraSource } from '@capacitor/camera';

import { MobileConfigService } from './mobile-config.service';

export type FuenteCaptura = 'camara' | 'galeria';

export const CAPACITOR_CAMERA = new InjectionToken<Pick<CameraPlugin, 'getPhoto'>>(
  'CAPACITOR_CAMERA',
  {
    providedIn: 'root',
    // Envuelve el Proxy de Capacitor para evitar que Angular invoque `ngOnDestroy` sobre el plugin.
    factory: () => ({
      getPhoto: (options) => Camera.getPhoto(options),
    }),
  },
);

/**
 * Convierte una imagen codificada en base64 devuelta por Capacitor Camera a un
 * objeto `File` compatible con `FormData` y `POST /api/observaciones`.
 */
export function base64AArchivo(
  base64: string,
  formato: string,
  nombreBase = `captura-cacao-${Date.now()}`,
): File {
  const limpio = base64.includes(',') ? base64.split(',', 2)[1] : base64;
  const binario = globalThis.atob(limpio);
  const bytes = new Uint8Array(binario.length);
  for (let i = 0; i < binario.length; i += 1) {
    bytes[i] = binario.charCodeAt(i);
  }

  const esPng = formato.trim().toLowerCase() === 'png';
  const mime = esPng ? 'image/png' : 'image/jpeg';
  const extension = esPng ? 'png' : 'jpg';

  return new File([bytes], `${nombreBase}.${extension}`, { type: mime });
}

/**
 * Servicio de captura fotográfica nativa para Android con Capacitor.
 *
 * En navegador web conserva el selector `<input type="file">` estándar; en
 * Android abre la cámara o la galería del dispositivo mediante `@capacitor/camera`.
 */
@Injectable({ providedIn: 'root' })
export class CameraService {
  private readonly mobileConfig = inject(MobileConfigService);
  private readonly plugin = inject(CAPACITOR_CAMERA);

  readonly nativo = this.mobileConfig.entornoNativo.asReadonly();

  esDisponibleNativo(): boolean {
    return this.mobileConfig.esEntornoNativo();
  }

  async capturarFotografia(fuente: FuenteCaptura = 'camara'): Promise<File | null> {
    try {
      const photo = await this.plugin.getPhoto({
        quality: 85,
        allowEditing: false,
        resultType: CameraResultType.Base64,
        source: fuente === 'camara' ? CameraSource.Camera : CameraSource.Photos,
        correctOrientation: true,
      });

      if (!photo.base64String) {
        throw new Error('No se pudo obtener la fotografía desde el dispositivo.');
      }

      return base64AArchivo(
        photo.base64String,
        photo.format || 'jpeg',
        `captura-cacao-${Date.now()}`,
      );
    } catch (error) {
      if (this.esCancelacion(error)) {
        return null;
      }
      throw error;
    }
  }

  private esCancelacion(error: unknown): boolean {
    if (!error || typeof error !== 'object' || !('message' in error)) return false;
    const mensaje = String((error as { message: unknown }).message).toLowerCase();
    return mensaje.includes('cancel');
  }
}
