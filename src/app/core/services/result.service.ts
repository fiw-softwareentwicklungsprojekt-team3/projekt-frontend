import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

/** Status einer Leistung. */
export type LeistungsStatus = 'BELEGT' | 'BESTANDEN' | 'NICHT_BESTANDEN';

/** Eine Leistung aus GET /api/results (ResultResponse). */
export interface ResultResponse {
  moduleCode: string;
  status: LeistungsStatus;
  semester: string | null;
  grade: number | null;
  attempts: number;
  offerCode: string | null;
  courseCode: string | null;
  courseTitle: string | null;
}

/** Eingabe für PUT /api/results/{moduleCode} (ResultRequest des Backends). */
export interface ResultRequest {
  status: LeistungsStatus;
  semester: string | null;
  grade: number | null;
  attempt: number | null;
  offerCode: string | null;
  courseCode: string | null;
  courseTitle: string | null;
}

/** Eingabe für einen einzelnen Eintrag im Batch-Import (POST /api/results/import). */
export interface ImportResultEntryRequest extends ResultRequest {
  moduleCode: string;
}

/** Eingabe für POST /api/results/import (US-86). */
export interface ImportResultsRequest {
  dryRun: boolean;
  results: ImportResultEntryRequest[];
}

/**
 * Zugriff auf die eigenen Leistungen (/api/results): Lesen, Speichern (PUT) und Löschen (DELETE).
 * Die Plan-Seite nutzt die Liste, um bestandene Module zu markieren; der Leistungsdialog speichert und löscht.
 */
@Injectable({ providedIn: 'root' })
export class ResultService {
  private readonly http = inject(HttpClient);

  /** Lädt alle Leistungen der angemeldeten Person. */
  getResults(): Observable<ResultResponse[]> {
    return this.http.get<ResultResponse[]>('/api/results');
  }

  /** Legt die Leistung für ein Modul an oder ändert sie (PUT /api/results/{moduleCode}). */
  saveResult(moduleCode: string, request: ResultRequest): Observable<ResultResponse> {
    return this.http.put<ResultResponse>(`/api/results/${encodeURIComponent(moduleCode)}`, request);
  }

  /** Löscht die Leistung für ein Modul (DELETE /api/results/{moduleCode}, Antwort 204). */
  deleteResult(moduleCode: string): Observable<void> {
    return this.http.delete<void>(`/api/results/${encodeURIComponent(moduleCode)}`);
  }
  /** Importiert Leistungen via POST /api/results/import (US-86). */
  importResults(request: ImportResultsRequest): Observable<unknown> {
    return this.http.post<unknown>('/api/results/import', request);
  }
}
