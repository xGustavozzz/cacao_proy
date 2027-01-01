import { DatePipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';
import { MobileConfigService } from '../../mobile/mobile-config.service';
import { etiquetaCategoria } from '../../utils/resultado';
import { PlatformApi } from '../api.service';
import { Evidence, FollowupCase, Page } from '../models';
import { SessionService } from '../session.service';
import { ViewState } from '../view-state';
@Component({
  selector: 'app-case-detail',
  imports: [FormsModule, RouterLink, DatePipe],
  templateUrl: './case-detail.html',
})
export class CaseDetailPage extends ViewState {
  private readonly api = inject(PlatformApi);
  private readonly mobileConfig = inject(MobileConfigService);
  readonly session = inject(SessionService);
  readonly etiquetaCategoria = etiquetaCategoria;
  private readonly id = inject(ActivatedRoute).snapshot.paramMap.get('id') ?? '';
  readonly data = signal<FollowupCase | null>(null);
  readonly evidence = signal<Evidence[]>([]);
  readonly evidenceTotal = signal(0);
  readonly team = signal<{ id: string; nombre: string }[]>([]);
  reviewPage = 1;
  evidencePage = 1;
  observacion = '';
  valoracion = '';
  notas = '';
  estado = 'en_revision';
  proxima = '';
  motivo = '';
  reapertura = '';
  responsable = '';
  constructor() {
    super();
    this.load();
  }
  load(): void {
    this.run(
      forkJoin({
        case: this.api.get<FollowupCase>('casos/' + encodeURIComponent(this.id), {
          page: this.reviewPage,
        }),
        evidence: this.api.get<Page<Evidence>>(
          'casos/' + encodeURIComponent(this.id) + '/observaciones',
          {
            page: this.evidencePage,
          },
        ),
      }),
      (result) => {
        this.data.set(result.case);
        this.evidence.set(result.evidence.items);
        this.evidenceTotal.set(result.evidence.total);
        if (!result.evidence.items.some((e) => e.id === this.observacion))
          this.observacion = result.evidence.items[0]?.id ?? '';
        if (!this.responsable) this.responsable = result.case.responsable_id ?? '';
        this.run(
          this.api.get<{ items: { id: string; nombre: string }[] }>('equipo', {
            parcela_id: result.case.parcela_id,
          }),
          (data) => this.team.set(data.items),
        );
      },
    );
  }
  canReview(): boolean {
    const c = this.data(),
      u = this.session.user();
    return !!c && u?.rol === 'tecnico' && (!c.responsable_id || c.responsable_id === u.id);
  }
  save(): void {
    const c = this.data();
    if (!c) return;
    const date = this.proxima ? new Date(this.proxima) : null;
    if (date && Number.isNaN(date.getTime())) {
      this.error.set('Revisa la fecha programada.');
      return;
    }
    this.run(
      this.api.post('casos/' + encodeURIComponent(this.id) + '/revisiones', {
        version: c.version,
        observacion_id: this.observacion,
        valoracion: this.valoracion,
        notas: this.notas,
        estado: this.estado,
        proxima_revision: this.estado === 'en_seguimiento' ? (date?.toISOString() ?? null) : null,
        motivo_cierre: this.estado === 'cerrado' ? this.motivo : '',
      }),
      () => {
        this.notice.set('Revisión guardada.');
        this.notas = '';
        this.valoracion = '';
        this.motivo = '';
        this.reviewPage = 1;
        this.load();
      },
    );
  }
  reopen(): void {
    this.run(
      this.api.post('casos/' + encodeURIComponent(this.id) + '/reabrir', {
        version: this.data()?.version,
        motivo: this.reapertura,
      }),
      () => {
        this.notice.set('Caso reabierto con motivo documentado.');
        this.estado = 'en_revision';
        this.proxima = '';
        this.motivo = '';
        this.reapertura = '';
        this.load();
      },
    );
  }
  assign(): void {
    this.run(
      this.api.patch('casos/' + encodeURIComponent(this.id) + '/responsable', {
        version: this.data()?.version,
        responsable_id: this.responsable,
      }),
      () => {
        this.notice.set('Responsable actualizado.');
        this.load();
      },
    );
  }
  moveReviews(delta: number): void {
    this.reviewPage += delta;
    this.load();
  }
  moveEvidence(delta: number): void {
    this.evidencePage += delta;
    this.load();
  }
  resolverImagen(url: string): string {
    return this.mobileConfig.resolverUrl(url);
  }
}
