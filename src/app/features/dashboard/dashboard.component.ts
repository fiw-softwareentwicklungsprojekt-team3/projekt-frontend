import { BreakpointObserver } from '@angular/cdk/layout';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';
import { MatTableModule } from '@angular/material/table';
import { Subscription, map } from 'rxjs';
import { fehlermeldung } from '../../core/http/fehlermeldung';
import { APP_BREAKPOINTS } from '../../core/layout/breakpoints';
import {
  CohortStatisticsDto,
  ModuleStatisticsDto,
  StatisticsService,
} from '../../core/services/statistics.service';
import { KpiHeaderComponent } from './kpi-header.component';

/** Gesamtzahl LP im Bachelor. */
const GESAMT_LP = 180;

/**
 * Anteil an der Kohorte in ganzen Prozent, z. B. 28 von 45 → 62.
 * Bei 0 Studierenden 0 (kommt vom Backend nicht vor, schützt aber vor Division durch 0).
 */
export function quote(anzahl: number, gesamt: number): number {
  return gesamt > 0 ? Math.round((anzahl / gesamt) * 100) : 0;
}

/** Ab diesem Anteil an Wiederholungen (in Prozent) gilt ein Modul als auffällig. */
export const WIEDERHOLUNGSQUOTE_WARNUNG = 20;

/** Hervorhebung einer Modulzeile: kritische Versuche vor hoher Wiederholungsquote. */
export type ModulHinweis = 'fehler' | 'warnung' | null;

/**
 * Bewertet ein Modul für die farbliche Hervorhebung:
 * „fehler“ bei mindestens einem kritischen Versuch (ab 3. Versuch nicht bestanden),
 * „warnung“ bei einer Wiederholungsquote ab {@link WIEDERHOLUNGSQUOTE_WARNUNG} %.
 */
export function modulHinweis(m: ModuleStatisticsDto): ModulHinweis {
  if ((m.criticalAttemptCount ?? 0) > 0) {
    return 'fehler';
  }
  return wiederholungsquote(m) >= WIEDERHOLUNGSQUOTE_WARNUNG ? 'warnung' : null;
}

/**
 * Anteil der Leistungen mit Wiederholung an allen Leistungen des Moduls, in ganzen Prozent.
 *
 * Der Nenner enthält bewusst auch BELEGT: Das Backend (US-55) zählt in repeatCount alle
 * Leistungen mit anzahl_versuche > 1, also auch laufende Wiederholungen mit Status BELEGT.
 * Ohne BELEGT im Nenner könnte die Quote über 100 % steigen.
 */
export function wiederholungsquote(m: ModuleStatisticsDto): number {
  return quote(m.repeatCount, m.passedCount + m.enrolledCount + m.failedCount);
}

/** Durchschnittsnote mit Komma und einer Nachkommastelle, z. B. "2,3"; "–" ohne Note. */
export function noteAnzeige(note: number | null): string {
  return note === null ? '–' : note.toFixed(1).replace('.', ',');
}

/** Ein Modul mit Wiederholungsquote und Hervorhebung für die Tabelle. */
export interface ModulAnzeige extends ModuleStatisticsDto {
  wiederholungsquote: number;
  hinweis: ModulHinweis;
}

/** Eine Kohorte mit den fertig berechneten Quoten für die Anzeige. */
export interface KohortenAnzeige extends CohortStatisticsDto {
  semester1To3Quote: number;
  bachelorQuote: number;
}

/**
 * Dashboard für Lehrende (US-54, US-56): anonymisierte Kohorten-Statistiken aus
 * GET /api/statistics/cohorts, filterbar nach einer einzelnen Kohorte, und darunter
 * die Modul-Auswertung aus GET /api/statistics/modules. Der Kohorten-Filter gilt für
 * beide Bereiche, der Fachsemester-Filter nur für die Modul-Tabelle.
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
    MatTableModule,
    KpiHeaderComponent,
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
              (selectionChange)="kohorteWaehlen($event.value)"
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
        <app-kpi-header
          [cohorts]="kohorten()"
          [modules]="module()"
          [selectedCohort]="filter()"
          [modulesLoading]="moduleLaden()"
          [modulesError]="moduleFehler()"
        />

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

      <section class="modul-auswertung" aria-labelledby="modul-auswertung-titel">
        <header class="bereich-header">
          <div>
            <h2 id="modul-auswertung-titel">Modul-Auswertung</h2>
            <p class="untertitel">
              {{ filter() ?? 'Alle Kohorten' }} · Wiederholungen und kritische Versuche
            </p>
          </div>

          <mat-form-field appearance="outline" subscriptSizing="dynamic" class="semester-filter">
            <mat-label>Fachsemester</mat-label>
            <mat-select
              [value]="semesterFilter()"
              (selectionChange)="semesterFilter.set($event.value)"
              aria-label="Fachsemester auswählen"
            >
              <mat-option [value]="null">Alle Fachsemester</mat-option>
              @for (s of fachsemester; track s) {
                <mat-option [value]="s">{{ s }}. Fachsemester</mat-option>
              }
            </mat-select>
          </mat-form-field>
        </header>

        @if (moduleLaden()) {
          <div class="ladezustand" role="status">
            <mat-spinner diameter="36" />
            <span>Modul-Statistiken werden geladen</span>
          </div>
        } @else if (moduleFehler()) {
          <div class="fehlerkasten" role="alert">
            <mat-icon>error_outline</mat-icon>
            <span>{{ moduleFehler() }}</span>
          </div>
        } @else if (moduleAngezeigt().length === 0) {
          <div class="leer">
            <mat-icon>table_chart</mat-icon>
            <p>Keine Modul-Statistiken für diese Auswahl vorhanden.</p>
          </div>
        } @else {
          <p class="legende">
            <span class="legende-eintrag fehler">
              <mat-icon>error</mat-icon> kritische Versuche (ab 3. Versuch nicht bestanden)
            </span>
            <span class="legende-eintrag warnung">
              <mat-icon>warning</mat-icon> Wiederholungsquote ab {{ warnSchwelle }} %
            </span>
          </p>

          @if (istMobil()) {
            <div class="module-karten">
              @for (m of moduleAngezeigt(); track m.code) {
                <mat-card
                  class="modul-karte"
                  appearance="outlined"
                  [class.modul-karte-fehler]="m.hinweis === 'fehler'"
                  [class.modul-karte-warnung]="m.hinweis === 'warnung'"
                >
                  <mat-card-header>
                    <mat-card-title>
                      @if (m.hinweis === 'fehler') {
                        <mat-icon aria-label="Kritische Versuche">error</mat-icon>
                      } @else if (m.hinweis === 'warnung') {
                        <mat-icon aria-label="Hohe Wiederholungsquote">warning</mat-icon>
                      }
                      {{ m.code }} · {{ m.name }}
                    </mat-card-title>
                    <mat-card-subtitle>{{ m.semester }}. Fachsemester</mat-card-subtitle>
                  </mat-card-header>
                  <mat-card-content>
                    <div class="modul-karte-kennzahl">
                      <span>Bestanden / Belegt / Nicht bestanden</span>
                      <strong
                        >{{ m.passedCount }} / {{ m.enrolledCount }} / {{ m.failedCount }}</strong
                      >
                    </div>
                    <div class="modul-karte-kennzahl">
                      <span>Wiederholungen</span>
                      <strong>{{ m.repeatCount }} ({{ m.wiederholungsquote }} %)</strong>
                    </div>
                    <div class="modul-karte-kennzahl">
                      <span>Kritische Versuche</span>
                      <strong>{{ m.criticalAttemptCount ?? 0 }}</strong>
                    </div>
                    <div class="modul-karte-kennzahl">
                      <span>Ø Note</span>
                      <strong>{{ noteAnzeige(m.averageGrade) }}</strong>
                    </div>
                  </mat-card-content>
                </mat-card>
              }
            </div>
          }
          <div class="tabelle-scroll" [hidden]="istMobil()">
            <table mat-table [dataSource]="moduleAngezeigt()" class="modul-tabelle">
              <ng-container matColumnDef="code">
                <th mat-header-cell *matHeaderCellDef>Modul</th>
                <td mat-cell *matCellDef="let m">
                  <span class="modul-code">
                    @if (m.hinweis === 'fehler') {
                      <mat-icon
                        class="hinweis-icon"
                        aria-hidden="false"
                        aria-label="Kritische Versuche"
                        >error</mat-icon
                      >
                    } @else if (m.hinweis === 'warnung') {
                      <mat-icon
                        class="hinweis-icon"
                        aria-hidden="false"
                        aria-label="Hohe Wiederholungsquote"
                        >warning</mat-icon
                      >
                    }
                    {{ m.code }}
                  </span>
                </td>
              </ng-container>

              <ng-container matColumnDef="name">
                <th mat-header-cell *matHeaderCellDef>Name</th>
                <td mat-cell *matCellDef="let m">{{ m.name }}</td>
              </ng-container>

              <ng-container matColumnDef="semester">
                <th mat-header-cell *matHeaderCellDef>Sem.</th>
                <td mat-cell *matCellDef="let m">{{ m.semester }}</td>
              </ng-container>

              <ng-container matColumnDef="leistungen">
                <th mat-header-cell *matHeaderCellDef>Bestanden / Belegt / Nicht bestanden</th>
                <td mat-cell *matCellDef="let m">
                  {{ m.passedCount }} / {{ m.enrolledCount }} / {{ m.failedCount }}
                </td>
              </ng-container>

              <ng-container matColumnDef="wiederholungen">
                <th mat-header-cell *matHeaderCellDef>Wiederholungen</th>
                <td mat-cell *matCellDef="let m">
                  {{ m.repeatCount }} <span class="quote">({{ m.wiederholungsquote }} %)</span>
                </td>
              </ng-container>

              <ng-container matColumnDef="kritisch">
                <th mat-header-cell *matHeaderCellDef>Kritische Versuche</th>
                <td mat-cell *matCellDef="let m">{{ m.criticalAttemptCount }}</td>
              </ng-container>

              <ng-container matColumnDef="note">
                <th mat-header-cell *matHeaderCellDef>Ø Note</th>
                <td mat-cell *matCellDef="let m">{{ noteAnzeige(m.averageGrade) }}</td>
              </ng-container>

              <tr mat-header-row *matHeaderRowDef="modulSpalten"></tr>
              <tr
                mat-row
                *matRowDef="let m; columns: modulSpalten"
                class="modul-zeile"
                [class.zeile-fehler]="m.hinweis === 'fehler'"
                [class.zeile-warnung]="m.hinweis === 'warnung'"
              ></tr>
            </table>
          </div>
        }
      </section>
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
      .modul-auswertung {
        margin-top: 2.5rem;
      }
      .bereich-header {
        display: flex;
        justify-content: space-between;
        align-items: flex-end;
        gap: 1rem;
        flex-wrap: wrap;
        margin-bottom: 1rem;
      }
      h2 {
        margin: 0;
      }
      .semester-filter {
        min-width: 220px;
      }
      .legende {
        display: flex;
        flex-wrap: wrap;
        gap: 0.5rem 1.5rem;
        margin: 0 0 0.75rem;
        font-size: 0.85rem;
      }
      .legende-eintrag {
        display: inline-flex;
        align-items: center;
        gap: 0.25rem;
      }
      .legende-eintrag mat-icon,
      .hinweis-icon {
        font-size: 18px;
        width: 18px;
        height: 18px;
      }
      .legende-eintrag.fehler,
      .zeile-fehler .hinweis-icon {
        color: var(--status-gesperrt);
      }
      .legende-eintrag.warnung,
      .zeile-warnung .hinweis-icon {
        color: var(--status-warnung);
      }
      .tabelle-scroll {
        overflow-x: auto;
      }
      .modul-tabelle {
        width: 100%;
      }
      .modul-code {
        display: inline-flex;
        align-items: center;
        gap: 0.25rem;
        font-weight: 500;
        white-space: nowrap;
      }
      .zeile-fehler {
        background: color-mix(in srgb, var(--status-gesperrt) 10%, white);
        box-shadow: inset 4px 0 0 var(--status-gesperrt);
      }
      .zeile-warnung {
        background: color-mix(in srgb, var(--status-warnung) 10%, white);
        box-shadow: inset 4px 0 0 var(--status-warnung);
      }
      .modul-tabelle .quote {
        color: rgba(0, 0, 0, 0.6);
      }
      .module-karten {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(min(100%, 300px), 1fr));
        gap: 0.75rem;
      }
      .modul-karte {
        min-width: 0;
      }
      .modul-karte mat-card-title {
        display: flex;
        align-items: flex-start;
        gap: 0.35rem;
        overflow-wrap: anywhere;
        font-size: 1rem;
        line-height: 1.35;
      }
      .modul-karte mat-card-title mat-icon {
        flex: 0 0 auto;
      }
      .modul-karte mat-card-content {
        display: grid;
        gap: 0.6rem;
        padding-top: 0.75rem;
      }
      .modul-karte-kennzahl {
        display: flex;
        flex-wrap: wrap;
        justify-content: space-between;
        gap: 0.25rem 0.75rem;
      }
      .modul-karte-kennzahl span {
        overflow-wrap: anywhere;
      }
      .modul-karte-fehler {
        border-color: var(--status-gesperrt);
        box-shadow: inset 4px 0 0 var(--status-gesperrt);
      }
      .modul-karte-fehler mat-icon {
        color: var(--status-gesperrt);
      }
      .modul-karte-warnung {
        border-color: var(--status-warnung);
        box-shadow: inset 4px 0 0 var(--status-warnung);
      }
      .modul-karte-warnung mat-icon {
        color: var(--status-warnung);
      }
      mat-progress-bar {
        --mat-progress-bar-active-indicator-color: var(--status-bestanden);
      }

      @include bp.mobile {
        .page-container {
          margin-top: 1rem;
        }
        .kohorten-filter,
        .semester-filter {
          width: 100%;
          min-width: 0;
          font-size: 16px;
        }
        .kohorten-filter mat-select,
        .semester-filter mat-select {
          font-size: 16px;
        }
        .kohorten-liste {
          grid-template-columns: 1fr;
        }
        .kohorte mat-card-title,
        .kennzahl,
        .zusatz {
          overflow-wrap: anywhere;
        }
        .module-karten {
          grid-template-columns: 1fr;
        }
      }
    `,
  ],
})
export class DashboardComponent implements OnInit {
  private readonly statisticsService = inject(StatisticsService);
  private readonly breakpointObserver = inject(BreakpointObserver);
  /** Laufender Request für die Modul-Statistiken; wird bei neuem Filter abgebrochen. */
  private moduleAbo: Subscription | null = null;
  /** Schaltet die Modul-Auswertung unter 600 px auf eine lesbare Kartenansicht um. */
  protected readonly istMobil = toSignal(
    this.breakpointObserver.observe(APP_BREAKPOINTS.mobile).pipe(map((state) => state.matches)),
    { initialValue: false },
  );

  protected readonly gesamtLp = GESAMT_LP;
  protected readonly warnSchwelle = WIEDERHOLUNGSQUOTE_WARNUNG;
  protected readonly noteAnzeige = noteAnzeige;
  protected readonly fachsemester = [1, 2, 3, 4, 5, 6];
  protected readonly modulSpalten = [
    'code',
    'name',
    'semester',
    'leistungen',
    'wiederholungen',
    'kritisch',
    'note',
  ];

  /** Alle Kohorten vom Backend. */
  readonly kohorten = signal<CohortStatisticsDto[]>([]);
  /** Gewählte Kohorte; null = „Alle Kohorten“. */
  readonly filter = signal<string | null>(null);
  readonly laedt = signal(true);
  readonly fehler = signal('');

  /** Modul-Statistiken der gewählten Kohorte (bzw. aller Kohorten). */
  readonly module = signal<ModuleStatisticsDto[]>([]);
  /** Gewähltes Fachsemester; null = „Alle Fachsemester“. Filtert nur im Frontend. */
  readonly semesterFilter = signal<number | null>(null);
  readonly moduleLaden = signal(true);
  readonly moduleFehler = signal('');

  /** Module im gewählten Fachsemester mit Wiederholungsquote und Hervorhebung. */
  readonly moduleAngezeigt = computed<ModulAnzeige[]>(() => {
    const semester = this.semesterFilter();
    return this.module()
      .filter((m) => semester == null || m.semester === semester)
      .map((m) => ({ ...m, wiederholungsquote: wiederholungsquote(m), hinweis: modulHinweis(m) }));
  });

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
    this.ladeModule();
  }

  /** Setzt den Kohorten-Filter und lädt die Modul-Statistiken für diese Kohorte neu. */
  kohorteWaehlen(kohorte: string | null): void {
    this.filter.set(kohorte);
    this.ladeModule();
  }

  /**
   * Lädt GET /api/statistics/modules für die gewählte Kohorte.
   * Ein noch laufender Request wird vorher abgebrochen, damit bei schnellen
   * Wechseln keine veraltete Antwort die aktuelle überschreibt.
   */
  private ladeModule(): void {
    this.moduleAbo?.unsubscribe();
    this.moduleLaden.set(true);
    this.moduleFehler.set('');

    this.moduleAbo = this.statisticsService.getModuleStatistics(this.filter()).subscribe({
      next: (module) => {
        this.module.set(module);
        this.moduleLaden.set(false);
      },
      error: (fehler) => {
        this.module.set([]);
        this.moduleFehler.set(
          fehlermeldung(fehler, 'Die Modul-Statistiken konnten nicht geladen werden.'),
        );
        this.moduleLaden.set(false);
      },
    });
  }
}
