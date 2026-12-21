import { BreakpointObserver } from '@angular/cdk/layout';
import { Component, OnInit, inject, signal, viewChild } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { catchError, forkJoin, map, of } from 'rxjs';
import { fehlermeldung } from '../../core/http/fehlermeldung';
import { APP_BREAKPOINTS } from '../../core/layout/breakpoints';
import { ModuleDto, ModuleService } from '../../core/services/module.service';
import { ResultResponse, ResultService } from '../../core/services/result.service';
import { ProgressSummaryComponent } from './progress-summary.component';
import { LsfImportDialogComponent } from './lsf-import-dialog.component';
import {
  ResultDialogComponent,
  ResultDialogData,
  ResultDialogErgebnis,
} from './result-dialog.component';
import { noteText, STATUS_TEXT } from './result-regeln';

/**
 * Seite „Meine Leistungen“ für Studierende (US-57): alle Leistungen aus GET /api/results,
 * auch ohne Planeintrag (z. B. anerkannte Leistungen). Eintragen und Bearbeiten laufen über
 * ResultDialogComponent; nach Speichern oder Löschen lädt die Seite die Liste und die
 * Fortschritts-Übersicht oben (US-59) neu.
 */
@Component({
  selector: 'app-results',
  standalone: true,
  imports: [MatButtonModule, ProgressSummaryComponent],
  template: `
    <section class="page-container">
      <header class="page-header">
        <h1>Meine Leistungen</h1>
        <div class="header-actions">
          <button mat-stroked-button type="button" class="import" (click)="lsfPdfImportOeffnen()">
            LSF-PDF importieren
          </button>
          <button mat-flat-button type="button" class="eintragen" (click)="eintragen()">
            Leistung eintragen
          </button>
        </div>
      </header>

      <app-progress-summary [ohneLeistungen]="!laedt() && !fehler() && leistungen().length === 0" />

      @if (laedt()) {
        <p class="ladezustand">Leistungen werden geladen …</p>
      } @else if (fehler()) {
        <div class="fehlerkasten" role="alert">{{ fehler() }}</div>
      } @else if (leistungen().length === 0) {
        <p class="leer">Noch keine Leistungen eingetragen.</p>
      } @else {
        <ul class="liste" [class.liste--mobil]="istMobil()">
          @for (l of leistungen(); track l.moduleCode) {
            <li class="karte">
              <div class="kopf">
                <strong>{{ l.moduleCode }}</strong>
                <span class="status" [class]="'status--' + l.status">{{
                  statusText[l.status]
                }}</span>
              </div>
              <div class="name">{{ namen().get(l.moduleCode) ?? '' }}</div>
              <div class="angaben">
                <span>Note: {{ noteText(l.grade) }}</span>
                <span>Semester: {{ l.semester ?? '–' }}</span>
                <span>Versuch: {{ l.attempts }}</span>
              </div>
              @if (l.offerCode) {
                <div class="zusatz">Wahlangebot: {{ l.offerCode }}</div>
              }
              @if (l.courseCode || l.courseTitle) {
                <div class="zusatz">AWE-Kurs: {{ kursText(l) }}</div>
              }
              <button mat-button type="button" class="bearbeiten" (click)="bearbeiten(l)">
                Bearbeiten
              </button>
            </li>
          }
        </ul>
      }
    </section>
  `,
  styles: [
    `
      @use '../../../styles/breakpoints' as bp;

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

      .header-actions {
        display: flex;
        flex-wrap: wrap;
        gap: 0.75rem;
      }

      h1 {
        margin: 0;
      }

      .liste {
        list-style: none;
        margin: 0;
        padding: 0;
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 0.75rem;
      }

      .karte {
        min-width: 0;
        border: 1px solid var(--htw-grey, #afafaf);
        border-radius: 8px;
        padding: 0.75rem 1rem;
      }

      .kopf {
        display: flex;
        flex-wrap: wrap;
        justify-content: space-between;
        gap: 0.5rem;
      }

      .name {
        margin: 0.25rem 0;
        overflow-wrap: anywhere;
      }

      .angaben {
        display: flex;
        flex-wrap: wrap;
        gap: 0.25rem 1rem;
      }

      .zusatz {
        margin-top: 0.25rem;
        overflow-wrap: anywhere;
      }

      .status {
        font-weight: 500;
      }

      .status--BESTANDEN {
        color: var(--status-bestanden);
      }

      .status--BELEGT {
        color: var(--status-belegt);
      }

      .status--NICHT_BESTANDEN {
        color: var(--status-gesperrt);
      }

      .fehlerkasten {
        color: var(--mat-sys-error);
        border: 1px solid var(--mat-sys-error);
        border-radius: 8px;
        padding: 1rem;
      }
      @include bp.mobile {
        .page-container {
          margin: 1rem auto;
          padding: 0 0.75rem;
        }
        .liste,
        .liste--mobil {
          grid-template-columns: 1fr;
        }
        .header-actions {
          width: 100%;
          display: grid;
          grid-template-columns: 1fr;
        }
        .header-actions button,
        .bearbeiten {
          min-height: 44px;
        }
        .karte,
        .name,
        .zusatz,
        .angaben,
        .status {
          overflow-wrap: anywhere;
        }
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
  protected readonly istMobil = toSignal(
    inject(BreakpointObserver)
      .observe(APP_BREAKPOINTS.mobile)
      .pipe(map((state) => state.matches)),
    { initialValue: false },
  );
  /** Fortschritts-Übersicht oben auf der Seite; wird nach jeder Änderung neu geladen. */
  private readonly fortschritt = viewChild(ProgressSummaryComponent);

  readonly leistungen = signal<ResultResponse[]>([]);
  /** Modulname je Modulcode für die Anzeige. */
  readonly namen = signal<Map<string, string>>(new Map());
  readonly laedt = signal(true);
  readonly fehler = signal('');
  readonly noteText = noteText;

  ngOnInit(): void {
    this.laden();
  }

  /** Lädt Leistungen und Modulnamen. Nur ein Fehler bei den Leistungen blockiert die Seite. */
  laden(): void {
    forkJoin({
      results: this.resultService.getResults(),
      module: this.moduleService.getModules().pipe(catchError(() => of([] as ModuleDto[]))),
    }).subscribe({
      next: ({ results, module }) => {
        this.leistungen.set(results);
        this.namen.set(new Map(module.map((m) => [m.code, m.name])));
        this.fehler.set('');
        this.laedt.set(false);
      },
      error: (fehler) => {
        this.laedt.set(false);
        this.fehler.set(fehlermeldung(fehler, 'Die Leistungen konnten nicht geladen werden.'));
      },
    });
  }

  /** Veranstaltungsnummer und Titel eines AWE-Kurses als eine Zeile; beide sind einzeln optional. */
  kursText(leistung: ResultResponse): string {
    return [leistung.courseCode, leistung.courseTitle].filter(Boolean).join(' – ');
  }

  /** Öffnet den Dialog leer, mit Modulauswahl. */
  eintragen(): void {
    this.dialogOeffnen({ moduleCode: null, bestehend: null });
  }
  /** Öffnet den LSF-PDF Import-Dialog (US-86). */
  lsfPdfImportOeffnen(): void {
    // Öffnet den LSF-PDF Import Dialog
    const dialogRef = this.dialog.open(LsfImportDialogComponent, {
      width: '700px',
      maxWidth: '100vw',
      maxHeight: '100dvh',
    });
    dialogRef.afterClosed().subscribe((result) => {
      if (result === 'gespeichert') {
        this.laden();
        this.fortschritt()?.laden();
      }
    });
  }

  /** Öffnet den Dialog mit den Werten der bestehenden Leistung. */
  bearbeiten(leistung: ResultResponse): void {
    this.dialogOeffnen({ moduleCode: leistung.moduleCode, bestehend: leistung });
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
        maxWidth: '100vw',
        maxHeight: '100dvh',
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
