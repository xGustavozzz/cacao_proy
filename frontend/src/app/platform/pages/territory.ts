import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { forkJoin } from 'rxjs';
import { PlatformApi } from '../api.service';
import { Farm, Page } from '../models';
import { Parcela } from '../../models/parcela';
import { SessionService } from '../session.service';
import { ViewState } from '../view-state';
type ManagedParcel = Parcela & { finca_id?: string | null; activo?: boolean; version?: number };
@Component({ selector: 'app-territory', imports: [FormsModule], templateUrl: './territory.html' })
export class TerritoryPage extends ViewState {
  private readonly api = inject(PlatformApi);
  readonly session = inject(SessionService);
  readonly farms = signal<Farm[]>([]);
  readonly plots = signal<ManagedParcel[]>([]);
  readonly totalFarms = signal(0);
  tab = 'parcelas';
  editing: ManagedParcel | Farm | null = null;
  form = { codigo: '', nombre: '', ubicacion: '', descripcion: '', finca_id: '', activo: true };
  constructor() {
    super();
    this.load();
  }
  load(): void {
    this.run(
      forkJoin({
        farms: this.api.get<Page<Farm>>('fincas', { page_size: 100 }),
        plots: this.api.get<{ items: ManagedParcel[] }>('parcelas'),
      }),
      (data) => {
        this.farms.set(data.farms.items);
        this.totalFarms.set(data.farms.total);
        this.plots.set(data.plots.items);
      },
    );
  }
  reset(tab = this.tab): void {
    this.tab = tab;
    this.editing = null;
    this.form = {
      codigo: '',
      nombre: '',
      ubicacion: '',
      descripcion: '',
      finca_id: '',
      activo: true,
    };
    this.error.set('');
  }
  edit(item: ManagedParcel | Farm): void {
    this.editing = item;
    this.form = {
      codigo: item.codigo,
      nombre: item.nombre,
      ubicacion: item.ubicacion ?? '',
      descripcion: ('descripcion' in item ? item.descripcion : '') ?? '',
      finca_id: ('finca_id' in item ? item.finca_id : '') ?? '',
      activo: item.activo ?? true,
    };
  }
  save(): void {
    const { codigo, nombre, ubicacion, descripcion } = this.form;
    const body = {
      codigo,
      nombre,
      ubicacion,
      descripcion,
      ...(this.tab === 'parcelas' ? { finca_id: this.form.finca_id } : {}),
      ...(this.editing ? { version: this.editing.version ?? 1, activo: this.form.activo } : {}),
    };
    const request = this.editing
      ? this.api.patch(this.tab + '/' + this.editing.id, body)
      : this.api.post(this.tab, body);
    this.run(request, () => {
      this.notice.set('Cambios guardados.');
      this.reset();
      this.load();
    });
  }
  farmName(id: string | null | undefined): string {
    return this.farms().find((f) => f.id === id)?.nombre ?? 'Histórica · sin finca asignada';
  }
}
