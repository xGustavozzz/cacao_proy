import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { firstValueFrom, timeout } from 'rxjs';
import { Session, User } from './models';

@Injectable({ providedIn: 'root' })
export class SessionService {
  private readonly http = inject(HttpClient);
  readonly user = signal<User | null>(null);
  readonly csrf = signal('');
  private pending: Promise<User | null> | null = null;
  ensure(): Promise<User | null> {
    return (this.pending ??= firstValueFrom(
      this.http.get<Session>('/api/auth/me').pipe(timeout(10000)),
    )
      .then((session) => {
        this.apply(session);
        return session.usuario;
      })
      .catch((error: unknown) => {
        const status = error instanceof HttpErrorResponse ? error.status : undefined;
        if (status === 401 || status === 403) {
          this.expire();
        } else {
          this.pending = null;
        }
        return null;
      }));
  }
  async login(email: string, password: string): Promise<void> {
    const session = await firstValueFrom(
      this.http.post<Session>('/api/auth/login', { email, password }).pipe(timeout(15000)),
    );
    this.apply(session);
    this.pending = Promise.resolve(session.usuario);
  }
  async logout(): Promise<void> {
    await firstValueFrom(this.http.post('/api/auth/logout', {}));
    this.expire();
  }
  expire(): void {
    this.user.set(null);
    this.csrf.set('');
    this.pending = null;
  }
  private apply(session: Session): void {
    this.user.set(session.usuario);
    this.csrf.set(session.csrf_token);
  }
}
