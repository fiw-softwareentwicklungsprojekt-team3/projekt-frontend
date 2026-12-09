import { Component, OnDestroy, OnInit, computed, inject, output, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatExpansionModule } from '@angular/material/expansion';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { Subscription } from 'rxjs';
import { fehlermeldung } from '../../core/http/fehlermeldung';
import {
  OpenModuleDto,
  ProgressResponse,
  ProgressService,
} from '../../core/services/progress.service';
import { MODULE_OHNE_NOTE, noteText } from './result-regeln';

/** Modulcode der Bachelorarbeit. */
export const BACHELORARBEIT_CODE = 'B66';

/**
 * LP-Grenzen der Bachelorarbeit (B66): regulär ab 151 LP (StuPO § 12), ab 141 LP nur mit
 * Zulassung durch den Prüfungsausschuss (min_lp 151 − toleranz_lp 10, RStPO § 25 Abs. 1).
 */
export const BACHELORARBEIT_MIN_LP = 141;
export const BACHELORARBEIT_REGULAER_LP = 151;

/** Offene Pflichtmodule eines empfohlenen Fachsemesters. */
export interface SemesterGruppe {
  semester: number;
  module: OpenModuleDto[];
  /** Anzahl der gesperrten Module in diesem Semester. */
  gesperrt: number;
}

/**
 * Stand der Bachelorarbeit in der Kennzahl. Ist sie noch nicht möglich, gibt es keine Kennzahl;
 * das zeigen die Striche am LP-Balken.
 */
export type BachelorarbeitStufe = 'BESTANDEN' | 'REGULAER' | 'MIT_ZULASSUNG';

/** Ein Strich am LP-Balken. */
export interface LpGrenze {
  lp: number;
  /** Position auf dem Balken in Prozent. */
  prozent: number;
}

/**
 * Fortschritts-Übersicht oben auf „Meine Leistungen“ (US-59), Daten aus GET /api/progress (US-58).
 * Zeigt LP mit Fortschrittsbalken (Striche an den Grenzen der Bachelorarbeit), Notenschnitt,
 * den Stand der Bachelorarbeit und die offenen Pflichtmodule ohne Leistung nach empfohlenem
 * Semester (aufklappbar). Gesperrte Module sind rot und nennen den Grund. Freie Module haben
 * einen Knopf „Eintragen“; die Seite öffnet dann den Dialog.
 * Die Seite ruft {@link laden} nach jedem Speichern oder Löschen einer Leistung erneut auf.
 */
@Component({
  selector: 'app-progress-summary',
  standalone: true,
  imports: [
    MatButtonModule,
    MatExpansionModule,
    MatIconModule,
    MatProgressBarModule,
    MatProgressSpinnerModule,
  ],
  template: `
    <section class="fortschritt" aria-label="Mein Fortschritt">
      @if (laedt()) {
        <div class="ladezustand" role="status">
          <mat-spinner diameter="36" />
          <span>Fortschritt wird geladen</span>
        </div>
      } @else if (fehler()) {
        <div class="fehlerkasten" role="alert">
          <mat-icon>error_outline</mat-icon>
          <span>{{ fehler() }}</span>
        </div>
      } @else if (fortschritt(); as f) {
        <div class="kennzahlen">
          <div class="kennzahl lp">
            <span class="label">Leistungspunkte</span>
            <span class="wert">{{ lpText(f) }}</span>
            <div class="balken">
              <mat-progress-bar
                mode="determinate"
                [value]="f.progressPercent"
                aria-label="Fortschritt in Leistungspunkten"
              />
              @for (g of grenzen(); track g.lp; let erste = $first) {
                <span
                  class="grenze"
                  [class.grenze--erreicht]="f.earnedLp >= g.lp"
                  [style.left.%]="g.prozent"
                  aria-hidden="true"
                ></span>
                <span
                  class="grenze-zahl"
                  [class.grenze-zahl--links]="erste"
                  [style.left.%]="g.prozent"
                  aria-hidden="true"
                  >{{ g.lp }}</span
                >
              }
            </div>
            <span class="legende">
              Bachelorarbeit: ab {{ minLp }} LP mit Zulassung, ab {{ regulaerLp }} LP regulär
            </span>
          </div>

          <div class="kennzahl noten">
            <span class="label">Notendurchschnitt</span>
            <div class="noten-paar">
              <div class="note-block alle">
                <span class="wert note" [class.note--zahl]="f.averageGrade !== null">
                  {{ f.averageGrade === null ? 'noch keine Note' : noteText(f.averageGrade) }}
                </span>
                <span class="note-art">Alle Module</span>
              </div>
              <div class="note-block abschluss">
                @if (f.finalGrade !== null) {
                  <span class="wert note note--zahl">{{ noteText(f.finalGrade) }}</span>
                  <span class="note-art">Gesamtnote</span>
                  <span class="note-hinweis">mit Bachelorarbeit und Kolloquium</span>
                } @else {
                  <span class="wert note" [class.note--zahl]="f.finalGradeAverage !== null">
                    {{
                      f.finalGradeAverage === null
                        ? 'noch keine Note'
                        : abgeschnitten(f.finalGradeAverage)
                    }}
                  </span>
                  <span class="note-art">Für die Abschlussnote</span>
                  <span class="note-hinweis"
                    >ohne 1. Semester, vor Bachelorarbeit und Kolloquium</span
                  >
                }
              </div>
            </div>
          </div>

          @if (bachelorarbeit(); as stufe) {
            <div class="kennzahl">
              <span class="label">Bachelorarbeit</span>
              <span class="wert bachelorarbeit" [class]="'bachelorarbeit--' + stufe">
                {{ bachelorarbeitText[stufe] }}
              </span>
            </div>
          }
        </div>

        <h2>Offene Pflichtmodule</h2>
        @if (gruppen().length === 0) {
          <p class="alles-bestanden">
            {{
              anzahlEingetragen() > 0
                ? 'Keine offenen Pflichtmodule mehr, die übrigen sind eingetragen.'
                : 'Alle Pflichtmodule sind bestanden.'
            }}
          </p>
        } @else {
          <mat-accordion multi class="semester-liste">
            @for (g of gruppen(); track g.semester; let erste = $first) {
              <mat-expansion-panel [expanded]="erste" class="semester">
                <mat-expansion-panel-header>
                  <mat-panel-title>{{ g.semester }}. Semester</mat-panel-title>
                  <mat-panel-description class="anzahlen">
                    <span class="badge badge--offen">{{ g.module.length }} offen</span>
                    @if (g.gesperrt > 0) {
                      <span class="badge badge--gesperrt">
                        <mat-icon aria-hidden="true">lock</mat-icon>{{ g.gesperrt }} gesperrt
                      </span>
                    }
                  </mat-panel-description>
                </mat-expansion-panel-header>
                <ul class="module">
                  @for (m of g.module; track m.moduleCode) {
                    <li class="modul" [class.modul--gesperrt]="m.locked">
                      <div class="kopf">
                        <span class="titel">
                          @if (m.locked) {
                            <mat-icon class="schloss" aria-hidden="true">lock</mat-icon>
                          }
                          <strong>{{ m.moduleCode }}</strong> {{ m.moduleName }}
                        </span>
                        <span class="lp">{{ m.lp }} LP</span>
                        <!-- Fester Platz für den Knopf, damit die LP auch ohne Knopf bündig stehen. -->
                        <span class="knopf-platz">
                          @if (kannEintragen(m)) {
                            <button
                              mat-button
                              type="button"
                              class="modul-eintragen"
                              [attr.aria-label]="'Eintragen: ' + m.moduleCode"
                              (click)="modulEintragen.emit(m)"
                            >
                              Eintragen
                            </button>
                          }
                        </span>
                      </div>
                      @if (m.locked) {
                        <div class="gruende">
                          <span class="cdk-visually-hidden">Gesperrt: </span>
                          @for (grund of gruende(m); track grund) {
                            <div class="grund">{{ grund }}</div>
                          }
                        </div>
                      }
                    </li>
                  }
                </ul>
              </mat-expansion-panel>
            }
          </mat-accordion>
        }
      }
    </section>
  `,
  styles: [
    `
      .fortschritt {
        margin-bottom: 2rem;
      }

      /* Gleiche Größe wie „Eingetragene Leistungen“ auf der Seite. */
      h2 {
        margin: 1.5rem 0 0.75rem;
      }

      .semester-liste {
        display: block;
      }

      /* Anzahlen im Kopf eines Semesters: als Badges rechts neben dem Pfeil. */
      .anzahlen {
        flex-wrap: wrap;
        justify-content: flex-end;
        gap: 0.5rem;
        margin-right: 0.5rem;
      }

      .badge {
        display: inline-flex;
        align-items: center;
        gap: 0.25rem;
        font-size: 0.875rem;
        font-weight: 500;
        line-height: 1.25rem;
        padding: 0.125rem 0.625rem;
        border-radius: 999px;
        white-space: nowrap;
      }

      .badge mat-icon {
        font-size: 1rem;
        width: 1rem;
        height: 1rem;
      }

      .badge--offen {
        color: var(--status-offen);
        background: color-mix(in srgb, var(--status-offen) 12%, transparent);
      }

      .badge--gesperrt {
        color: var(--status-gesperrt);
        background: color-mix(in srgb, var(--status-gesperrt) 12%, transparent);
      }

      .ladezustand,
      .fehlerkasten {
        display: flex;
        align-items: center;
        gap: 0.75rem;
        padding: 1rem;
        border-radius: 8px;
      }

      .fehlerkasten {
        color: var(--mat-sys-error);
        border: 1px solid var(--mat-sys-error);
      }

      .kennzahlen {
        display: flex;
        flex-wrap: wrap;
        gap: 1rem;
      }

      .kennzahl {
        flex: 1 1 10rem;
        display: flex;
        flex-direction: column;
        gap: 0.25rem;
        border: 1px solid var(--htw-grey, #afafaf);
        border-radius: 8px;
        padding: 0.75rem 1rem;
      }

      .kennzahl.lp {
        flex: 2 1 18rem;
      }

      .label {
        font-size: 0.875rem;
        color: var(--status-offen);
      }

      .wert {
        font-size: 1.125rem;
        font-weight: 500;
      }

      /* Die Note füllt die Höhe der Kennzahl und steht groß in der Mitte. */
      .note {
        flex: 1;
        display: flex;
        align-items: center;
      }

      .note--zahl {
        font-size: 2.5rem;
        line-height: 1;
      }

      .kennzahl.noten {
        flex: 1.5 1 16rem;
      }

      /* Zwei gleich große Schnitte nebeneinander: alle Module und für die Abschlussnote (StuPO § 15). */
      .noten-paar {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 1rem;
        margin-top: 0.25rem;
      }

      /* Beide Spalten gleich aufgebaut: Zahl (feste Höhe), Bezeichnung, optionaler Hinweis. */
      .note-block {
        display: flex;
        flex-direction: column;
        gap: 0.125rem;
      }

      .note-block .note {
        flex: none;
        min-height: 2.5rem;
        align-items: flex-end;
      }

      .note-art {
        font-size: 0.875rem;
        font-weight: 500;
      }

      .note-hinweis {
        font-size: 0.75rem;
        color: var(--status-offen);
      }

      .bachelorarbeit--BESTANDEN,
      .bachelorarbeit--REGULAER {
        color: var(--status-bestanden);
      }

      .bachelorarbeit--MIT_ZULASSUNG {
        color: var(--status-warnung);
      }

      .balken {
        position: relative;
        margin: 0.5rem 0 1.25rem;
      }

      .grenze {
        position: absolute;
        top: -4px;
        width: 2px;
        height: 12px;
        background: var(--status-offen);
        transform: translateX(-1px);
      }

      .grenze--erreicht {
        background: var(--status-bestanden);
      }

      .grenze-zahl {
        position: absolute;
        top: 10px;
        font-size: 0.75rem;
        color: var(--status-offen);
        padding-left: 3px;
      }

      /* Die Zahl am ersten Strich steht links davon, damit sich 141 und 151 nicht überlappen. */
      .grenze-zahl--links {
        transform: translateX(-100%);
        padding-left: 0;
        padding-right: 3px;
      }

      .legende {
        font-size: 0.75rem;
        color: var(--status-offen);
      }

      .module {
        list-style: none;
        margin: 0;
        padding: 0;
        display: grid;
        gap: 0.5rem;
      }

      .modul {
        border: 1px solid var(--htw-grey, #afafaf);
        border-radius: 8px;
        padding: 0.25rem 0.25rem 0.5rem 0.75rem;
      }

      .modul--gesperrt {
        border-color: var(--status-gesperrt);
        border-left-width: 4px;
      }

      .kopf {
        display: flex;
        align-items: center;
        gap: 0.5rem;
        overflow-wrap: anywhere;
      }

      .titel {
        flex: 1;
      }

      .schloss {
        color: var(--status-gesperrt);
        font-size: 1.125rem;
        width: 1.125rem;
        height: 1.125rem;
        vertical-align: text-bottom;
        margin-right: 0.25rem;
      }

      .lp {
        white-space: nowrap;
      }

      .knopf-platz {
        display: flex;
        justify-content: flex-end;
        min-width: 7.5rem;
        min-height: 40px;
      }

      .gruende {
        color: var(--status-gesperrt);
        font-size: 0.875rem;
      }
    `,
  ],
})
export class ProgressSummaryComponent implements OnInit, OnDestroy {
  /** Knopf an einem offenen Modul; die Seite öffnet den Dialog. */
  readonly modulEintragen = output<OpenModuleDto>();

  readonly noteText = noteText;
  readonly minLp = BACHELORARBEIT_MIN_LP;
  readonly regulaerLp = BACHELORARBEIT_REGULAER_LP;
  readonly bachelorarbeitText: Record<BachelorarbeitStufe, string> = {
    BESTANDEN: 'Bestanden',
    REGULAER: 'Möglich',
    MIT_ZULASSUNG: 'Nur mit Zulassung durch den Prüfungsausschuss möglich',
  };

  private readonly progressService = inject(ProgressService);
  private anfrage?: Subscription;

  readonly fortschritt = signal<ProgressResponse | null>(null);
  readonly laedt = signal(true);
  readonly fehler = signal('');

  /**
   * Offene Pflichtmodule ohne Leistung. Belegte und nicht bestandene sind schon eingetragen und
   * stehen unten in der Leistungsliste; das Backend zählt sie zu openModules, weil sie noch nicht
   * bestanden sind.
   */
  readonly offeneModule = computed(() =>
    (this.fortschritt()?.openModules ?? []).filter((m) => m.resultStatus === null),
  );

  /** Anzahl der eingetragenen, aber nicht bestandenen Pflichtmodule (für den Hinweis). */
  readonly anzahlEingetragen = computed(
    () => (this.fortschritt()?.openModules ?? []).length - this.offeneModule().length,
  );

  /** Offene Module ohne Leistung nach empfohlenem Fachsemester gruppiert, aufsteigend. */
  readonly gruppen = computed<SemesterGruppe[]>(() => {
    const gruppen = new Map<number, OpenModuleDto[]>();
    for (const m of this.offeneModule()) {
      gruppen.set(m.recommendedSemester, [...(gruppen.get(m.recommendedSemester) ?? []), m]);
    }
    return [...gruppen.entries()]
      .sort(([a], [b]) => a - b)
      .map(([semester, module]) => ({
        semester,
        module,
        gesperrt: module.filter((m) => m.locked).length,
      }));
  });

  /**
   * Stand der Bachelorarbeit für die Kennzahl, oder null, wenn sie noch nicht möglich ist.
   * B66 ist Pflichtmodul: Fehlt es in openModules, ist es bestanden. Das prüft das Backend bei
   * den beiden Flags nicht, deshalb kommt es zuerst. Höchstens eins der Flags ist true.
   */
  readonly bachelorarbeit = computed<BachelorarbeitStufe | null>(() => {
    const f = this.fortschritt();
    if (!f) {
      return null;
    }
    if (!f.openModules.some((m) => m.moduleCode === BACHELORARBEIT_CODE)) {
      return 'BESTANDEN';
    }
    if (f.bachelorThesisEligible) {
      return 'REGULAER';
    }
    if (f.bachelorThesisNeedsApproval) {
      return 'MIT_ZULASSUNG';
    }
    return null;
  });

  /** Striche am LP-Balken für die Grenzen der Bachelorarbeit. */
  readonly grenzen = computed<LpGrenze[]>(() => {
    const gesamt = this.fortschritt()?.totalLp || 180;
    return [BACHELORARBEIT_MIN_LP, BACHELORARBEIT_REGULAER_LP].map((lp) => ({
      lp,
      prozent: (lp / gesamt) * 100,
    }));
  });

  ngOnInit(): void {
    this.laden();
  }

  ngOnDestroy(): void {
    this.anfrage?.unsubscribe();
  }

  /**
   * Lädt den Fortschritt (neu). Beim Neuladen bleibt die alte Anzeige stehen, bis die Antwort
   * da ist, damit die Seite nicht flackert. Eine noch laufende ältere Anfrage wird verworfen.
   */
  laden(): void {
    this.anfrage?.unsubscribe();
    if (this.fortschritt() === null) {
      this.laedt.set(true);
    }
    this.anfrage = this.progressService.getProgress().subscribe({
      next: (f) => {
        this.fortschritt.set(f);
        this.fehler.set('');
        this.laedt.set(false);
      },
      error: (fehler) => {
        this.laedt.set(false);
        this.fehler.set(fehlermeldung(fehler, 'Der Fortschritt konnte nicht geladen werden.'));
      },
    });
  }

  /** Freie offene Module bekommen „Eintragen“; gesperrte und unbenotete (z. B. B43) keinen Knopf. */
  kannEintragen(modul: OpenModuleDto): boolean {
    return !modul.locked && !MODULE_OHNE_NOTE.includes(modul.moduleCode);
  }

  /**
   * Sperrgründe eines Moduls als Text. Normalerweise die Gründe aus dem Backend. Bei der
   * Bachelorarbeit (B66) wären das ein langer LP-Satz und eine Zeile je fehlendem Modul aus
   * Semester 1–3, deshalb gibt es dort höchstens zwei kurze Zeilen.
   */
  gruende(modul: OpenModuleDto): string[] {
    if (modul.moduleCode !== BACHELORARBEIT_CODE) {
      return modul.lockReasons;
    }
    const lp = this.fortschritt()?.earnedLp ?? 0;
    const zuWenigLp = lp < BACHELORARBEIT_MIN_LP;
    const zeilen: string[] = [];
    if (zuWenigLp) {
      zeilen.push(
        `Zu wenig LP: ${lp} von ${BACHELORARBEIT_MIN_LP} (regulär ${BACHELORARBEIT_REGULAER_LP})`,
      );
    }
    // Das Backend liefert unter 141 LP genau einen LP-Grund, alle anderen sind fehlende Module.
    const fehlendeModule = modul.lockReasons.length - (zuWenigLp ? 1 : 0);
    if (fehlendeModule > 0) {
      zeilen.push(
        fehlendeModule === 1
          ? 'Noch 1 Pflichtmodul aus Semester 1–3 offen'
          : `Noch ${fehlendeModule} Pflichtmodule aus Semester 1–3 offen`,
      );
    }
    return zeilen;
  }

  /**
   * Note mit einer Nachkommastelle, abgeschnitten statt gerundet, z. B. 2,02 → 2,0 und
   * 2,87 → 2,8. Für den Modulschnitt X1, damit beide Schnitte im gleichen Format stehen;
   * gerechnet wird im Backend weiter mit zwei Stellen (StuPO § 15).
   */
  abgeschnitten(note: number): string {
    // Über den Text abschneiden, nicht über Math.floor: 2.3 * 10 ergibt 22.999… und würde 2,2.
    return note.toFixed(2).slice(0, -1).replace('.', ',');
  }

  /** LP-Zeile, z. B. „95 von 180 LP (52,8 %)“. */
  lpText(f: ProgressResponse): string {
    const prozent = f.progressPercent.toLocaleString('de-DE', { maximumFractionDigits: 1 });
    return `${f.earnedLp} von ${f.totalLp} LP (${prozent} %)`;
  }
}
