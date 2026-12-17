 feature/US-60-plan-kapazitaetspruefung
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, inject, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { PlanResponse, PlanService } from '../../core/services/plan.service';
import { ApiFehler } from '../../core/services/registration.service';

/**
 * Seite „Mein Studienplan“ für Studierende.
 * Zeigt pro Semester LP- und SWS-Summen sowie eine Warnung bei zu vielen LP.

import {
  CdkDrag,
  CdkDragDrop,
  CdkDragEnter,
  CdkDragExit,
  CdkDropList,
  DragDropModule,
} from '@angular/cdk/drag-drop';
import { BreakpointObserver } from '@angular/cdk/layout';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';
import { RouterLink } from '@angular/router';
import { Observable, catchError, forkJoin, map, of, switchMap } from 'rxjs';
import { fehlermeldung } from '../../core/http/fehlermeldung';
import { APP_BREAKPOINTS } from '../../core/layout/breakpoints';
import { ModuleDetailDto, ModuleDto, ModuleService } from '../../core/services/module.service';
import {
  PlanEntryDto,
  PlanEntryRequest,
  PlanResponse,
  PlanService,
} from '../../core/services/plan.service';
import { ResultResponse, ResultService } from '../../core/services/result.service';
import {
  SemesterArt,
  Turnus,
  parseSemester,
  passtZumTurnus,
  semesterSpalten,
} from '../../core/semester/semester';
import {
  ResultDialogComponent,
  ResultDialogData,
  ResultDialogErgebnis,
} from '../results/result-dialog.component';
import { PlanEntryComponent } from './plan-entry.component';

/** Eine angezeigte Semesterspalte, auch für Semester ohne Einträge. */
export interface SemesterSpalte {
  semester: string;
  art: SemesterArt;
  lp: number;
  sws: number;
  lpLimitExceeded: boolean;
  entries: PlanEntryDto[];
}

/**
 * Seite „Mein Studienplan“ für Studierende (US-40): der Plan als Semesterspalten.
 *
 * Grundgerüst, Zustände (Laden, Fehler, leerer Plan), LP-/SWS-Summen und die
 * Überlast-Warnung stammen aus #42 (Rawan, US-60) und wurden in die Spalten übernommen.
 *
 * Datenquellen:
 * - GET /api/plan: Plan nach Semestern gruppiert (nur Semester mit Einträgen, Lücken füllt semesterSpalten)
 * - GET /api/results: bestandene Module markieren und aus der Auswahl nehmen
 * - GET /api/modules: Turnus pro Modul für die Verschiebe-Auswahl
 * - GET /api/modules?term=WS|SS: Modulauswahl einer Spalte
 * - GET /api/modules/{code}: Angebote (offers) eines Moduls mit Auswahl
 *
 * Nach jedem Hinzufügen, Verschieben (per Auswahl oder Drag-and-drop, US-64) und Entfernen
 * wird GET /api/plan neu geladen, damit LP-Summen und Verstöße immer vom Backend kommen.
 */
@Component({
  selector: 'app-plan',
  standalone: true,
 feature/US-60-plan-kapazitaetspruefung
  imports: [MatIconModule, MatProgressSpinnerModule],

  imports: [
    DragDropModule,
    FormsModule,
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatProgressSpinnerModule,
    MatSelectModule,
    RouterLink,
    PlanEntryComponent,
  ],
 
  template: `
    <section class="page-container">
      <header class="page-header">
        <div>
          <h1>Mein Studienplan</h1>
          @if (plan()) {
            <p class="gesamt-lp">Gesamt: {{ plan()?.totalLp }} LP</p>
          }
        </div>
      </header>

      @if (laedt()) {
        <div class="ladezustand" role="status">
          <mat-spinner diameter="36" />
          <span>Studienplan wird geladen</span>
        </div>
      } @else if (fehler()) {
        <div class="fehlerkasten" role="alert">
          <mat-icon>error_outline</mat-icon>
          <span>{{ fehler() }}</span>
        </div>
 feature/US-60-plan-kapazitaetspruefung
      } @else if (plan()?.semesters?.length === 0) {
        <div class="leerer-plan">
          <mat-icon>school</mat-icon>
          <p>Noch keine Module eingeplant.</p>
        </div>
      } @else {
        <div class="semester-liste">
          @for (semester of plan()?.semesters ?? []; track semester.semester) {
            <article class="semester-card">
              <div class="semester-header">
                <h2>{{ semester.semester }}</h2>
                <div class="summen">
                  <span class="summe"><strong>{{ semester.lp }}</strong> LP</span>
                  <span class="summe"><strong>{{ semester.sws }}</strong> SWS</span>
                </div>
              </div>

              @if (semester.lpLimitExceeded) {
                <div class="warnung" role="alert">
                  <mat-icon>warning_amber</mat-icon>
                  <span>
                    Achtung: Dieses Semester hat {{ semester.lp }} LP.
                    Das empfohlene Limit von {{ plan()?.maxLpPerSemester }} LP ist überschritten.

      } @else {
        @if (planLeer()) {
          <div class="leerer-plan">
            <mat-icon>school</mat-icon>
            <p>Noch keine Module eingeplant.</p>
          </div>
        }

        @if (aktionsFehler()) {
          <div class="fehlerkasten aktionsfehler" role="alert">
            <mat-icon>error_outline</mat-icon>
            <span>{{ aktionsFehler() }}</span>
            <button
              mat-icon-button
              type="button"
              aria-label="Meldung schließen"
              (click)="aktionsFehler.set('')"
            >
              <mat-icon>close</mat-icon>
            </button>
          </div>
        }

        <div class="semester-liste" cdkDropListGroup [class.beschaeftigt]="beschaeftigt()">
          @for (spalte of spalten(); track spalte.semester) {
            <article
              class="semester-card"
              [class.ueberlast]="spalte.lpLimitExceeded"
              [class.drop-ziel]="zielSpalte() === spalte.semester"
              [class.drop-gesperrt]="spalteGesperrt(spalte)"
              [attr.aria-label]="spalte.semester"
            >
              <div class="semester-header">
                <h2>{{ spalte.semester }}</h2>
                <div class="summen">
                  <span class="summe"><strong>{{ spalte.lp }}</strong> LP</span>
                  <span class="summe"><strong>{{ spalte.sws }}</strong> SWS</span>
                </div>
              </div>

              @if (spalte.lpLimitExceeded) {
                <div class="warnung" role="status">
                  <mat-icon>warning_amber</mat-icon>
                  <span>
                    Achtung: Dieses Semester hat {{ spalte.lp }} LP und liegt damit über deiner
                    Grenze von {{ plan()?.maxLpPerSemester }} LP.
                  </span>
                  <a routerLink="/profile">Grenze ändern</a>
                </div>
              }

 feature/US-60-plan-kapazitaetspruefung
              <ul class="eintraege">
                @for (eintrag of semester.entries; track eintrag.id) {
                  <li>
                    <div>
                      <strong>{{ eintrag.moduleCode }}</strong>
                      <span>{{ eintrag.moduleName }}</span>
                    </div>
                    <span class="eintrag-lp">{{ eintrag.lp }} LP</span>
                  </li>
                }
              </ul>

              @if (spalteGesperrt(spalte)) {
                <div class="gesperrt-hinweis" role="status">
                  <mat-icon>block</mat-icon>
                  <span>Wird im {{ spalte.art }} nicht angeboten</span>
                </div>
              }

              <div
                class="eintraege"
                cdkDropList
                [cdkDropListData]="spalte.semester"
                [cdkDropListEnterPredicate]="kannAblegen"
                [cdkDropListSortingDisabled]="true"
                (cdkDropListEntered)="spalteBetreten($event)"
                (cdkDropListExited)="spalteVerlassen($event)"
                (cdkDropListDropped)="abgelegt($event)"
              >
                @for (eintrag of spalte.entries; track eintrag.id) {
                  <app-plan-entry
                    cdkDrag
                    [cdkDragData]="eintrag"
                    [cdkDragDisabled]="dragDeaktiviert()"
                    (cdkDragStarted)="dragGestartet(eintrag, spalte.semester)"
                    (cdkDragEnded)="dragBeendet()"
                    [eintrag]="eintrag"
                    [semester]="spalte.semester"
                    [spalten]="spaltenNamen()"
                    [turnus]="turnusVon().get(eintrag.moduleCode) ?? null"
                    [bestanden]="bestanden().has(eintrag.moduleCode)"
                    [leistung]="leistungen().get(eintrag.moduleCode) ?? null"
                    [gesperrt]="beschaeftigt()"
                    [ziehbar]="!istMobil()"
                    (verschieben)="verschieben(eintrag, $event)"
                    (entfernen)="entfernen(eintrag)"
                    (leistungOeffnen)="leistungDialogOeffnen(eintrag)"
                  />
                }
              </div>

              @if (offeneSpalte() === spalte.semester) {
                <form class="hinzufuegen" (submit)="$event.preventDefault(); einplanen()">
                  @if (auswahlLaedt()) {
                    <div class="auswahl-laedt" role="status">
                      <mat-spinner diameter="20" /> Module werden geladen
                    </div>
                  } @else {
                    <mat-form-field appearance="outline" subscriptSizing="dynamic">
                      <mat-label>Modul ({{ spalte.art }})</mat-label>
                      <mat-select
                        name="modul"
                        [ngModel]="gewaehltesModul()"
                        (ngModelChange)="modulGewaehlt($event)"
                      >
                        @for (m of auswahlOhneBestandene(); track m.code) {
                          <mat-option [value]="m.code" [disabled]="geplanteCodes().has(m.code)">
                            {{ m.code }} – {{ m.name }} ({{ m.lp }} LP)
                            @if (geplanteCodes().has(m.code)) {
                              · schon im Plan
                            }
                          </mat-option>
                        }
                      </mat-select>
                    </mat-form-field>

                    @if (modulDetail()?.offers?.length) {
                      <mat-form-field appearance="outline" subscriptSizing="dynamic">
                        <mat-label>Angebot (optional)</mat-label>
                        <mat-select
                          name="angebot"
                          [ngModel]="offerCode()"
                          (ngModelChange)="offerCode.set($event)"
                        >
                          <mat-option [value]="null">Noch offen</mat-option>
                          @for (o of modulDetail()?.offers ?? []; track o.code) {
                            <mat-option [value]="o.code">{{ o.code }} – {{ o.name }}</mat-option>
                          }
                        </mat-select>
                      </mat-form-field>
                    }

                    @if (freieVeranstaltung()) {
                      <mat-form-field appearance="outline" subscriptSizing="dynamic">
                        <mat-label>Veranstaltungsnummer (optional)</mat-label>
                        <input
                          matInput
                          name="courseCode"
                          maxlength="30"
                          [ngModel]="courseCode()"
                          (ngModelChange)="courseCode.set($event)"
                        />
                      </mat-form-field>
                      <mat-form-field appearance="outline" subscriptSizing="dynamic">
                        <mat-label>Veranstaltungstitel (optional)</mat-label>
                        <input
                          matInput
                          name="courseTitle"
                          maxlength="150"
                          [ngModel]="courseTitle()"
                          (ngModelChange)="courseTitle.set($event)"
                        />
                      </mat-form-field>
                    }

                    <div class="formular-knoepfe">
                      <button
                        mat-flat-button
                        type="submit"
                        [disabled]="!gewaehltesModul() || beschaeftigt()"
                      >
                        Einplanen
                      </button>
                      <button mat-button type="button" (click)="formularSchliessen()">
                        Abbrechen
                      </button>
                    </div>
                  }
                </form>
              } @else {
                <button
                  mat-stroked-button
                  type="button"
                  class="plus"
                  [disabled]="beschaeftigt()"
                  (click)="formularOeffnen(spalte)"
                >
                  <mat-icon>add</mat-icon> Modul hinzufügen
                </button>
              }
            </article>
          }
        </div>
      }
    </section>
  `,
  styles: [
    `
      .page-container {
        margin: 2rem auto;
        padding: 0 1rem;
      }
      .page-header {
        display: flex;
        justify-content: space-between;
        align-items: center;
        margin-bottom: 1.5rem;
      }
      h1 {
        margin: 0;
      }
      .gesamt-lp {
        margin: 0.25rem 0 0;
        color: #555;
      }
      .ladezustand,
      .leerer-plan,
      .fehlerkasten {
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
      .aktionsfehler {
        justify-content: flex-start;
        margin-bottom: 1rem;
        padding: 0.25rem 0.25rem 0.25rem 1rem;
      }
      .aktionsfehler span {
        flex: 1;
      }
      .leerer-plan {
        color: #666;
        margin-bottom: 1rem;
      }
      .semester-liste {
        display: flex;
        gap: 1rem;
        overflow-x: auto;
        align-items: flex-start;
        padding-bottom: 0.5rem;
      }
      .beschaeftigt {
        opacity: 0.7;
      }
      .semester-card {
        position: relative;
        flex: 0 0 270px;
        display: flex;
        flex-direction: column;
        gap: 0.5rem;
        border: 1px solid #ddd;
        border-radius: 10px;
        background: white;
        padding: 1rem;
        transition:
          border-color 150ms ease,
          background-color 150ms ease,
          box-shadow 150ms ease;
      }
      .semester-card.ueberlast {
        border-color: var(--status-warnung);
      }
      .semester-card:has(.eintraege.cdk-drop-list-receiving) {
        border-style: dashed;
        border-color: color-mix(in srgb, var(--htw-green) 60%, #ddd);
      }
      .semester-card.drop-ziel {
        border-style: solid;
        border-color: var(--htw-green);
        background: #f4faeb;
        box-shadow: 0 0 0 2px color-mix(in srgb, var(--htw-green) 30%, transparent);
      }
      .semester-card.drop-gesperrt {
        border-style: solid;
        border-color: var(--status-gesperrt);
        background: #fdecea;
        cursor: not-allowed;
      }
      .semester-card.drop-gesperrt:hover {
        box-shadow: 0 0 0 2px color-mix(in srgb, var(--status-gesperrt) 35%, transparent);
      }
      .semester-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 0.5rem;
      }
      .semester-header h2 {
        margin: 0;
        font-size: 1.1rem;
      }
      .summen {
        display: flex;
        gap: 0.4rem;
      }
      .summe {
        border-radius: 999px;
        background: #f1f5eb;
        padding: 0.3rem 0.6rem;
        font-size: 0.85rem;
      }
      .warnung {
        display: flex;
        align-items: center;
        gap: 0.5rem;
        border: 1px solid var(--status-warnung);
        border-radius: 8px;
        background: #fff7ed;
        color: #8a3d00;
        padding: 0.5rem;
        font-size: 0.85rem;
      }
      .gesperrt-hinweis {
        position: absolute;
        top: 3.1rem;
        left: 1rem;
        right: 1rem;
        z-index: 2;
        pointer-events: none;
        display: flex;
        align-items: center;
        gap: 0.5rem;
        border: 1px solid var(--status-gesperrt);
        border-radius: 8px;
        background: color-mix(in srgb, var(--status-gesperrt) 12%, white);
        color: var(--status-gesperrt);
        padding: 0.45rem 0.5rem;
        font-size: 0.85rem;
        font-weight: 500;
        box-shadow: 0 2px 8px rgba(0, 0, 0, 0.12);
      }
      .warnung mat-icon,
      .gesperrt-hinweis mat-icon {
        flex-shrink: 0;
      }
      .eintraege,
      .hinzufuegen {
        display: flex;
        flex-direction: column;
        gap: 0.5rem;
      }
      .eintraege {
        min-height: 3.5rem;
      }
      .cdk-drag-preview {
        box-sizing: border-box;
        border-radius: 6px;
        box-shadow: 0 8px 20px rgba(0, 0, 0, 0.22);
        opacity: 0.95;
        cursor: grabbing;
      }
      .cdk-drag-placeholder {
        opacity: 0.35;
        border: 2px dashed var(--htw-green);
        border-radius: 6px;
        box-sizing: border-box;
      }
      .cdk-drag-animating {
        transition: transform 200ms cubic-bezier(0, 0, 0.2, 1);
      }
      .hinzufuegen {
        border: 1px dashed #bbb;
        border-radius: 6px;
        padding: 0.5rem;
      }
      .auswahl-laedt,
      .formular-knoepfe {
        display: flex;
        align-items: center;
        gap: 0.5rem;
      }
       .plus {
        width: 100%;
      }
      @media (max-width: 599.98px) {
        .semester-liste {
          flex-direction: column;
          align-items: stretch;
          overflow-x: visible;
        }
        .semester-card {
          flex: 1 1 auto;
        }
      }
    `,
  ],
})

export class PlanComponent implements OnInit {
  private readonly planService = inject(PlanService);
  private readonly moduleService = inject(ModuleService);
  private readonly resultService = inject(ResultService);
  private readonly dialog = inject(MatDialog);
  private readonly breakpointObserver = inject(BreakpointObserver);

  // --- Zustand der Seite (Grundgerüst aus #42) ---
  protected readonly plan = signal<PlanResponse | null>(null);
  protected readonly laedt = signal(true);
  protected readonly fehler = signal('');
  /** Meldung nach einer abgelehnten Aktion (z. B. 409 „schon im Plan“). */
  protected readonly aktionsFehler = signal('');
  /** true, solange eine Aktion läuft. */
  protected readonly beschaeftigt = signal(false);
  /** Unter 600 px stehen die Spalten untereinander; dort ist nur das Dropdown aktiv. */
  protected readonly istMobil = toSignal(
    this.breakpointObserver.observe(APP_BREAKPOINTS.mobile).pipe(map((state) => state.matches)),
    { initialValue: false },
  );
  protected readonly dragDeaktiviert = computed(() => this.beschaeftigt() || this.istMobil());
  /** Name der Zielspalte, über der die gezogene Modulkarte gerade schwebt. */
  protected readonly zielSpalte = signal<string | null>(null);
  /** Aktuell gezogener Eintrag inkl. Quellsemester, oder null außerhalb eines Drags. */
  protected readonly gezogen = signal<{ eintrag: PlanEntryDto; quellSemester: string } | null>(null);
  /** Codes aller Module mit Status BESTANDEN. */
  protected readonly bestanden = signal<ReadonlySet<string>>(new Set());
  /** Alle Leistungen nach Modulcode; Grundlage für „Leistung eintragen“ bzw. „bearbeiten“. */
  protected readonly leistungen = signal<ReadonlyMap<string, ResultResponse>>(new Map());
  /** Turnus pro Modulcode aus dem ganzen Katalog. */
  protected readonly turnusVon = signal<ReadonlyMap<string, Turnus>>(new Map());

  // --- Formular „Modul hinzufügen“ (immer nur in einer Spalte offen) ---
  protected readonly offeneSpalte = signal<string | null>(null);
  protected readonly auswahlLaedt = signal(false);
  protected readonly auswahlModule = signal<ModuleDto[]>([]);
  protected readonly gewaehltesModul = signal<string | null>(null);
  protected readonly modulDetail = signal<ModuleDetailDto | null>(null);
  protected readonly offerCode = signal<string | null>(null);
  protected readonly courseCode = signal('');
  protected readonly courseTitle = signal('');
  /** Bereits geladene Modulauswahl je Turnus, damit nicht jede Spalte neu lädt. */
  private readonly auswahlCache = new Map<SemesterArt, ModuleDto[]>();

  protected readonly planLeer = computed(() => (this.plan()?.semesters.length ?? 0) === 0);

  /** Alle Spalten vom Startsemester bis zum letzten geplanten plus ein leeres. */
  readonly spalten = computed<SemesterSpalte[]>(() => {
    const plan = this.plan();
    if (!plan) {
      return [];
    }
    const nachSemester = new Map(plan.semesters.map((s) => [s.semester, s]));
    return semesterSpalten(plan.startSemester, [...nachSemester.keys()]).map((semester) => {
      const daten = nachSemester.get(semester);
      return {
        semester,
        art: parseSemester(semester).art,
        lp: daten?.lp ?? 0,
        sws: daten?.sws ?? 0,
        lpLimitExceeded: daten?.lpLimitExceeded ?? false,
        entries: daten?.entries ?? [],
      };
    });
  });

  readonly spaltenNamen = computed(() => this.spalten().map((s) => s.semester));

  /** Codes aller Module, die schon im Plan stehen. */
  protected readonly geplanteCodes = computed(
    () => new Set(this.spalten().flatMap((s) => s.entries.map((e) => e.moduleCode))),
  );

  /** Modulauswahl ohne bestandene Module. Schon geplante bleiben sichtbar, aber gesperrt. */
  readonly auswahlOhneBestandene = computed(() =>
    this.auswahlModule().filter((m) => !this.bestanden().has(m.code)),
  );

  /** Bei B63/B64: Modul mit Auswahl, aber ohne Angebotsliste, nur freie Veranstaltung. */
  protected readonly freieVeranstaltung = computed(() => {
    const d = this.modulDetail();
    return !!d && d.hasChoice && (d.offers?.length ?? 0) === 0;
  });

  ngOnInit(): void {
    this.laden();
  }

  /** Lädt Plan, Leistungen und Katalog. Nur ein Fehler beim Plan blockiert die Seite. */
  private laden(): void {
    forkJoin({
      plan: this.planService.getPlan(),
      results: this.resultService.getResults().pipe(catchError(() => of([]))),
      katalog: this.moduleService.getModules().pipe(catchError(() => of([]))),
    }).subscribe({
      next: ({ plan, results, katalog }) => {
        this.plan.set(plan);
        this.bestanden.set(
          new Set(results.filter((r) => r.status === 'BESTANDEN').map((r) => r.moduleCode)),
        );
        this.leistungen.set(new Map(results.map((r) => [r.moduleCode, r])));
        this.turnusVon.set(new Map(katalog.map((m) => [m.code, m.term])));
        this.laedt.set(false);
      },
      error: (fehler) => {
        this.laedt.set(false);
        this.fehler.set(fehlermeldung(fehler, 'Der Studienplan konnte nicht geladen werden.'));
      },
    });
  }

  // --- Hinzufügen ---

  formularOeffnen(spalte: SemesterSpalte): void {
    this.formularZuruecksetzen();
    this.offeneSpalte.set(spalte.semester);
    this.aktionsFehler.set('');

    const cache = this.auswahlCache.get(spalte.art);
    if (cache) {
      this.auswahlModule.set(cache);
      return;
    }
    this.auswahlLaedt.set(true);
    // Turnus, nicht Fachsemester: ?term=WS liefert WS- und BEIDE-Module.
    this.moduleService.getModules({ term: spalte.art }).subscribe({
      next: (module) => {
        this.auswahlCache.set(spalte.art, module);
        // Nur die Spalte bedienen, die noch offen ist. Eine späte WS-Antwort
        // darf den Spinner einer inzwischen geöffneten SS-Spalte nicht beenden.
        if (this.offenFuer(spalte.art)) {
          this.auswahlModule.set(module);
          this.auswahlLaedt.set(false);
        }
      },
      error: (fehler) => {
        if (this.offenFuer(spalte.art)) {
          this.aktionsFehler.set(fehlermeldung(fehler, 'Die Module konnten nicht geladen werden.'));
          this.auswahlLaedt.set(false);
        }
      },
    });
  }

  /** true, wenn das Formular gerade in einer Spalte dieser Semesterart offen ist. */
  private offenFuer(art: SemesterArt): boolean {
    const offen = this.offeneSpalte();
    return !!offen && parseSemester(offen).art === art;
  }

  formularSchliessen(): void {
    this.formularZuruecksetzen();
  }

 feature/US-60-plan-kapazitaetspruefung
    .page-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 1.5rem;
    }

    h1 {
      margin: 0;
    }

    .gesamt-lp {
      margin: 0.25rem 0 0;
      color: #555;
    }

    .ladezustand,
    .leerer-plan,
    .fehlerkasten {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 0.75rem;
      min-height: 120px;
    }

    .fehlerkasten {
      color: var(--mat-sys-error);
      background: color-mix(in srgb, var(--mat-sys-error) 8%, white);
      border: 1px solid var(--mat-sys-error);
      border-radius: 8px;
      padding: 1rem;
    }

    .leerer-plan {
      flex-direction: column;
      color: #666;
    }

    .semester-liste {
      display: grid;
      gap: 1rem;
    }

    .semester-card {
      border: 1px solid #ddd;
      border-radius: 10px;
      background: white;
      padding: 1rem;
    }

    .semester-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 1rem;
    }

    .semester-header h2 {
      margin: 0;
    }

    .summen {
      display: flex;
      gap: 0.75rem;
    }

    .summe {
      border-radius: 999px;
      background: #f1f5eb;
      padding: 0.4rem 0.75rem;

  modulGewaehlt(code: string | null): void {
    this.gewaehltesModul.set(code);
    this.modulDetail.set(null);
    this.offerCode.set(null);
    this.courseCode.set('');
    this.courseTitle.set('');
    if (!code) {
      return;
    }
    // Angebote stehen nur in der Detailansicht (offers aus US-34).
    this.moduleService.getModule(code).subscribe({
      next: (detail) => {
        if (this.gewaehltesModul() === code) {
          this.modulDetail.set(detail);
        }
      },
      // Ohne Details kann trotzdem ohne Angebot eingeplant werden.
      error: () => undefined,
    });
  }

 feature/US-60-plan-kapazitaetspruefung
    .warnung {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      margin-top: 0.75rem;
      border: 1px solid var(--status-warnung);
      border-radius: 8px;
      background: #fff7ed;
      color: #8a3d00;
      padding: 0.75rem;
    }

    .eintraege {
      margin: 0;
      padding: 0.75rem 0 0;
      list-style: none;
    }

    .eintraege li {
      display: flex;
      justify-content: space-between;
      gap: 1rem;
      border-top: 1px solid #eee;
      padding: 0.75rem 0;
    }

    .eintraege li div {
      display: flex;
      gap: 0.75rem;
    }

    .eintrag-lp {
      white-space: nowrap;
      color: #555;
    }

    @media (max-width: 600px) {
      .semester-header,
      .eintraege li {
        align-items: flex-start;
        flex-direction: column;
      }
    }
  `]
})
export class PlanComponent implements OnInit {
  private readonly planService = inject(PlanService);

  protected readonly plan = signal<PlanResponse | null>(null);
  protected readonly laedt = signal(true);
  protected readonly fehler = signal('');

  ngOnInit(): void {
    this.planService.getPlan().subscribe({
      next: (plan) => {
        this.plan.set(plan);
        this.laedt.set(false);
      },
      error: (fehler: HttpErrorResponse) => {
        this.laedt.set(false);
        this.fehler.set(this.fehlertextErmitteln(
          fehler,
          'Der Studienplan konnte nicht geladen werden.',
        ));
      },
    });
  }

  private fehlertextErmitteln(fehler: HttpErrorResponse, fallback: string): string {
    const body = fehler.error as ApiFehler | null;
    if (fehler.status === 0) {
      return 'Der Server ist gerade nicht erreichbar. Bitte später erneut versuchen.';
    }
    if (body?.message) {
      return body.message;
    }
    return fallback;

  einplanen(): void {
    const semester = this.offeneSpalte();
    const moduleCode = this.gewaehltesModul();
    if (!semester || !moduleCode) {
      return;
    }
    const request: PlanEntryRequest = {
      moduleCode,
      semester,
      offerCode: this.offerCode(),
      courseCode: this.courseCode(),
      courseTitle: this.courseTitle(),
    };
    this.aktionAusfuehren(this.planService.addEntry(request), () => this.formularZuruecksetzen());
  }
  // --- Leistung eintragen und bearbeiten (US-57) ---

  /**
   * Öffnet den Leistungsdialog für das Modul, mit der bestehenden Leistung, falls vorhanden.
   * Nach Speichern oder Löschen lädt die Seite Plan und Leistungen neu, damit Verstöße
   * und die bestanden-Markierung sofort stimmen.
   */
  leistungDialogOeffnen(eintrag: PlanEntryDto): void {
    const daten: ResultDialogData = {
      moduleCode: eintrag.moduleCode,
      bestehend: this.leistungen().get(eintrag.moduleCode) ?? null,
    };
    this.dialog
      .open<ResultDialogComponent, ResultDialogData, ResultDialogErgebnis>(ResultDialogComponent, {
        data: daten,
        width: '480px',
        maxWidth: '95vw',
      })
      .afterClosed()
      .subscribe((ergebnis) => {
        if (ergebnis) {
          this.laden();
        }
      });
  }
  // --- Verschieben und Entfernen ---

  /** true, wenn das Modul im Zielsemester angeboten wird (unbekannter Turnus = überall erlaubt). */
  private passtInSemester(moduleCode: string, semester: string): boolean {
    return passtZumTurnus(this.turnusVon().get(moduleCode) ?? 'BEIDE', semester);
  }

  /** Lässt beim Drag-and-drop nur Spalten mit passendem Turnus zu (unbekannter Turnus = überall erlaubt). */
  readonly kannAblegen = (drag: CdkDrag<PlanEntryDto>, drop: CdkDropList<string>): boolean => {
    const eintrag = drag.data;
    const zielSemester = drop.data;
    if (!eintrag || !zielSemester) {
      return false;
    }
    if (drag.dropContainer && drag.dropContainer === drop) {
      return true;
    }
    return this.passtInSemester(eintrag.moduleCode, zielSemester);
  };

  abgelegt(event: CdkDragDrop<string, string, PlanEntryDto>): void {
    this.dragBeendet();
    if (event.previousContainer === event.container) {
      return;
    }
    const zielSemester = event.container.data;
    const eintrag = event.item.data;
    if (!eintrag || !zielSemester || event.previousContainer.data === zielSemester) {
      return;
    }
    this.verschieben(eintrag, zielSemester);
  }

  protected dragGestartet(eintrag: PlanEntryDto, quellSemester: string): void {
    this.gezogen.set({ eintrag, quellSemester });
  }

  protected dragBeendet(): void {
    this.gezogen.set(null);
    this.zielSpalte.set(null);
  }

  /** true, wenn das aktuell gezogene Modul in dieser Spalte wegen falschem Turnus nicht erlaubt ist. */
  protected spalteGesperrt(spalte: SemesterSpalte): boolean {
    const aktiv = this.gezogen();
    if (!aktiv || aktiv.quellSemester === spalte.semester) {
      return false;
    }
    return !this.passtInSemester(aktiv.eintrag.moduleCode, spalte.semester);
  }

  protected spalteBetreten(event: CdkDragEnter<string, unknown>): void {
    if (event.container !== event.item.dropContainer) {
      this.zielSpalte.set(event.container.data);
    } else {
      this.zielSpalte.set(null);
    }
  }

  protected spalteVerlassen(event: CdkDragExit<string, unknown>): void {
    if (this.zielSpalte() === event.container.data) {
      this.zielSpalte.set(null);
    }
  }

  verschieben(eintrag: PlanEntryDto, zielSemester: string): void {
    // Gleicher Body wie POST; Angebot und Veranstaltung bleiben erhalten.
    this.aktionAusfuehren(
      this.planService.updateEntry(eintrag.id, {
        moduleCode: eintrag.moduleCode,
        semester: zielSemester,
        offerCode: eintrag.offerCode,
        courseCode: eintrag.courseCode,
        courseTitle: eintrag.courseTitle,
      }),
    );
  }

  entfernen(eintrag: PlanEntryDto): void {
    this.aktionAusfuehren(this.planService.deleteEntry(eintrag.id));
  }

  /**
   * Führt eine Änderung aus und lädt danach immer GET /api/plan neu.
   * Lehnt das Backend ab, bleibt der Plan unverändert und die Meldung erscheint.
   */
  private aktionAusfuehren(aktion: Observable<unknown>, beiErfolg?: () => void): void {
    this.beschaeftigt.set(true);
    this.aktionsFehler.set('');
    aktion.pipe(switchMap(() => this.planService.getPlan())).subscribe({
      next: (plan) => {
        this.plan.set(plan);
        beiErfolg?.();
        this.beschaeftigt.set(false);
      },
      error: (fehler) => {
        this.aktionsFehler.set(fehlermeldung(fehler));
        this.beschaeftigt.set(false);
      },
    });
  }

  private formularZuruecksetzen(): void {
    this.offeneSpalte.set(null);
    this.auswahlModule.set([]);
    this.auswahlLaedt.set(false);
    this.gewaehltesModul.set(null);
    this.modulDetail.set(null);
    this.offerCode.set(null);
    this.courseCode.set('');
    this.courseTitle.set('');
  }
}
