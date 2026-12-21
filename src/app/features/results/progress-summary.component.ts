import { Component, OnDestroy, OnInit, computed, inject, input, signal } from '@angular/core';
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
import { noteText } from './result-regeln';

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
 * Fortschritts-Übersicht oben auf „Meine Leistungen“ (US-59), Daten aus GET /api/progress (US-58).
 * Zeigt LP mit Fortschrittsbalken, Notenschnitt, ob die Bachelorarbeit möglich ist, und die
 * offenen Pflichtmodule nach empfohlenem Semester (aufklappbar, das erste Semester ist offen). Gesperrte Module sind rot und nennen den Grund.
 * Die Seite ruft {@link laden} nach jedem Speichern oder Löschen einer Leistung erneut auf.
 */
@Component({
  selector: 'app-progress-summary',
  standalone: true,
  imports: [MatExpansionModule, MatIconModule, MatProgressBarModule, MatProgressSpinnerModule],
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
        @if (ohneLeistungen()) {
          <p class="leer">
            Du hast noch keine Leistungen eingetragen. Trag deine erste Leistung ein, um deinen
            Fortschritt zu sehen.
          </p>
        }

        <div class="kennzahlen">
          <div class="kennzahl lp">
            <span class="label">Leistungspunkte</span>
            <span class="wert">{{ lpText(f) }}</span>
            <mat-progress-bar
              mode="determinate"
              [value]="f.progressPercent"
              aria-label="Fortschritt in Leistungspunkten"
            />
          </div>

          <div class="kennzahl">
            <span class="label">Notendurchschnitt</span>
            <span class="wert note">
              {{ f.averageGrade === null ? 'noch keine Note' : noteText(f.averageGrade) }}
            </span>
          </div>

          <div class="kennzahl">
            <span class="label">Bachelorarbeit</span>
            <span class="wert bachelorarbeit">{{ bachelorarbeitText(f) }}</span>
          </div>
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
      @use '../../../styles/breakpoints' as bp;

      .fortschritt {
        margin-bottom: 2rem;
      }

      h2 {
        margin: 0 0 0.75rem;
      }

      h3 {
        margin: 1.25rem 0 0.5rem;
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

      .leer {
        border: 1px solid var(--htw-grey, #afafaf);
        border-radius: 8px;
        padding: 1rem;
        margin: 0 0 1rem;
      }

      .kennzahlen {
        display: grid;
        grid-template-columns: 2fr 1fr 1fr;
        gap: 1rem;
      }

      @include bp.mobile {
        .kennzahlen {
          grid-template-columns: 1fr;
        }
        .kopf > span:first-child {
          min-width: 0;
          overflow-wrap: anywhere;
        }
        .modul {
          min-width: 0;
          overflow-wrap: anywhere;
        }
        .badge {
          white-space: normal;
          overflow-wrap: anywhere;
        }
        .anzahlen {
          justify-content: flex-start;
          margin-right: 0;
        }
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
        padding: 0.5rem 0.75rem;
      }

      .modul--gesperrt {
        border-color: var(--status-gesperrt);
        border-left-width: 4px;
      }

      .kopf {
        display: flex;
        justify-content: space-between;
        gap: 0.5rem;
        overflow-wrap: anywhere;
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

      .gruende {
        color: var(--status-gesperrt);
        font-size: 0.875rem;
        margin-top: 0.25rem;
      }
    `,
  ],
})
export class ProgressSummaryComponent implements OnInit, OnDestroy {
  /** true, wenn die Seite weiß, dass es noch keine Leistungen gibt (dann erscheint ein Hinweis). */
  readonly ohneLeistungen = input(false);

  readonly noteText = noteText;

  private readonly progressService = inject(ProgressService);
  private anfrage?: Subscription;

  readonly fortschritt = signal<ProgressResponse | null>(null);
  readonly laedt = signal(true);
  readonly fehler = signal('');

  /** Offene Module nach empfohlenem Fachsemester gruppiert, aufsteigend. */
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

  /** LP-Zeile, z. B. „95 von 180 LP (52,8 %)“. */
  lpText(f: ProgressResponse): string {
    const prozent = f.progressPercent.toLocaleString('de-DE', { maximumFractionDigits: 1 });
    return `${f.earnedLp} von ${f.totalLp} LP (${prozent} %)`;
  }

  /**
   * Ob die Bachelorarbeit möglich ist. Das Backend setzt höchstens eins der beiden Flags:
   * regulär (ab 151 LP) oder nur mit Zulassung durch den Prüfungsausschuss (141–150 LP).
   */
  bachelorarbeitText(f: ProgressResponse): string {
    if (f.bachelorThesisEligible) {
      return 'Möglich';
    }
    if (f.bachelorThesisNeedsApproval) {
      return 'Nur mit Zulassung durch den Prüfungsausschuss möglich';
    }
    return 'Noch nicht möglich';
  }
}
