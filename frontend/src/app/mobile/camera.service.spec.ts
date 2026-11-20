import { TestBed } from '@angular/core/testing';
import { CameraResultType, CameraSource, Photo } from '@capacitor/camera';

import { base64AArchivo, CAPACITOR_CAMERA, CameraService } from './camera.service';
import { MobileConfigService } from './mobile-config.service';

describe('CameraService', () => {
  let service: CameraService;
  let mobileConfig: MobileConfigService;
  let getPhotoMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    delete (globalThis as { Capacitor?: unknown }).Capacitor;
    getPhotoMock = vi.fn();

    TestBed.configureTestingModule({
      providers: [{ provide: CAPACITOR_CAMERA, useValue: { getPhoto: getPhotoMock } }],
    });
    service = TestBed.inject(CameraService);
    mobileConfig = TestBed.inject(MobileConfigService);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    delete (globalThis as { Capacitor?: unknown }).Capacitor;
  });

  it('convierte base64 a File JPEG y PNG con tipo MIME correcto', () => {
    const base64 = globalThis.btoa('hola-cacao');

    const jpg = base64AArchivo(base64, 'jpeg', 'mazorca-1');
    expect(jpg.name).toBe('mazorca-1.jpg');
    expect(jpg.type).toBe('image/jpeg');
    expect(jpg.size).toBe(10);

    const png = base64AArchivo(`data:image/png;base64,${base64}`, 'png', 'mazorca-2');
    expect(png.name).toBe('mazorca-2.png');
    expect(png.type).toBe('image/png');
    expect(png.size).toBe(10);
  });

  it('delega disponibilidad nativa en MobileConfigService', () => {
    expect(service.esDisponibleNativo()).toBe(false);
    vi.spyOn(mobileConfig, 'esEntornoNativo').mockReturnValue(true);
    expect(service.esDisponibleNativo()).toBe(true);
  });

  it('captura fotografía desde cámara con Capacitor Camera y devuelve File', async () => {
    const base64 = globalThis.btoa('imagen-cacao');
    getPhotoMock.mockResolvedValue({
      base64String: base64,
      format: 'jpeg',
      saved: false,
    } as Photo);

    const archivo = await service.capturarFotografia('camara');

    expect(getPhotoMock).toHaveBeenCalledWith(
      expect.objectContaining({
        resultType: CameraResultType.Base64,
        source: CameraSource.Camera,
        correctOrientation: true,
      }),
    );
    expect(archivo).not.toBeNull();
    expect(archivo!.type).toBe('image/jpeg');
    expect(archivo!.name).toMatch(/^captura-cacao-\d+\.jpg$/);
  });

  it('devuelve null cuando la persona usuaria cancela la captura', async () => {
    getPhotoMock.mockRejectedValue(new Error('User cancelled photos app'));

    const archivo = await service.capturarFotografia('galeria');
    expect(archivo).toBeNull();
  });

  it('propaga errores reales de permisos o cámara', async () => {
    getPhotoMock.mockRejectedValue(new Error('Camera permission denied'));

    await expect(service.capturarFotografia('camara')).rejects.toThrow('Camera permission denied');
  });
});
