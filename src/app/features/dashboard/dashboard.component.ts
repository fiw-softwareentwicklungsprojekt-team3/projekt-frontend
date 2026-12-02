import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';
import { fehlermeldung } from '../../core/http/fehlermeldung';
import { CohortStatisticsDto, StatisticsService } from '../../core/services/statistics.service';

/** Gesamtzahl LP im Bachelor. */
const GESAMT_LP = 180;

/**
 * Anteil an der Kohorte in ganzen Prozent, z. B. 28 von 45 → 62.
 * Bei 0 Studierenden 0 (kommt vom Backend nicht vor, schützt aber vor Division durch 0).
 */
export function quote(anzahl: number, gesamt: number): number {
  return gesamt > 0 ? Math.round((anzahl / gesamt) * 100) : 0;
}

/** Eine Kohorte mit den fertig berechneten Quoten für die Anzeige. */
export interface KohortenAnzeige extends CohortStatisticsDto {
  semester1To3Quote: number;
  bachelorQuote: number;
}

/**
 * Dashboard für Lehrende (US-54): anonymisierte Kohorten-Statistiken aus
 * GET /api/statistics/cohorts, filterbar nach einer einzelnen Kohorte.
 */
@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [
    MatCardModule,
    MatFormFieldModule,
    MatIconModule,
    MatProgressBarModule,
    MatProgressSpinnerModule,
    MatSelectModule,
  ],
  template: `
    <section class="page-container">
      <header class="page-header">
        <div>
          <h1>Dashboard</h1>
          <p class="untertitel">Anonymisierter Fortschritt der Jahrgänge</p>
        </div>

        @if (kohorten().length > 0) {
          <mat-form-field appearance="outline" subscriptSizing="dynamic" class="kohorten-filter">
            <mat-label>Kohorte</mat-label>
            <mat-select
              [value]="filter()"
              (selectionChange)="filter.set($event.value)"
              aria-label="Kohorte auswählen"
            >
              <mat-option [value]="null">Alle Kohorten</mat-option>
              @for (k of kohorten(); track k.cohort) {
                <mat-option [value]="k.cohort">{{ k.cohort }}</mat-option>
              }
            </mat-select>
          </mat-form-field>
        }
      </header>

      @if (laedt()) {
        <div class="ladezustand" role="status">
          <mat-spinner diameter="36" />
          <span>Statistiken werden geladen</span>
        </div>
      } @else if (fehler()) {
        <div class="fehlerkasten" role="alert">
          <mat-icon>error_outline</mat-icon>
          <span>{{ fehler() }}</span>
        </div>
      } @else if (kohorten().length === 0) {
        <div class="leer">
          <mat-icon>groups</mat-icon>
          <p>Noch keine Kohorten mit mindestens 5 Studierenden vorhanden.</p>
        </div>
      } @else {
        <div class="kohorten-liste">
          @for (k of angezeigt(); track k.cohort) {
            <mat-card class="kohorte" appearance="outlined">
              <mat-card-header>
                <mat-card-title>{{ k.cohort }}</mat-card-title>
                <mat-card-subtitle>{{ k.studentCount }} Studierende</mat-card-subtitle>
              </mat-card-header>

              <mat-card-content>
                <div class="kennzahl">
                  <span class="label">Mittlerer Fortschritt</span>
                  <span class="wert">
                    {{ k.averageLp }} von {{ gesamtLp }} LP ({{ k.averageProgressPercent }} %)
                  </span>
                  <mat-progress-bar
                    mode="determinate"
                    [value]="k.averageProgressPercent"
                    [attr.aria-label]="'Mittlerer Fortschritt ' + k.cohort"
                  />
                </div>

                <div class="kennzahl">
                  <span class="label">Semester 1–3 abgeschlossen</span>
                  <span class="wert">
                    {{ k.completedSemesters1To3Count }} von {{ k.studentCount }}
                    <span class="quote">({{ k.semester1To3Quote }} %)</span>
                  </span>
                </div>

                <div class="kennzahl">
                  <span class="label">Bachelorarbeit möglich</span>
                  <span class="wert">
                    {{ k.bachelorThesisEligibleCount }} von {{ k.studentCount }}
                    <span class="quote">({{ k.bachelorQuote }} %)</span>
                  </span>
                  @if (k.bachelorThesisWithApprovalCount > 0) {
                    <span class="zusatz">
                      + {{ k.bachelorThesisWithApprovalCount }} mit Zulassung durch den
                      Prüfungsausschuss
                    </span>
                  }
                </div>
              </mat-card-content>
            </mat-card>
          }
        </div>
      }
    </section>
  `,
  styles: [
    `
      @use '../../../styles/breakpoints' as bp;

      .page-container {
        max-width: 1100px;
        margin: 2rem auto;
        padding: 0 1rem;
      }
      .page-header {
        display: flex;
        justify-content: space-between;
        align-items: flex-end;
        gap: 1rem;
        flex-wrap: wrap;
        margin-bottom: 1.5rem;
      }
      h1 {
        margin: 0;
      }
      .untertitel {
        margin: 0.25rem 0 0;
        color: #666;
      }
      .kohorten-filter {
        min-width: 220px;
      }
      .ladezustand,
      .fehlerkasten,
      .leer {
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 0.75rem;
      }
      .ladezustand {
        min-height: 120px;
      }
      .fehlerkasten {
        color: var(--mat-sys-error);
        background: color-mix(in srgb, var(--mat-sys-error) 8%, white);
        border: 1px solid var(--mat-sys-error);
        border-radius: 8px;
        padding: 1rem;
      }
      .leer {
        color: #666;
      }
      .kohorten-liste {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
        gap: 1rem;
      }
      .kohorte mat-card-content {
        display: flex;
        flex-direction: column;
        gap: 1rem;
        padding-top: 0.75rem;
      }
      .kennzahl {
        display: flex;
        flex-direction: column;
        gap: 0.25rem;
      }
      .label {
        font-size: 0.75rem;
        color: rgba(0, 0, 0, 0.6);
      }
      .wert {
        font-weight: 500;
      }
      .zusatz {
        font-size: 0.85rem;
        color: var(--status-warnung);
      }
      mat-progress-bar {
        --mat-progress-bar-active-indicator-color: var(--status-bestanden);
      }

      @include bp.mobile {
        .page-container {
          margin-top: 1rem;
        }
        .kohorten-filter {
          width: 100%;
        }
        .kohorten-liste {
          grid-template-columns: 1fr;
        }
      }
    `,
  ],
})
export class DashboardComponent implements OnInit {
  private readonly statisticsService = inject(StatisticsService);

  protected readonly gesamtLp = GESAMT_LP;

  /** Alle Kohorten vom Backend. */
  readonly kohorten = signal<CohortStatisticsDto[]>([]);
  /** Gewählte Kohorte; null = „Alle Kohorten“. */
  readonly filter = signal<string | null>(null);
  readonly laedt = signal(true);
  readonly fehler = signal('');

  /** Kohorten, die gerade angezeigt werden (alle oder nur die gewählte), mit Quoten. */
  readonly angezeigt = computed<KohortenAnzeige[]>(() => {
    const gewaehlt = this.filter();
    return this.kohorten()
      .filter((k) => !gewaehlt || k.cohort === gewaehlt)
      .map((k) => ({
        ...k,
        semester1To3Quote: quote(k.completedSemesters1To3Count, k.studentCount),
        bachelorQuote: quote(k.bachelorThesisEligibleCount, k.studentCount),
      }));
  });

  ngOnInit(): void {
    this.statisticsService.getCohortStatistics().subscribe({
      next: (kohorten) => {
        this.kohorten.set(kohorten);
        this.laedt.set(false);
      },
      error: (fehler) => {
        this.fehler.set(fehlermeldung(fehler, 'Die Statistiken konnten nicht geladen werden.'));
        this.laedt.set(false);
      },
    });
  }
}