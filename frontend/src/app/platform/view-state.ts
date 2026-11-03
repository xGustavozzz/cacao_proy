import { DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Observable, timeout } from 'rxjs';
import { mensajeDeError } from '../utils/errores-api';
export abstract class ViewState {
  readonly busy = signal(false);
  readonly error = signal('');
  readonly notice = signal('');
  private readonly destroy = inject(DestroyRef);
  protected run<T>(request: Observable<T>, success: (value: T) => void): void {
    this.busy.set(true);
    this.error.set('');
    request.pipe(timeout(15000), takeUntilDestroyed(this.destroy)).subscribe({
      next: (value) => {
        this.busy.set(false);
        success(value);
      },
      error: (error) => {
        this.busy.set(false);
        this.error.set(
          mensajeDeError(error, 'No se pudo completar la operación. Intenta nuevamente.'),
        );
      },
    });
  }
}
