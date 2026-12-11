import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { PlatformApi } from '../api.service';
import { EditorialMotion } from '../animations/editorial-motion.directive';
import { Dashboard } from '../models';
import { SessionService } from '../session.service';
import { ViewState } from '../view-state';
import { forkJoin } from 'rxjs';
import { Parcela } from '../../models/parcela';
@Component({
  selector: 'app-dashboard',
  imports: [FormsModule, RouterLink, EditorialMotion],
  templateUrl: './dashboard.html',
})
export class DashboardPage extends ViewState {
  readonly plots = signal<Parcela[]>([]);
  plotName(id: string): string {
    const plot = this.plots().find((p) => p.id === id);
    return plot ? plot.codigo + ' · ' + plot.nombre : 'Parcela ' + id.slice(-6);
  }
  private readonly api = inject(PlatformApi);
  readonly session = inject(SessionService);
  readonly data = signal<Dashboard | null>(null);
  desde = '';
  hasta = '';
  readonly max = computed(() => Math.max(1, ...(this.data()?.por_dia.map((d) => d.total) ?? [])));
  constructor() {
    super();
    this.load();
  }
  load(): void {
    this.run(
      forkJoin({
        dashboard: this.api.get<Dashboard>('dashboard', {
          ...(this.desde ? { fecha_desde: this.desde } : {}),
          ...(this.hasta ? { fecha_hasta: this.hasta } : {}),
        }),
        plots: this.api.get<{ items: Parcela[] }>('parcelas'),
      }),
      (data) => {
        this.data.set(data.dashboard);
        this.plots.set(data.plots.items);
      },
    );
  }
}
