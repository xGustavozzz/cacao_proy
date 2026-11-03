import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
@Injectable({ providedIn: 'root' })
export class PlatformApi {
  private readonly http = inject(HttpClient);
  get<T>(path: string, params: Record<string, string | number> = {}): Observable<T> {
    return this.http.get<T>('/api/' + path, { params });
  }
  post<T>(path: string, body: unknown): Observable<T> {
    return this.http.post<T>('/api/' + path, body);
  }
  patch<T>(path: string, body: unknown): Observable<T> {
    return this.http.patch<T>('/api/' + path, body);
  }
}
