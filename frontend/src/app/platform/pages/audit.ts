import { DatePipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { PlatformApi } from '../api.service';
import { AuditEvent, Page } from '../models';
import { ViewState } from '../view-state';
@Component({ selector: 'app-audit', imports: [DatePipe], templateUrl: './audit.html' })
export class AuditPage extends ViewState {
  private readonly api = inject(PlatformApi);
  readonly items = signal<AuditEvent[]>([]);
  readonly total = signal(0);
  page = 1;
  constructor() {
    super();
    this.load();
  }
  load(): void {
    this.run(this.api.get<Page<AuditEvent>>('auditoria', { page: this.page }), (data) => {
      this.items.set(data.items);
      this.total.set(data.total);
    });
  }
  move(delta: number): void {
    this.page += delta;
    this.load();
  }
}
