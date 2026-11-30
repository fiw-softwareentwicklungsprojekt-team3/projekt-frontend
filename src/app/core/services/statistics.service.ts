import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

/**
 * Anonymisierte Kennzahlen einer Kohorte aus GET /api/statistics/cohorts.
 * Entspricht dem Record `CohortStatisticsDto` im Backend (US-53a/US-53b).
 */
export interface CohortStatisticsDto {
  /** Startsemester der Kohorte, z. B. "WS 2024". */
  cohort: string;
  /** Anzahl Studierende in der Kohorte (immer mindestens 5). */
  studentCount: number;
  /** Durchschnittlich erreichte LP (nur BESTANDEN). */
  averageLp: number;
  /** averageLp bezogen auf 180 LP, in Prozent. */
  averageProgressPercent: number;
  /** Personen mit allen Pflichtmodulen aus Fachsemester 1–3. */
  completedSemesters1To3Count: number;
  /** Personen, die die Bachelorarbeit regulär anmelden dürfen (ab 151 LP). */
  bachelorThesisEligibleCount: number;
  /** Personen, die die Bachelorarbeit nur mit Zulassung anmelden dürfen (141–150 LP). */
  bachelorThesisWithApprovalCount: number;
}

/**
 * Lädt die anonymisierten Statistiken für Lehrende (/api/statistics).
 * Das Backend liefert nur Kohorten ab 5 Personen und nur an PROFESSOR_IN.
 */
@Injectable({ providedIn: 'root' })
export class StatisticsService {
  private readonly http = inject(HttpClient);

  /** Lädt alle Kohorten, chronologisch sortiert (Sortierung macht das Backend). */
  getCohortStatistics(): Observable<CohortStatisticsDto[]> {
    return this.http.get<CohortStatisticsDto[]>('/api/statistics/cohorts');
  }
}