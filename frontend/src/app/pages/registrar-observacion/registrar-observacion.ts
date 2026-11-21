import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink, ActivatedRoute } from '@angular/router';
import { PlatformApi } from '../../platform/api.service';
import { FollowupCase } from '../../platform/models';
import { timeout } from 'rxjs';

import { CameraService, FuenteCaptura } from '../../mobile/camera.service';
import { Parcela } from '../../models/parcela';
import { AvisosService } from '../../services/avisos.service';
import { ObservacionesService } from '../../services/observaciones.service';
import { ParcelasService } from '../../services/parcelas.service';
import { mensajeDeError } from '../../utils/errores-api';

/** Límites del contrato para la carga de la fotografía. */
export const MAXIMO_BYTES = 5 * 1024 * 1024;
export const MAXIMO_CARACTERES_NOTAS = 1000;

type EstadoEnvio = 'edicion' | 'enviando';

/**
 * Registro de una observación fotográfica.
 *
 * Valida el formulario y el límite de tamaño antes de enviar, pero mantiene
 * las validaciones del servidor como autoridad. La vista previa se crea con
 * `URL.createObjectURL` y se libera al cambiar el archivo o al destruir la
 * vista para no dejar recursos en memoria.
 */
@Component({
  selector: 'app-registrar-observacion',
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './registrar-observacion.html',
  styleUrl: './registrar-observacion.css',
})
export class RegistrarObservacion implements OnInit {
  private readonly observaciones = inject(ObservacionesService);
  private readonly avisos = inject(AvisosService);
  private readonly parcelas = inject(ParcelasService);
  private readonly camara = inject(CameraService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly api = inject(PlatformApi);
  private readonly requestedCase = inject(ActivatedRoute, {
    optional: true,
  })?.snapshot.queryParamMap.get('caso');
  protected readonly caso = signal<FollowupCase | null>(null);

  protected readonly maximoBytes = MAXIMO_BYTES;
  protected readonly maximoCaracteres = MAXIMO_CARACTERES_NOTAS;

  protected readonly parcelasDisponibles = signal<Parcela[]>([]);
  protected readonly cargandoParcelas = signal(true);
  protected readonly estado = signal<EstadoEnvio>('edicion');
  protected readonly errorParcelas = signal('');

  /** Archivo válido seleccionado por la persona usuaria. */
  protected readonly archivo = signal<File | null>(null);
  /** URL de vista previa; se libera al reemplazarla o al destruir la vista. */
  protected readonly vistaPrevia = signal<string | null>(null);
  protected readonly errorArchivo = signal('');
  protected readonly errorEnvio = signal('');
  protected readonly capturandoFoto = signal(false);
  protected readonly esMovilNativo = this.camara.nativo;
  protected readonly sinConexion = signal(
    typeof navigator !== 'undefined' ? !navigator.onLine : false,
  );

  protected readonly formulario = new FormGroup({
    parcela_id: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    notas: new FormControl('', {
      nonNullable: true,
      validators: [Validators.maxLength(MAXIMO_CARACTERES_NOTAS)],
    }),
  });

  constructor() {
    // Libera la última vista previa cuando la vista se destruye.
    this.destroyRef.onDestroy(() => this.liberarVistaPrevia());
  }

  ngOnInit(): void {
    this.cargarParcelas();
    this.registrarEventosConexion();
    if (this.requestedCase) {
      this.api
        .get<FollowupCase>('casos/' + encodeURIComponent(this.requestedCase))
        .pipe(timeout(10000), takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: (caso) => {
            if (caso.estado === 'cerrado') {
              this.errorEnvio.set('El caso está cerrado. Reábrelo antes de aportar evidencia.');
              return;
            }
            this.caso.set(caso);
            this.formulario.controls.parcela_id.setValue(caso.parcela_id);
            this.formulario.controls.parcela_id.disable();
          },
          error: () => this.errorEnvio.set('No se pudo cargar el caso autorizado.'),
        });
    }
  }

  protected get enviando(): boolean {
    return this.estado() === 'enviando';
  }

  /** La parcela se marca como inválida solo después de un intento de envío. */
  protected get parcelaInvalida(): boolean {
    const control = this.formulario.controls.parcela_id;
    return control.invalid && control.touched;
  }

  /** Las notas se marcan como inválidas solo después de un intento de envío. */
  protected get notasInvalidas(): boolean {
    const control = this.formulario.controls.notas;
    return control.invalid && control.touched;
  }

  protected get notasRestantes(): number {
    return MAXIMO_CARACTERES_NOTAS - (this.formulario.controls.notas.value?.length ?? 0);
  }

  /** Carga las parcelas disponibles desde la API. */
  protected cargarParcelas(): void {
    this.cargandoParcelas.set(true);
    this.errorParcelas.set('');

    this.parcelas
      .listar()
      .pipe(timeout(5000), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (parcelas) => {
          this.parcelasDisponibles.set(parcelas);
          this.cargandoParcelas.set(false);
        },
        error: (error: HttpErrorResponse) => {
          this.parcelasDisponibles.set([]);
          this.errorParcelas.set(
            mensajeDeError(
              error,
              'No se pudieron cargar las parcelas. Verifica que el backend esté en ejecución.',
            ),
          );
          this.cargandoParcelas.set(false);
        },
      });
  }

  /**
   * Valida el archivo elegido antes de mostrarlo.
   *
   * Solo se admiten JPEG y PNG reales. El servidor vuelve a validar el
   * contenido del archivo y aplica el mismo límite de 5 MiB.
   */
  protected seleccionarArchivo(evento: Event): void {
    const entrada = evento.target as HTMLInputElement;
    const archivo = entrada.files?.[0] ?? null;
    this.aplicarArchivo(archivo, entrada);
  }

  /** Abre la cámara nativa o galería del dispositivo móvil mediante Capacitor. */
  protected async capturarDesdeDispositivo(fuente: FuenteCaptura): Promise<void> {
    if (this.capturandoFoto() || this.enviando) return;
    this.capturandoFoto.set(true);
    this.errorArchivo.set('');
    this.errorEnvio.set('');

    try {
      const archivo = await this.camara.capturarFotografia(fuente);
      if (archivo) {
        this.aplicarArchivo(archivo);
      }
    } catch (error) {
      const mensaje =
        error instanceof Error && error.message.trim()
          ? error.message
          : 'No se pudo acceder a la cámara o galería del dispositivo.';
      this.errorArchivo.set(mensaje);
    } finally {
      this.capturandoFoto.set(false);
    }
  }

  private aplicarArchivo(archivo: File | null, entrada?: HTMLInputElement): void {
    this.errorArchivo.set('');
    this.errorEnvio.set('');

    if (!archivo) {
      this.liberarVistaPrevia();
      this.archivo.set(null);
      return;
    }

    if (!['image/jpeg', 'image/png'].includes(archivo.type)) {
      this.errorArchivo.set('Selecciona una fotografía en formato JPEG o PNG.');
      this.limpiarEntrada(entrada);
      return;
    }

    if (archivo.size > MAXIMO_BYTES) {
      this.errorArchivo.set('La fotografía supera el límite de 5 MiB.');
      this.limpiarEntrada(entrada);
      return;
    }

    this.liberarVistaPrevia();
    this.archivo.set(archivo);
    this.vistaPrevia.set(URL.createObjectURL(archivo));
  }

  /** Envía el formulario si las validaciones locales se cumplen. */
  protected enviar(): void {
    if (this.enviando) return;
    if (this.requestedCase && !this.caso()) {
      this.errorEnvio.set('Carga un caso abierto antes de aportar evidencia.');
      return;
    }

    this.errorEnvio.set('');
    this.formulario.markAllAsTouched();

    const archivo = this.archivo();
    const archivoValido = archivo !== null && archivo.size <= MAXIMO_BYTES;
    if (!archivoValido) {
      this.errorArchivo.set(
        archivo
          ? 'La fotografía supera el límite de 5 MiB.'
          : 'Selecciona una fotografía en formato JPEG o PNG.',
      );
    }

    if (this.formulario.invalid) {
      this.errorEnvio.set('Completa la parcela y revisa las notas antes de enviar.');
      return;
    }

    // Sin un archivo válido no se envía, aunque la parcela sea válida.
    if (!archivo || !archivoValido) return;

    this.estado.set('enviando');
    const parcelaId = this.formulario.controls.parcela_id.value;
    const notas = this.formulario.controls.notas.value ?? '';

    const solicitud = this.caso()
      ? this.observaciones.crear(parcelaId, archivo, notas, this.caso()!.id)
      : this.observaciones.crear(parcelaId, archivo, notas);
    solicitud.pipe(timeout(20000), takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (observacion) => {
        this.estado.set('edicion');
        // La confirmación se conserva en memoria para el detalle y no se
        // repite al recargar la página.
        this.avisos.marcarCreada(observacion.id);
        void this.router.navigate(['/observaciones', observacion.id]);
      },
      error: (error: HttpErrorResponse) => {
        this.estado.set('edicion');
        // Se conserva lo que se pueda del formulario y se informa el fallo.
        this.errorEnvio.set(
          mensajeDeError(
            error,
            'No se pudo registrar la observación. Verifica la conexión e inténtalo de nuevo.',
          ),
        );
      },
    });
  }

  private readonly onConexionRestablecida = (): void => this.sinConexion.set(false);
  private readonly onConexionPerdida = (): void => this.sinConexion.set(true);

  private registrarEventosConexion(): void {
    if (typeof window === 'undefined') return;
    window.addEventListener('online', this.onConexionRestablecida);
    window.addEventListener('offline', this.onConexionPerdida);
    this.destroyRef.onDestroy(() => {
      window.removeEventListener('online', this.onConexionRestablecida);
      window.removeEventListener('offline', this.onConexionPerdida);
    });
  }

  private limpiarEntrada(entrada?: HTMLInputElement): void {
    if (entrada) {
      entrada.value = '';
    }
    this.liberarVistaPrevia();
    this.archivo.set(null);
  }

  private liberarVistaPrevia(): void {
    const url = this.vistaPrevia();
    if (url) {
      URL.revokeObjectURL(url);
      this.vistaPrevia.set(null);
    }
  }
}
