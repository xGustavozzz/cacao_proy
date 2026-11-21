import { EditorialMotion } from '../animations/editorial-motion.directive';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { SessionService } from '../session.service';
import { safeDestination } from '../access';
import { mensajeDeError } from '../../utils/errores-api';
import { ServerConfigComponent } from '../../mobile/server-config.component';

@Component({
  selector: 'app-login',
  imports: [FormsModule, RouterLink, EditorialMotion, ServerConfigComponent],
  templateUrl: './login.html',
  styleUrl: './login.css',
})
export class LoginPage {
  private readonly session = inject(SessionService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  email = '';
  password = '';
  readonly busy = signal(false);
  readonly error = signal('');
  readonly passwordVisible = signal(false);
  async submit(): Promise<void> {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    try {
      await this.session.login(this.email, this.password);
      this.password = '';
      await this.router.navigateByUrl(
        safeDestination(this.route.snapshot.queryParamMap.get('volver')),
      );
    } catch (error) {
      this.error.set(mensajeDeError(error, 'No se pudo iniciar sesión.'));
    } finally {
      this.busy.set(false);
    }
  }
}
