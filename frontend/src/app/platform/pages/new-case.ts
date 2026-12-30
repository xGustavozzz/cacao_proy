import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { PlatformApi } from '../api.service';
import { FollowupCase } from '../models';
import { MobileConfigService } from '../../mobile/mobile-config.service';
import { Observacion } from '../../models/observacion';
import { ViewState } from '../view-state';
@Component({
  selector: 'app-new-case',
  imports: [FormsModule, RouterLink],
  templateUrl: './new-case.html',
})
export class NewCasePage extends ViewState {
  private readonly api = inject(PlatformApi);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly mobileConfig = inject(MobileConfigService);
  readonly observation = signal<Observacion | null>(null);
  readonly team = signal<{ id: string; nombre: string }[]>([]);
  planta = '';
  mazorca = '';
  descripcion = '';
  responsable = '';
  constructor() {
    super();
    const id = this.route.snapshot.queryParamMap.get('observacion');
    if (!id) {
      this.error.set('Selecciona primero una observación del historial.');
      return;
    }
    this.run(this.api.get<Observacion>('observaciones/' + encodeURIComponent(id)), (data) => {
      this.observation.set(data);
      this.run(
        this.api.get<{ items: { id: string; nombre: string }[] }>('equipo', {
          parcela_id: data.parcela.id,
        }),
        (team) => this.team.set(team.items),
      );
    });
  }
  resolverImagen(url: string): string {
    return this.mobileConfig.resolverUrl(url);
  }
  save(): void {
    const obs = this.observation();
    if (!obs) return;
    this.run(
      this.api.post<FollowupCase>('casos', {
        observacion_id: obs.id,
        planta_codigo: this.planta,
        mazorca_codigo: this.mazorca,
        descripcion: this.descripcion,
        responsable_id: this.responsable || null,
      }),
      (data) => {
        void this.router.navigate(['/seguimiento', data.id]);
      },
    );
  }
}
