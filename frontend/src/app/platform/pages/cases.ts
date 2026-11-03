import { DatePipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';
import { PlatformApi } from '../api.service';
import { FollowupCase, Page } from '../models';
import { Parcela } from '../../models/parcela';
import { ViewState } from '../view-state';
@Component({
  selector: 'app-cases',
  imports: [FormsModule, RouterLink, DatePipe],
  templateUrl: './cases.html',
})
export class CasesPage extends ViewState {
  private readonly api = inject(PlatformApi);
  readonly items = signal<FollowupCase[]>([]);
  readonly plots = signal<Parcela[]>([]);
  readonly total = signal(0);
  estado = '';
  parcela = '';
  page = 1;
  constructor() {
    super();
    this.load();
  }
  load(reset = false): void {
    if (reset) this.page = 1;
    this.run(
      forkJoin({
        cases: this.api.get<Page<FollowupCase>>('casos', {
          page: this.page,
          ...(this.estado ? { estado: this.estado } : {}),
          ...(this.parcela ? { parcela_id: this.parcela } : {}),
        }),
        plots: this.api.get<{ items: Parcela[] }>('parcelas'),
      }),
      (data) => {
        this.items.set(data.cases.items);
        this.total.set(data.cases.total);
        this.plots.set(data.plots.items);
      },
    );
  }
  plotName(id: string): string {
    return this.plots().find((p) => p.id === id)?.nombre ?? 'Parcela';
  }
  move(delta: number): void {
    this.page += delta;
    this.load();
  }
}
