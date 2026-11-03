import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { forkJoin } from 'rxjs';
import { PlatformApi } from '../api.service';
import { Farm, Page, Role, User } from '../models';
import { ViewState } from '../view-state';
@Component({ selector: 'app-users', imports: [FormsModule], templateUrl: './users.html' })
export class UsersPage extends ViewState {
  private readonly api = inject(PlatformApi);
  readonly users = signal<User[]>([]);
  readonly farms = signal<Farm[]>([]);
  readonly total = signal(0);
  page = 1;
  editing: User | null = null;
  form = {
    nombre: '',
    email: '',
    password: '',
    rol: 'productor' as Role,
    activo: true,
    finca_ids: [] as string[],
  };
  constructor() {
    super();
    this.load();
  }
  load(): void {
    this.run(
      forkJoin({
        users: this.api.get<Page<User>>('usuarios', { page: this.page }),
        farms: this.api.get<Page<Farm>>('fincas', { page_size: 100 }),
      }),
      (data) => {
        this.users.set(data.users.items);
        this.total.set(data.users.total);
        this.farms.set(data.farms.items);
      },
    );
  }
  edit(user: User): void {
    this.editing = user;
    this.form = {
      nombre: user.nombre,
      email: user.email,
      password: '',
      rol: user.rol,
      activo: user.activo,
      finca_ids: [...user.finca_ids],
    };
  }
  reset(): void {
    this.editing = null;
    this.form = {
      nombre: '',
      email: '',
      password: '',
      rol: 'productor',
      activo: true,
      finca_ids: [],
    };
  }
  save(): void {
    const body = this.editing
      ? {
          nombre: this.form.nombre,
          rol: this.form.rol,
          activo: this.form.activo,
          finca_ids: this.form.finca_ids,
          version: this.editing.version,
        }
      : {
          nombre: this.form.nombre,
          email: this.form.email,
          password: this.form.password,
          rol: this.form.rol,
          finca_ids: this.form.finca_ids,
        };
    this.run(
      this.editing
        ? this.api.patch('usuarios/' + this.editing.id, body)
        : this.api.post('usuarios', body),
      () => {
        this.notice.set('Cuenta guardada.');
        this.reset();
        this.load();
      },
    );
  }
  move(delta: number): void {
    this.page += delta;
    this.load();
  }
}
