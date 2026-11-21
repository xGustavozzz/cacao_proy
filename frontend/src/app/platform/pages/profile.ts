import { Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { PlatformApi } from '../api.service';
import { SessionService } from '../session.service';
import { ViewState } from '../view-state';
import { ServerConfigComponent } from '../../mobile/server-config.component';
@Component({
  selector: 'app-profile',
  imports: [FormsModule, ServerConfigComponent],
  templateUrl: './profile.html',
})
export class ProfilePage extends ViewState {
  private readonly api = inject(PlatformApi);
  readonly session = inject(SessionService);
  private readonly router = inject(Router);
  actual = '';
  nueva = '';
  repeat = '';
  save(): void {
    if (this.nueva !== this.repeat) {
      this.error.set('Las contraseñas nuevas no coinciden.');
      return;
    }
    this.run(this.api.post('auth/password', { actual: this.actual, nueva: this.nueva }), () => {
      this.actual = '';
      this.nueva = '';
      this.repeat = '';
      this.session.expire();
      void this.router.navigate(['/acceso']);
    });
  }
}
