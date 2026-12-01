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
import { MODULE_OHNE_NOTE, noteText, STATUS_TEXT } from './result-regeln';

/** Offene Pflichtmodule eines Fachsemesters. */
export interface SemesterGruppe {
  semester: number;
  module: OpenModuleDto[];
  gesperrt: number;
}

/**
 * Stufe der Zulassung zur Bachelorarbeit, wie sie in der Kennzahl angezeigt wird.
 * Ist sie noch nicht möglich, gibt es keine Kennzahl; das zeigen die Striche am Balken.
 */
export type BachelorarbeitStufe = 'BESTANDEN' | 'REGULAER' | 'MIT_ZULASSUNG';

/** Ein Strich am LP-Balken. */
export interface LpGrenze {
  lp: number;
  /** Position auf dem Balken in Prozent. */
  prozent: number;
}

/** Eine Zeile unter einem offenen Modul: Sperrgrund (rot) oder Hinweis (orange). */
export interface ModulHinweis {
  text: string;
  art: 'gesperrt' | 'warnung';
}

/** Modulcode der Bachelorarbeit. */
export const BACHELORARBEIT_CODE = 'B66';

/**
 * Untergrenze für die Bachelorarbeit mit Zulassung durch den Prüfungsausschuss
 * (B66: min_lp 151 − toleranz_lp 10, RStPO § 25 Abs. 1).
 */
export const BACHELORARBEIT_MIN_LP = 141;

/** Ab dieser LP-Zahl ist die Bachelorarbeit regulär möglich (B66: min_lp, StuPO § 12). */
export const BACHELORARBEIT_REGULAER_LP = 151;

/**
 * Fortschritts-Übersicht oben auf „Meine Leistungen“ (US-59), Daten aus GET /api/progress.
 * Zeigt LP mit Fortschrittsbalken, Notenschnitt, Stand der Bachelorarbeit und die offenen
 * Pflichtmodule je Fachsemester (aufklappbar). Gesperrte Module sind rot und nennen den Grund.
 * Am LP-Balken markieren Striche die Grenzen der Bachelorarbeit (141 und 151 LP).
 * Jedes offene Modul hat einen Knopf zum Eintragen; die Seite öffnet dann den Dialog.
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
    <section class="fortschritt" aria-labelledby="fortschritt-titel">
      <h2 id="fortschritt-titel">Mein Fortschritt</h2>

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

          <div class="kennzahl">
            <span class="label">Notendurchschnitt</span>
            <span class="wert note" [class.note--zahl]="f.averageGrade !== null">
              {{ f.averageGrade === null ? 'noch keine Note' : noteText(f.averageGrade) }}
            </span>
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

        <h3>Offene Pflichtmodule</h3>
        @if (gruppen().length === 0) {
          <p class="alles-bestanden">Alle Pflichtmodule sind bestanden.</p>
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
                        <span>
                          @if (m.locked) {
                            <mat-icon class="schloss" aria-hidden="true">lock</mat-icon>
                          }
                          <strong>{{ m.moduleCode }}</strong> {{ m.moduleName }}
                        </span>
                        <span class="lp">{{ m.lp }} LP</span>
                        @if (kannEintragen(m)) {
                          <button
                            mat-button
                            type="button"
                            class="modul-eintragen"
                            [attr.aria-label]="
                              (m.resultStatus ? 'Leistung bearbeiten: ' : 'Leistung eintragen: ') +
                              m.moduleCode
                            "
                            (click)="modulEintragen.emit(m)"
                          >
                            {{ m.resultStatus ? 'Bearbeiten' : 'Eintragen' }}
                          </button>
                        }
                      </div>
                      @if (m.resultStatus) {
                        <div class="status" [class]="'status--' + m.resultStatus">
                          {{ statusText[m.resultStatus] }}
                        </div>
                      }
                      @if (hinweise(m); as zeilen) {
                        @if (zeilen.length > 0) {
                          <div class="hinweise">
                            @if (m.locked) {
                              <span class="visually-hidden">Gesperrt: </span>
                            }
                            @for (h of zeilen; track h.text) {
                              <div class="grund" [class]="'grund--' + h.art">{{ h.text }}</div>
                            }
                          </div>
                        }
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

      h2 {
        margin: 0 0 0.75rem;
      }

      h3 {
        margin: 1.25rem 0 0.5rem;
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
      }

      .kennzahl.lp {
        flex: 2 1 18rem;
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

      .kennzahl {
        display: flex;
        flex-direction: column;
        gap: 0.25rem;
        border: 1px solid var(--htw-grey, #afafaf);
        border-radius: 8px;
        padding: 0.75rem 1rem;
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

      .bachelorarbeit--BESTANDEN,
      .bachelorarbeit--REGULAER {
        color: var(--status-bestanden);
      }

      .bachelorarbeit--MIT_ZULASSUNG {
        color: var(--status-warnung);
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

      .kopf > span:first-child {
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

      .status {
        font-size: 0.875rem;
        font-weight: 500;
      }

      .status--BELEGT {
        color: var(--status-belegt);
      }

      .status--NICHT_BESTANDEN {
        color: var(--status-gesperrt);
      }

      .hinweise {
        font-size: 0.875rem;
        margin-top: 0.25rem;
      }

      .grund--gesperrt {
        color: var(--status-gesperrt);
      }

      .grund--warnung {
        color: var(--status-warnung);
      }

      .visually-hidden {
        position: absolute;
        width: 1px;
        height: 1px;
        overflow: hidden;
        clip: rect(0 0 0 0);
      }
    `,
  ],
})
export class ProgressSummaryComponent implements OnInit, OnDestroy {
  /** Knopf „Eintragen“/„Bearbeiten“ an einem offenen Modul; die Seite öffnet den Dialog. */
  readonly modulEintragen = output<OpenModuleDto>();

  readonly minLp = BACHELORARBEIT_MIN_LP;
  readonly regulaerLp = BACHELORARBEIT_REGULAER_LP;

  readonly statusText = STATUS_TEXT;
  readonly noteText = noteText;
  readonly bachelorarbeitText: Record<BachelorarbeitStufe, string> = {
    BESTANDEN: 'Bestanden',
    REGULAER: 'Anmeldung möglich',
    MIT_ZULASSUNG: 'Nur mit Zulassung durch den Prüfungsausschuss möglich',
  };

  private readonly progressService = inject(ProgressService);
  private anfrage?: Subscription;

  readonly fortschritt = signal<ProgressResponse | null>(null);
  readonly laedt = signal(true);
  readonly fehler = signal('');

  /** Offene Module nach empfohlenem Fachsemester gruppiert, in aufsteigender Reihenfolge. */
  readonly gruppen = computed<SemesterGruppe[]>(() => {
    const gruppen = new Map<number, OpenModuleDto[]>();
    for (const m of this.fortschritt()?.openModules ?? []) {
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
   * Stufe der Zulassung zur Bachelorarbeit; höchstens eines der beiden Flags ist true.
   * Sonst ist sie noch nicht möglich (null): Dann gibt es keine Kennzahl, die Striche am
   * Balken und der Eintrag von B66 in den offenen Modulen zeigen, was fehlt.
   * B66 ist ein Pflichtmodul: Fehlt es in den offenen Modulen, ist die Bachelorarbeit bestanden.
   * Das prüft das Backend bei den beiden Flags nicht, deshalb kommt es zuerst.
   */
  readonly bachelorarbeit = computed<BachelorarbeitStufe | null>(() => {
    const f = this.fortschritt();
    if (f && !f.openModules.some((m) => m.moduleCode === BACHELORARBEIT_CODE)) {
      return 'BESTANDEN';
    }
    if (f?.bachelorThesisEligible) {
      return 'REGULAER';
    }
    if (f?.bachelorThesisNeedsApproval) {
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

  /**
   * Zeilen unter einem offenen Modul. Normalerweise die Sperrgründe aus dem Backend.
   * Bei der Bachelorarbeit (B66) wäre das eine lange Liste (LP-Text und jedes fehlende Modul
   * aus Semester 1–3), deshalb gibt es dort höchstens zwei kurze Zeilen:
   * - LP: unter 141 rot (zu wenig), 141–150 orange (nur mit Zulassung), ab 151 keine Zeile
   * - Module: Anzahl der fehlenden Pflichtmodule aus Semester 1–3 (rot)
   */
  hinweise(modul: OpenModuleDto): ModulHinweis[] {
    if (modul.moduleCode !== BACHELORARBEIT_CODE) {
      return modul.locked
        ? modul.lockReasons.map((text) => ({ text, art: 'gesperrt' as const }))
        : [];
    }
    const lp = this.fortschritt()?.earnedLp ?? 0;
    const zeilen: ModulHinweis[] = [];
    const zuWenigLp = lp < BACHELORARBEIT_MIN_LP;
    if (zuWenigLp) {
      zeilen.push({
        text:
          `Zu wenig LP: du hast ${lp} LP. Regulär ab ${BACHELORARBEIT_REGULAER_LP} LP, ` +
          `ab ${BACHELORARBEIT_MIN_LP} LP mit Zulassung durch den Prüfungsausschuss.`,
        art: 'gesperrt',
      });
    } else if (lp < BACHELORARBEIT_REGULAER_LP) {
      zeilen.push({
        text:
          `Du hast ${lp} LP: Anmeldung nur mit Zulassung durch den Prüfungsausschuss ` +
          `(regulär ab ${BACHELORARBEIT_REGULAER_LP} LP).`,
        art: 'warnung',
      });
    }
    // Das Backend liefert bei zu wenig LP genau einen LP-Grund, alle anderen sind fehlende Module.
    const fehlendeModule = modul.lockReasons.length - (zuWenigLp ? 1 : 0);
    if (fehlendeModule > 0) {
      zeilen.push({
        text:
          fehlendeModule === 1
            ? 'Es fehlt noch 1 Pflichtmodul aus Semester 1–3.'
            : `Es fehlen noch ${fehlendeModule} Pflichtmodule aus Semester 1–3.`,
        art: 'gesperrt',
      });
    }
    return zeilen;
  }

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

  /**
   * Ob ein offenes Modul einen Knopf bekommt. Keinen Knopf haben unbenotete Module (z. B. B43)
   * und gesperrte Module ohne Leistung. Hat ein gesperrtes Modul schon eine Leistung (belegt
   * oder nicht bestanden), bleibt „Bearbeiten“, damit man sie korrigieren oder löschen kann.
   */
  kannEintragen(modul: OpenModuleDto): boolean {
    if (MODULE_OHNE_NOTE.includes(modul.moduleCode)) {
      return false;
    }
    return !modul.locked || modul.resultStatus !== null;
  }

  /** LP-Zeile, z. B. „95 von 180 LP (52,8 %)“. */
  lpText(f: ProgressResponse): string {
    const prozent = f.progressPercent.toLocaleString('de-DE', { maximumFractionDigits: 1 });
    return `${f.earnedLp} von ${f.totalLp} LP (${prozent} %)`;
  }
}
