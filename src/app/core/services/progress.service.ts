import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { LeistungsStatus } from './result.service';

/**
 * Ein Pflichtmodul, das noch nicht bestanden ist.
 * Entspricht dem Record `OpenModuleDto` im Backend (US-58).
 */
export interface OpenModuleDto {
  moduleCode: string;
  moduleName: string;
  /** Empfohlenes Fachsemester laut Studienplan. */
  recommendedSemester: number;
  lp: number;
  /** BELEGT, NICHT_BESTANDEN oder null (noch keine Leistung). */
  resultStatus: Exclude<LeistungsStatus, 'BESTANDEN'> | null;
  /** true, wenn eine notwendige Voraussetzung nicht erfüllt ist. */
  locked: boolean;
  /** Gründe für die Sperre als fertiger Text, leer wenn das Modul frei ist. */
  lockReasons: string[];
}

/**
 * Antwort von GET /api/progress.
 * Entspricht dem Record `ProgressResponse` im Backend (US-58).
 */
export interface ProgressResponse {
  /** Summe der LP aller bestandenen Leistungen. */
  earnedLp: number;
  /** LP des ganzen Studiums (180). */
  totalLp: number;
  /** earnedLp in Prozent von totalLp, eine Nachkommastelle. */
  progressPercent: number;
  /** LP-gewichteter Notenschnitt; null, wenn es noch keine Note gibt. */
  averageGrade: number | null;
  /**
   * Größe X1 der Gesamtnote (StuPO § 15): LP-gewichteter Schnitt ohne 1. Semester (B11–B16),
   * B43, B65 und B66, mit zwei Nachkommastellen; null, wenn es dort noch keine Note gibt.
   */
  finalGradeAverage: number | null;
  /**
   * Gesamtnote X = 0,75·X1 + 0,15·Bachelorarbeit + 0,10·Kolloquium (StuPO § 15), eine
   * Nachkommastelle; null, solange Bachelorarbeit oder Kolloquium keine Note haben.
   */
  finalGrade: number | null;
  /** Bachelorarbeit regulär möglich (Sem. 1–3 bestanden, mindestens 151 LP). */
  bachelorThesisEligible: boolean;
  /** Bachelorarbeit nur mit Zulassung durch den Prüfungsausschuss (Sem. 1–3 bestanden, 141–150 LP). */
  bachelorThesisNeedsApproval: boolean;
  /** Offene Pflichtmodule, sortiert nach Fachsemester und Code. */
  openModules: OpenModuleDto[];
}

/**
 * Lädt den eigenen Studienfortschritt (GET /api/progress, nur für Studierende).
 * Berechnet wird alles im Backend; es zählen nur Leistungen, nicht der Plan.
 */
@Injectable({ providedIn: 'root' })
export class ProgressService {
  private readonly http = inject(HttpClient);

  /** Lädt den Fortschritt der angemeldeten Person. */
  getProgress(): Observable<ProgressResponse> {
    return this.http.get<ProgressResponse>('/api/progress');
  }
}
