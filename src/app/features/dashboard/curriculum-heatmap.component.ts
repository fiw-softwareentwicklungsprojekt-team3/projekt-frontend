import { Component, computed, input, output } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { ModuleStatisticsDto } from '../../core/services/statistics.service';

export type HeatmapMetric = 'repeat' | 'grade' | 'critical';
export type HeatmapCategory = 'green' | 'yellow' | 'red' | 'neutral';

export const CURRICULUM_HEATMAP_THRESHOLDS = {
  repeat: { warning: 15, critical: 30 },
  grade: { good: 2.5, warning: 3.3 },
  critical: { warning: 1, critical: 3 },
} as const;

export function wiederholerquote(module: ModuleStatisticsDto): number | null {
  const attempts = module.passedCount + module.failedCount;
  return attempts > 0 ? Math.round((module.repeatCount / attempts) * 1000) / 10 : null;
}

export function heatmapWert(module: ModuleStatisticsDto, metric: HeatmapMetric): number | null {
  if (module.criticalAttemptCount === null) {
    return null;
  }
  switch (metric) {
    case 'repeat':
      return wiederholerquote(module);
    case 'grade':
      return module.averageGrade;
    case 'critical':
      return module.criticalAttemptCount;
  }
}

export function heatmapKategorie(
  module: ModuleStatisticsDto,
  metric: HeatmapMetric,
): HeatmapCategory {
  const value = heatmapWert(module, metric);
  if (value === null) {
    return 'neutral';
  }

  switch (metric) {
    case 'repeat':
      if (value < CURRICULUM_HEATMAP_THRESHOLDS.repeat.warning) {
        return 'green';
      }
      return value <= CURRICULUM_HEATMAP_THRESHOLDS.repeat.critical ? 'yellow' : 'red';
    case 'grade':
      if (value <= CURRICULUM_HEATMAP_THRESHOLDS.grade.good) {
        return 'green';
      }
      return value <= CURRICULUM_HEATMAP_THRESHOLDS.grade.warning ? 'yellow' : 'red';
    case 'critical':
      if (value === 0) {
        return 'green';
      }
      return value < CURRICULUM_HEATMAP_THRESHOLDS.critical.critical ? 'yellow' : 'red';
  }
}

@Component({
  selector: 'app-curriculum-heatmap',
  standalone: true,
  imports: [MatButtonModule, MatButtonToggleModule, MatIconModule, MatMenuModule],
  template: `
    <section class="heatmap" aria-labelledby="heatmap-title">
      <header class="heatmap-header">
        <div>
          <h3 id="heatmap-title">Curriculum-Heatmap</h3>
          <p class="heatmap-subtitle">Hürden nach Fachsemester · Anklicken für Moduldetails</p>
        </div>
        <mat-button-toggle-group
          aria-label="Kennzahl der Curriculum-Heatmap"
          [value]="metric()"
          (change)="metricGeaendert($event.value)"
        >
          <mat-button-toggle value="repeat">Wiederholerquote</mat-button-toggle>
          <mat-button-toggle value="grade">Ø-Note</mat-button-toggle>
          <mat-button-toggle value="critical">Kritische Versuche</mat-button-toggle>
        </mat-button-toggle-group>
      </header>

      <ul class="legende" aria-label="Legende">
        <li><span class="swatch green"></span>{{ gruenLegende() }}</li>
        <li><span class="swatch yellow"></span>{{ gelbLegende() }}</li>
        <li><span class="swatch red"></span>{{ rotLegende() }}</li>
        <li><span class="swatch neutral"></span>{{ neutralLegende() }}</li>
      </ul>

      @if (loading()) {
        <p role="status">Heatmap wird geladen …</p>
      } @else if (error()) {
        <p class="heatmap-error" role="alert">Heatmap nicht verfügbar: {{ error() }}</p>
      } @else if (semesterGruppen().length === 0) {
        <p class="heatmap-empty">Keine Module für diese Auswahl vorhanden.</p>
      } @else {
        <div class="semester-grid">
          @for (gruppe of semesterGruppen(); track gruppe.semester) {
            <section class="semester-row" [attr.aria-label]="gruppe.semester + '. Fachsemester'">
              <h4>{{ gruppe.semester }}. FS</h4>
              <div class="tiles">
                @for (module of gruppe.module; track module.code) {
                  <button
                    mat-button
                    type="button"
                    class="tile"
                    [class.tile-green]="kategorie(module) === 'green'"
                    [class.tile-yellow]="kategorie(module) === 'yellow'"
                    [class.tile-red]="kategorie(module) === 'red'"
                    [class.tile-neutral]="kategorie(module) === 'neutral'"
                    [matMenuTriggerFor]="details"
                    [attr.aria-label]="
                      module.code + ', ' + wertText(module) + ', Moduldetails öffnen'
                    "
                  >
                    <span class="tile-code">{{ module.code }}</span>
                    <span class="tile-value">{{ wertText(module) }}</span>
                  </button>
                  <mat-menu #details="matMenu">
                    <div
                      class="details"
                      role="group"
                      [attr.aria-label]="module.code + ' Moduldetails'"
                    >
                      <strong>{{ module.code }} · {{ module.name }}</strong>
                      <span>Fachsemester: {{ module.semester }}</span>
                      <span>Bestanden: {{ module.passedCount }}</span>
                      <span>Belegt: {{ module.enrolledCount }}</span>
                      <span>Nicht bestanden: {{ module.failedCount }}</span>
                      <span>Wiederholungen: {{ module.repeatCount }}</span>
                      <span>Wiederholerquote: {{ quoteText(module) }}</span>
                      <span
                        >Kritische Versuche:
                        {{ module.criticalAttemptCount ?? 'Zu wenige Daten' }}</span
                      >
                      <span
                        >Ø-Note:
                        {{ module.averageGrade === null ? 'Unbenotet' : noteText(module) }}</span
                      >
                    </div>
                  </mat-menu>
                }
              </div>
            </section>
          }
        </div>
      }
    </section>
  `,
  styles: [
    `
      @use '../../../styles/breakpoints' as bp;

      .heatmap {
        margin: 1.5rem 0;
      }
      .heatmap-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        flex-wrap: wrap;
        gap: 1rem;
      }
      h3,
      h4,
      .heatmap-subtitle {
        margin: 0;
      }
      .heatmap-subtitle {
        margin-top: 0.25rem;
        color: #666;
      }
      mat-button-toggle-group {
        display: flex;
        flex-wrap: wrap;
      }
      .legende {
        list-style: none;
        display: flex;
        flex-wrap: wrap;
        gap: 0.5rem 1rem;
        margin: 1rem 0;
        padding: 0;
      }
      .legende li {
        display: inline-flex;
        align-items: center;
        gap: 0.4rem;
      }
      .swatch {
        width: 1rem;
        height: 1rem;
        border: 1px solid currentColor;
        border-radius: 3px;
      }
      .swatch.green {
        background: color-mix(in srgb, var(--status-bestanden) 28%, white);
      }
      .swatch.yellow {
        background: color-mix(in srgb, var(--status-warnung) 30%, white);
      }
      .swatch.red {
        background: color-mix(in srgb, var(--status-gesperrt) 22%, white);
      }
      .swatch.neutral {
        background: #e5e5e5;
      }
      .semester-grid {
        display: grid;
        gap: 0.75rem;
      }
      .semester-row {
        display: grid;
        grid-template-columns: 5rem minmax(0, 1fr);
        align-items: start;
        gap: 0.75rem;
        padding: 0.75rem;
        border: 1px solid #ddd;
        border-radius: 8px;
      }
      .semester-row h4 {
        padding-top: 0.5rem;
      }
      .tiles {
        display: flex;
        flex-wrap: wrap;
        gap: 0.5rem;
      }
      .tile {
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        min-width: 5.5rem;
        min-height: 3.25rem;
        border: 1px solid #888;
        border-radius: 6px;
        line-height: 1.25;
        color: #171717;
      }
      .tile-green {
        background: color-mix(in srgb, var(--status-bestanden) 28%, white);
        border-color: var(--status-bestanden);
      }
      .tile-yellow {
        background: color-mix(in srgb, var(--status-warnung) 30%, white);
        border-color: var(--status-warnung);
      }
      .tile-red {
        background: color-mix(in srgb, var(--status-gesperrt) 22%, white);
        border-color: var(--status-gesperrt);
      }
      .tile-neutral {
        background: #e5e5e5;
        border-color: #777;
      }
      .tile-code {
        font-weight: 600;
      }
      .tile-value {
        font-size: 0.85rem;
        white-space: normal;
      }
      .details {
        display: grid;
        gap: 0.35rem;
        max-width: min(22rem, calc(100vw - 2rem));
        padding: 0.5rem 1rem;
        white-space: normal;
      }
      .details strong,
      .details span {
        overflow-wrap: anywhere;
      }
      .heatmap-error {
        color: var(--mat-sys-error);
      }

      @include bp.mobile {
        mat-button-toggle-group {
          width: 100%;
        }
        mat-button-toggle {
          flex: 1 1 auto;
          min-width: 44px;
        }
        .semester-row {
          grid-template-columns: 1fr;
          gap: 0.5rem;
        }
        .semester-row h4 {
          padding-top: 0;
        }
        .tile {
          min-width: 5rem;
          min-height: 44px;
          flex: 1 1 5rem;
        }
      }
    `,
  ],
})
export class CurriculumHeatmapComponent {
  readonly modules = input<ModuleStatisticsDto[]>([]);
  readonly metric = input<HeatmapMetric>('repeat');
  readonly metricChange = output<HeatmapMetric>();
  readonly loading = input(false);
  readonly error = input('');

  readonly semesterGruppen = computed(() => {
    const gruppen = new Map<number, ModuleStatisticsDto[]>();
    for (const module of this.modules()) {
      gruppen.set(module.semester, [...(gruppen.get(module.semester) ?? []), module]);
    }
    return [...gruppen.entries()]
      .sort(([left], [right]) => left - right)
      .map(([semester, module]) => ({ semester, module }));
  });

  kategorie(module: ModuleStatisticsDto): HeatmapCategory {
    return heatmapKategorie(module, this.metric());
  }

  metricGeaendert(value: unknown): void {
    if (value === 'repeat' || value === 'grade' || value === 'critical') {
      this.metricChange.emit(value);
    }
  }

  wertText(module: ModuleStatisticsDto): string {
    const value = heatmapWert(module, this.metric());
    if (value === null) {
      return this.neutraleBeschriftung(module);
    }
    if (this.metric() === 'repeat') {
      return `${value.toLocaleString('de-DE', { maximumFractionDigits: 1 })} %`;
    }
    return this.metric() === 'grade' ? this.noteText(module) : String(value);
  }

  quoteText(module: ModuleStatisticsDto): string {
    const quote = wiederholerquote(module);
    return quote === null
      ? 'Zu wenige Daten'
      : `${quote.toLocaleString('de-DE', { maximumFractionDigits: 1 })} %`;
  }

  noteText(module: ModuleStatisticsDto): string {
    return module.averageGrade?.toFixed(1).replace('.', ',') ?? this.neutraleBeschriftung(module);
  }

  gruenLegende(): string {
    switch (this.metric()) {
      case 'repeat':
        return `< ${CURRICULUM_HEATMAP_THRESHOLDS.repeat.warning} %`;
      case 'grade':
        return `≤ ${this.noteThreshold(CURRICULUM_HEATMAP_THRESHOLDS.grade.good)}`;
      case 'critical':
        return '0';
    }
  }

  gelbLegende(): string {
    switch (this.metric()) {
      case 'repeat':
        return `${CURRICULUM_HEATMAP_THRESHOLDS.repeat.warning}–${CURRICULUM_HEATMAP_THRESHOLDS.repeat.critical} %`;
      case 'grade':
        return `> ${this.noteThreshold(CURRICULUM_HEATMAP_THRESHOLDS.grade.good)} bis ${this.noteThreshold(CURRICULUM_HEATMAP_THRESHOLDS.grade.warning)}`;
      case 'critical':
        return `${CURRICULUM_HEATMAP_THRESHOLDS.critical.warning}–${CURRICULUM_HEATMAP_THRESHOLDS.critical.critical - 1}`;
    }
  }

  rotLegende(): string {
    switch (this.metric()) {
      case 'repeat':
        return `> ${CURRICULUM_HEATMAP_THRESHOLDS.repeat.critical} %`;
      case 'grade':
        return `> ${this.noteThreshold(CURRICULUM_HEATMAP_THRESHOLDS.grade.warning)}`;
      case 'critical':
        return `≥ ${CURRICULUM_HEATMAP_THRESHOLDS.critical.critical}`;
    }
  }

  neutralLegende(): string {
    return this.metric() === 'grade' ? 'Unbenotet / zu wenige Daten' : 'Zu wenige Daten';
  }

  private noteThreshold(value: number): string {
    return value.toFixed(1).replace('.', ',');
  }

  private neutraleBeschriftung(module: ModuleStatisticsDto): string {
    return module.criticalAttemptCount === null
      ? 'Zu wenige Daten'
      : this.metric() === 'grade'
        ? 'Unbenotet'
        : 'Zu wenige Daten';
  }
}
