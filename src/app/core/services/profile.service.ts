import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { MeResponse } from './auth.service';

/** Body für PUT /api/me; der Request ändert genau eine Profileinstellung. */
export type UpdateMeRequest =
  | { startSemester: string; maxLpPerSemester?: never }
  | { maxLpPerSemester: number | null; startSemester?: never };

/**
 * Kapselt die API-Aufrufe für das Profil (/api/me).
 */
@Injectable({ providedIn: 'root' })
export class ProfileService {
  private readonly http = inject(HttpClient);

  /** Lädt die Profileinstellungen der angemeldeten Person. */
  getMe(): Observable<MeResponse> {
    return this.http.get<MeResponse>('/api/me');
  }

  /**
   * Ändert genau eine Profileinstellung.
   * @param request neues Startsemester oder persönliche LP-Grenze (null setzt den Standard)
   * @returns die aktualisierte MeResponse vom Backend
   */
  updateMe(request: UpdateMeRequest): Observable<MeResponse> {
    return this.http.put<MeResponse>('/api/me', request);
  }
}
