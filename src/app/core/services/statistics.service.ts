import { HttpClient, HttpParams } from '@angular/common/http';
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
 * Anonymisierte Kennzahlen eines Moduls aus GET /api/statistics/modules.
 * Entspricht dem Record `ModuleStatisticsDto` im Backend (US-55).
 */
export interface ModuleStatisticsDto {
  /** Modulcode, z. B. "B11". */
  code: string;
  /** Modulbezeichnung, z. B. "Programmierung 1". */
  name: string;
  /** Fachsemester laut StuPO (1–6). */
  semester: number;
  /** Anzahl Leistungen mit Status BESTANDEN. */
  passedCount: number;
  /** Anzahl Leistungen mit Status BELEGT. */
  enrolledCount: number;
  /** Anzahl Leistungen mit Status NICHT_BESTANDEN. */
  failedCount: number;
  /** Anzahl Leistungen mit mehr als einem Versuch. */
  repeatCount: number;
  /** Anzahl NICHT_BESTANDEN ab dem 3. Versuch; null bei unterdrückten Kohortendaten (< 5). */
  criticalAttemptCount: number | null;
  /** Durchschnittsnote der bestandenen Leistungen; null bei unbenoteten Modulen oder ohne Noten. */
  averageGrade: number | null;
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

  /**
   * Lädt die Statistiken aller Module, sortiert nach Fachsemester und Code (macht das Backend).
   * Mit cohort nur für Studierende dieses Startsemesters, z. B. "WS 2023".
   * Bei Kohorten unter 5 Personen liefert das Backend eine leere Liste.
   */
  getModuleStatistics(cohort?: string | null): Observable<ModuleStatisticsDto[]> {
    let params = new HttpParams();
    if (cohort) {
      params = params.set('cohort', cohort);
    }
    return this.http.get<ModuleStatisticsDto[]>('/api/statistics/modules', { params });
  }
}
