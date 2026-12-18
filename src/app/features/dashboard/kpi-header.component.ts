import { Component, computed, input } from '@angular/core';
import { MatCardModule } from '@angular/material/card';
import { CohortStatisticsDto, ModuleStatisticsDto } from '../../core/services/statistics.service';

@Component({
  selector: 'app-kpi-header',
  standalone: true,
  imports: [MatCardModule],
  template: `
    <section class="kpi-grid" aria-label="Dashboard-Kennzahlen">
      <mat-card class="kpi-card" appearance="outlined">
        <mat-card-header>
          <mat-card-title>Studierende gesamt</mat-card-title>
        </mat-card-header>
        <mat-card-content>
          <p class="kpi-wert">{{ studentCount() }}</p>
          <p class="kpi-hinweis">Studierende in Kohorten ab 5 Personen</p>
        </mat-card-content>
      </mat-card>

      <mat-card class="kpi-card" appearance="outlined">
        <mat-card-header>
          <mat-card-title>Ø-Fortschritt</mat-card-title>
        </mat-card-header>
        <mat-card-content>
          <p class="kpi-wert">{{ averageProgressDisplay() }} %</p>
          <p class="kpi-hinweis">Nach Studierendenzahl gewichteter Mittelwert</p>
        </mat-card-content>
      </mat-card>

      <mat-card class="kpi-card" appearance="outlined">
        <mat-card-header>
          <mat-card-title>Bachelorarbeit möglich</mat-card-title>
        </mat-card-header>
        <mat-card-content>
          <p class="kpi-wert">
            {{ bachelorThesisEligibleCount() }}
            <span class="kpi-anteil">({{ bachelorThesisShare() }} %)</span>
          </p>
          <p class="kpi-hinweis">Anzahl und Anteil an den Studierenden</p>
        </mat-card-content>
      </mat-card>

      <mat-card
        class="kpi-card"
        [class.kpi-card--critical]="
          !modulesLoading() && !modulesError() && criticalAttemptCount() > 0
        "
        appearance="outlined"
      >
        <mat-card-header>
          <mat-card-title>Kritische Fehlversuche</mat-card-title>
        </mat-card-header>
        <mat-card-content>
          <p class="kpi-wert">{{ criticalAttemptDisplay() }}</p>
          @if (modulesError()) {
            <p class="kpi-hinweis">Modulstatistiken sind nicht verfügbar</p>
          } @else if (modulesLoading()) {
            <p class="kpi-hinweis">Modulstatistiken werden geladen</p>
          } @else {
            <p class="kpi-hinweis">
              Summe über Module; eine Person kann in mehreren Modulen zählen
            </p>
          }
        </mat-card-content>
      </mat-card>
    </section>
  `,
  styles: [
    `
      @use '../../../styles/breakpoints' as bp;

      .kpi-grid {
        display: grid;
        grid-template-columns: repeat(4, minmax(0, 1fr));
        gap: 1rem;
        margin-bottom: 1.5rem;
      }
      .kpi-card {
        min-width: 0;
      }
      .kpi-card mat-card-header {
        padding-bottom: 0.25rem;
      }
      .kpi-card mat-card-title {
        font-size: 1rem;
      }
      .kpi-card mat-card-content {
        padding-top: 0.5rem;
      }
      .kpi-wert {
        margin: 0;
        font-size: 1.75rem;
        font-weight: 600;
        line-height: 1.2;
      }
      .kpi-anteil {
        font-size: 1rem;
        font-weight: 500;
      }
      .kpi-hinweis {
        margin: 0.4rem 0 0;
        color: rgba(0, 0, 0, 0.68);
        font-size: 0.8rem;
        line-height: 1.35;
      }
      .kpi-card--critical {
        border-color: var(--status-gesperrt);
        background: color-mix(in srgb, var(--status-gesperrt) 10%, white);
      }
      .kpi-card--critical .kpi-wert,
      .kpi-card--critical mat-card-title {
        color: var(--status-gesperrt);
      }

      @include bp.mobile {
        .kpi-grid {
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 0.75rem;
        }
        .kpi-wert {
          font-size: 1.5rem;
        }
      }
    `,
  ],
})
export class KpiHeaderComponent {
  readonly cohorts = input.required<CohortStatisticsDto[]>();
  readonly modules = input.required<ModuleStatisticsDto[]>();
  readonly selectedCohort = input<string | null>(null);
  readonly modulesLoading = input(false);
  readonly modulesError = input('');

  private readonly visibleCohorts = computed(() => {
    const selectedCohort = this.selectedCohort();
    return this.cohorts().filter((cohort) => !selectedCohort || cohort.cohort === selectedCohort);
  });

  readonly studentCount = computed(() =>
    this.visibleCohorts().reduce((sum, cohort) => sum + cohort.studentCount, 0),
  );

  readonly averageProgress = computed(() => {
    const cohorts = this.visibleCohorts();
    const totalStudents = this.studentCount();
    if (totalStudents === 0) {
      return 0;
    }

    const weightedProgress = cohorts.reduce(
      (sum, cohort) => sum + cohort.averageProgressPercent * cohort.studentCount,
      0,
    );
    return Math.round((weightedProgress / totalStudents) * 10) / 10;
  });
  readonly averageProgressDisplay = computed(() =>
    this.averageProgress().toFixed(1).replace('.', ','),
  );

  readonly bachelorThesisEligibleCount = computed(() =>
    this.visibleCohorts().reduce((sum, cohort) => sum + cohort.bachelorThesisEligibleCount, 0),
  );

  readonly bachelorThesisShare = computed(() => {
    const totalStudents = this.studentCount();
    return totalStudents > 0
      ? Math.round((this.bachelorThesisEligibleCount() / totalStudents) * 100)
      : 0;
  });

  readonly criticalAttemptCount = computed(() =>
    this.modules().reduce((sum, module) => sum + (module.criticalAttemptCount ?? 0), 0),
  );
  readonly criticalAttemptDisplay = computed(() =>
    this.modulesLoading() ? '…' : this.modulesError() ? '–' : this.criticalAttemptCount(),
  );
}
