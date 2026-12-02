import { Component, OnInit, computed, inject, signal, viewChild } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatTooltipModule } from '@angular/material/tooltip';
import { catchError, forkJoin, of } from 'rxjs';
import { fehlermeldung } from '../../core/http/fehlermeldung';
import { parseSemester, vergleicheSemester } from '../../core/semester/semester';
import { ModuleDto, ModuleService } from '../../core/services/module.service';
import { ResultResponse, ResultService } from '../../core/services/result.service';
import { ModulAktion, ProgressSummaryComponent } from './progress-summary.component';
import {
  ResultDialogComponent,
  ResultDialogData,
  ResultDialogErgebnis,
} from './result-dialog.component';
import { noteText, STATUS_TEXT } from './result-regeln';

/** Eine Gruppe in der Liste „Eingetragene Leistungen“. */
export interface LeistungsGruppe {
  art: 'abgeschlossen' | 'belegt';
  /** Zwischenüberschrift; null bei der ersten Gruppe. */
  titel: string | null;
  leistungen: ResultResponse[];
}

/**
 * Sortiert Leistungen: neuestes Semester zuerst, im Semester nach Modulcode.
 * Leistungen ohne Semester (z. B. anerkannte) stehen am Ende.
 */
export function leistungenSortieren(leistungen: ResultResponse[]): ResultResponse[] {
  return [...leistungen].sort((a, b) => {
    if (a.semester !== b.semester) {
      if (a.semester === null) {
        return 1;
      }
      if (b.semester === null) {
        return -1;
      }
      const vergleich = vergleicheSemester(parseSemester(b.semester), parseSemester(a.semester));
      if (vergleich !== 0) {
        return vergleich;
      }
    }
    return a.moduleCode.localeCompare(b.moduleCode);
  });
}

/**
 * Seite „Meine Leistungen“ für Studierende (US-57): alle Leistungen aus GET /api/results,
 * auch ohne Planeintrag (z. B. anerkannte Leistungen). Eintragen und Bearbeiten laufen über
 * ResultDialogComponent; nach Speichern oder Löschen lädt die Seite die Liste und die
 * Fortschritts-Übersicht oben (US-59) neu. Aus der Übersicht lässt sich ein offenes Modul
 * direkt eintragen; der Dialog öffnet sich dann mit diesem Modul.
 */
@Component({
  selector: 'app-results',
  standalone: true,
  imports: [
    MatButtonModule,
    MatIconModule,
    MatProgressSpinnerModule,
    MatTooltipModule,
    ProgressSummaryComponent,
  ],
  template: `
    <section class="page-container">
      <header class="page-header">
        <h1>Meine Leistungen</h1>
        <button mat-flat-button type="button" class="eintragen" (click)="eintragen()">
          Leistung eintragen
        </button>
      </header>

      <app-progress-summary (modulEintragen)="modulEintragen($event)" />

      <h2>Eingetragene Leistungen</h2>
      @if (laedt()) {
        <div class="ladezustand" role="status">
          <mat-spinner diameter="36" />
          <span>Leistungen werden geladen</span>
        </div>
      } @else if (fehler()) {
        <div class="fehlerkasten" role="alert">
          <mat-icon>error_outline</mat-icon>
          <span>{{ fehler() }}</span>
        </div>
      } @else if (leistungen().length === 0) {
        <div class="leer">
          <mat-icon>info_outline</mat-icon>
          <span>Du hast noch keine Leistungen eingetragen.</span>
          <button mat-stroked-button type="button" class="erste-eintragen" (click)="eintragen()">
            Erste Leistung eintragen
          </button>
        </div>
      } @else {
        @for (g of gruppen(); track g.art) {
          @if (g.titel) {
            <h2 class="gruppe">{{ g.titel }}</h2>
          }
          <ul class="liste" [class]="'liste--' + g.art">
            @for (l of g.leistungen; track l.moduleCode) {
              <li class="karte">
                <div class="kopf">
                  <span class="titel">
                    <strong>{{ l.moduleCode }}</strong> {{ namen().get(l.moduleCode) ?? '' }}
                  </span>
                  <span class="lp">
                    @if (lp().get(l.moduleCode); as punkte) {
                      {{ punkte }} LP
                    }
                  </span>
                  <span class="status" [class]="'status--' + l.status">{{ statusText[l.status] }}</span>
                  <button
                    mat-icon-button
                    type="button"
                    class="bearbeiten"
                    matTooltip="Bearbeiten"
                    [attr.aria-label]="'Leistung ' + l.moduleCode + ' bearbeiten'"
                    (click)="bearbeiten(l)"
                  >
                    <mat-icon>edit</mat-icon>
                  </button>
                </div>
                <div class="angaben">{{ angabenText(l) }}</div>
                @if (l.offerCode) {
                  <div class="angaben">Wahlangebot: {{ l.offerCode }}</div>
                }
                @if (l.courseCode || l.courseTitle) {
                  <div class="angaben">AWE-Kurs: {{ kursText(l) }}</div>
                }
              </li>
            }
          </ul>
        }
      }
    </section>
  `,
  styles: [
    `
      .page-container {
        max-width: 900px;
        margin: 2rem auto;
        padding: 0 1rem;
      }

      .page-header {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 1rem;
        margin-bottom: 1rem;
      }

      h1 {
        margin: 0;
      }

      h2 {
        margin: 0 0 0.75rem;
      }

      h2.gruppe {
        margin: 1.5rem 0 0.75rem;
      }

      .ladezustand,
      .fehlerkasten,
      .leer {
        display: flex;
        flex-wrap: wrap;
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
      }

      .liste {
        list-style: none;
        margin: 0;
        padding: 0;
        display: grid;
        gap: 0.5rem;
      }

      .karte {
        border: 1px solid var(--htw-grey, #afafaf);
        border-radius: 8px;
        padding: 0.25rem 0.25rem 0.5rem 1rem;
      }

      .kopf {
        display: flex;
        align-items: center;
        gap: 0.5rem;
      }

      .titel {
        flex: 1;
        overflow-wrap: anywhere;
      }

      .angaben {
        font-size: 0.875rem;
        color: var(--status-offen);
        overflow-wrap: anywhere;
      }

      /* LP und Status haben feste Breiten, damit beide Spalten in allen Karten bündig stehen. */
      .lp {
        flex: none;
        width: 3.5rem;
        text-align: right;
        white-space: nowrap;
      }

      /* Gleiche Höhe wie die Badges in der Übersicht, knapp passend für „Nicht bestanden“. */
      .status {
        flex: none;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 8rem;
        font-size: 0.875rem;
        font-weight: 500;
        line-height: 1.25rem;
        padding: 0.125rem 0.5rem;
        border-radius: 999px;
        white-space: nowrap;
        box-sizing: border-box;
      }

      .status--BESTANDEN {
        color: var(--status-bestanden);
        background: color-mix(in srgb, var(--status-bestanden) 15%, transparent);
      }

      .status--BELEGT {
        color: var(--status-belegt);
        background: color-mix(in srgb, var(--status-belegt) 15%, transparent);
      }

      .status--NICHT_BESTANDEN {
        color: var(--status-gesperrt);
        background: color-mix(in srgb, var(--status-gesperrt) 15%, transparent);
      }
    `,
  ],
})
export class ResultsComponent implements OnInit {
  /** Lesbare Anzeigetexte der Status für die Karten. */
  readonly statusText = STATUS_TEXT;

  private readonly resultService = inject(ResultService);
  private readonly moduleService = inject(ModuleService);
  private readonly dialog = inject(MatDialog);
  /** Fortschritts-Übersicht oben auf der Seite; wird nach jeder Änderung neu geladen. */
  private readonly fortschritt = viewChild(ProgressSummaryComponent);

  readonly leistungen = signal<ResultResponse[]>([]);
  /** Modulname je Modulcode für die Anzeige. */
  readonly namen = signal<Map<string, string>>(new Map());
  /** Leistungspunkte je Modulcode für die Anzeige. */
  readonly lp = signal<Map<string, number>>(new Map());
  readonly laedt = signal(true);
  readonly fehler = signal('');

  /**
   * Leistungen in Anzeigereihenfolge (siehe {@link leistungenSortieren}), aufgeteilt in
   * abgeschlossene (bestanden, nicht bestanden) oben und belegte darunter. Leere Gruppen fallen weg.
   */
  readonly gruppen = computed<LeistungsGruppe[]>(() => {
    const sortiert = leistungenSortieren(this.leistungen());
    const gruppen: LeistungsGruppe[] = [
      {
        art: 'abgeschlossen',
        titel: null,
        leistungen: sortiert.filter((l) => l.status !== 'BELEGT'),
      },
      {
        art: 'belegt',
        titel: 'Belegt',
        leistungen: sortiert.filter((l) => l.status === 'BELEGT'),
      },
    ];
    return gruppen.filter((g) => g.leistungen.length > 0);
  });

  ngOnInit(): void {
    this.laden();
  }

  /** Lädt Leistungen sowie Modulnamen und LP. Nur ein Fehler bei den Leistungen blockiert die Seite. */
  laden(): void {
    forkJoin({
      results: this.resultService.getResults(),
      module: this.moduleService.getModules().pipe(catchError(() => of([] as ModuleDto[]))),
    }).subscribe({
      next: ({ results, module }) => {
        this.leistungen.set(results);
        this.namen.set(new Map(module.map((m) => [m.code, m.name])));
        this.lp.set(new Map(module.map((m) => [m.code, m.lp])));
        this.fehler.set('');
        this.laedt.set(false);
      },
      error: (fehler) => {
        this.laedt.set(false);
        this.fehler.set(fehlermeldung(fehler, 'Die Leistungen konnten nicht geladen werden.'));
      },
    });
  }

  /** Semester, Note und Versuch als eine Zeile, z. B. „WS 2026 · Note 1,0 · 1. Versuch“. */
  angabenText(leistung: ResultResponse): string {
    return [
      leistung.semester ?? 'ohne Semester',
      leistung.grade === null ? null : `Note ${noteText(leistung.grade)}`,
      `${leistung.attempts}. Versuch`,
    ]
      .filter(Boolean)
      .join(' · ');
  }

  /** Veranstaltungsnummer und Titel eines AWE-Kurses als eine Zeile; beide sind einzeln optional. */
  kursText(leistung: ResultResponse): string {
    return [leistung.courseCode, leistung.courseTitle].filter(Boolean).join(' – ');
  }

  /**
   * Öffnet den Dialog leer, mit Modulauswahl. Module mit bestehender Leistung sind dort gesperrt,
   * damit sie nicht versehentlich überschrieben werden; sie werden über „Bearbeiten“ geändert.
   */
  eintragen(): void {
    this.dialogOeffnen({
      moduleCode: null,
      bestehend: null,
      eingetragen: this.leistungen().map((l) => l.moduleCode),
    });
  }

  /** Öffnet den Dialog mit den Werten der bestehenden Leistung. */
  bearbeiten(leistung: ResultResponse): void {
    this.dialogOeffnen({ moduleCode: leistung.moduleCode, bestehend: leistung });
  }

  /**
   * Knopf an einem offenen Modul in der Fortschritts-Übersicht: Der Dialog öffnet sich mit dem
   * Modul vorausgewählt. Bei „Belegen“ (E28) ist im Dialog nur der Status „Belegt“ möglich.
   */
  modulEintragen({ modul, nurBelegen }: ModulAktion): void {
    this.dialogOeffnen({
      moduleCode: modul.moduleCode,
      bestehend: null,
      ...(nurBelegen ? { nurBelegen: true } : {}),
    });
  }

  /**
   * Öffnet den Dialog. Kommt beim Schließen ein Ergebnis zurück (nach PUT oder DELETE auf
   * /api/results), werden die Liste und der Fortschritt (GET /api/progress) neu geladen.
   */
  private dialogOeffnen(daten: ResultDialogData): void {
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
          this.fortschritt()?.laden();
        }
      });
  }
}
