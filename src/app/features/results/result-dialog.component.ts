import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { fehlermeldung } from '../../core/http/fehlermeldung';
import { AuthService } from '../../core/services/auth.service';
import { ModuleDetailDto, ModuleDto, ModuleService } from '../../core/services/module.service';
import { ApiFehler } from '../../core/services/registration.service';
import {
  LeistungsStatus,
  ResultRequest,
  ResultResponse,
  ResultService,
} from '../../core/services/result.service';
import {
  MAX_KURSNUMMER,
  MAX_KURSTITEL,
  MODULE_MIT_ANGEBOT,
  MODULE_MIT_KURS,
  NOTEN,
  noteFuer,
  noteText,
  semesterAuswahl,
  STATUS_TEXT,
  versuchAuswahl,
  versuchVorgabe,
} from './result-regeln';

/** Daten, die der Dialog beim Öffnen bekommt. */
export interface ResultDialogData {
  /** Vorgegebenes Modul; null auf /results (dann gibt es eine Modulauswahl). */
  moduleCode: string | null;
  /** Bestehende Leistung zum Bearbeiten; null beim Neu-Eintragen. */
  bestehend: ResultResponse | null;
  /**
   * Modulcodes, für die es schon eine Leistung gibt. Sie sind in der Modulauswahl gesperrt,
   * damit eine neue Eingabe die bestehende Leistung nicht überschreibt (bearbeiten geht über die Liste).
   */
  eingetragen?: string[];
}

/** Ergebnis beim Schließen. Beim Abbrechen kommt undefined zurück. */
export type ResultDialogErgebnis = 'gespeichert' | 'geloescht';

/**
 * Dialog zum Eintragen, Bearbeiten und Löschen einer Leistung (US-57).
 * Er wird von /results und /plan geöffnet und ruft selbst PUT und DELETE auf /api/results auf.
 * Die aufrufende Seite lädt nach dem Schließen neu, wenn ein Ergebnis zurückkommt.
 */
@Component({
  selector: 'app-result-dialog',
  standalone: true,
  imports: [MatButtonModule, MatDialogModule, MatFormFieldModule, MatInputModule, MatSelectModule],
  template: `
    <h2 mat-dialog-title>{{ daten.bestehend ? 'Leistung bearbeiten' : 'Leistung eintragen' }}</h2>

    <mat-dialog-content>
      @if (daten.moduleCode === null && !daten.bestehend) {
        <mat-form-field appearance="outline" class="voll">
          <mat-label>Modul</mat-label>
          <mat-select [value]="moduleCode()" (selectionChange)="moduleGewaehlt($event.value)">
            @for (m of modulListe(); track m.code) {
              <mat-option [value]="m.code" [disabled]="eingetrageneCodes.has(m.code)">
                {{ m.code }} – {{ m.name }}
                @if (eingetrageneCodes.has(m.code)) {
                  · bereits eingetragen
                }
              </mat-option>
            }
          </mat-select>
        </mat-form-field>
      } @else {
        <p class="modul">
          <strong>{{ moduleCode() }}</strong>
          @if (detail(); as d) {
            <span> – {{ d.name }}</span>
          }
        </p>
      }

      @if (allgemeinerFehler()) {
        <p class="fehler" role="alert">{{ allgemeinerFehler() }}</p>
      }

      @if (detail()) {
        <mat-form-field appearance="outline" class="voll">
          <mat-label>Status</mat-label>
          <mat-select [value]="status()" (selectionChange)="statusGeaendert($event.value)">
            <!-- Eine Leistung ist ein Ergebnis mit Note; „Belegt“ gibt es hier nicht (Planung läuft im Plan). -->
            <mat-option value="BESTANDEN">{{ statusText.BESTANDEN }}</mat-option>
            <mat-option value="NICHT_BESTANDEN">{{ statusText.NICHT_BESTANDEN }}</mat-option>
          </mat-select>
        </mat-form-field>
        @if (feldFehler()['status']) {
          <p class="fehler" role="alert">{{ feldFehler()['status'] }}</p>
        }

        <mat-form-field appearance="outline" class="voll">
          <mat-label>Semester</mat-label>
          <mat-select [value]="semester()" (selectionChange)="semester.set($event.value)">
            <mat-option value="">kein Semester (anerkannte Leistung)</mat-option>
            @for (s of semesterListe(); track s) {
              <mat-option [value]="s">{{ s }}</mat-option>
            }
          </mat-select>
        </mat-form-field>
        @if (feldFehler()['semester']) {
          <p class="fehler" role="alert">{{ feldFehler()['semester'] }}</p>
        }

        @if (zeigeNote()) {
          <mat-form-field appearance="outline" class="voll">
            <mat-label>Note</mat-label>
            <mat-select [value]="note()" (selectionChange)="note.set($event.value)">
              @for (n of noten; track n) {
                <mat-option [value]="n">{{ noteText(n) }}</mat-option>
              }
            </mat-select>
          </mat-form-field>
        } @else if (zeigeFesteNote()) {
          <p class="feste-note">Note: {{ noteText(5) }}</p>
        }
        @if (feldFehler()['grade']) {
          <p class="fehler" role="alert">{{ feldFehler()['grade'] }}</p>
        }

        <mat-form-field appearance="outline" class="voll">
          <mat-label>Versuch (Gesamtzahl einschließlich des aktuellen)</mat-label>
          <mat-select [value]="versuch()" (selectionChange)="versuch.set($event.value)">
            @for (v of versuche; track v) {
              <mat-option [value]="v">{{ v }}</mat-option>
            }
          </mat-select>
        </mat-form-field>
        @if (feldFehler()['attempt']) {
          <p class="fehler" role="alert">{{ feldFehler()['attempt'] }}</p>
        }

        @if (zeigeAngebot()) {
          <mat-form-field appearance="outline" class="voll">
            <mat-label>Wahlangebot</mat-label>
            <mat-select [value]="angebot()" (selectionChange)="angebot.set($event.value)">
              @for (a of angebote(); track a.code) {
                <mat-option [value]="a.code">{{ a.code }} – {{ a.name }}</mat-option>
              }
            </mat-select>
          </mat-form-field>
          @if (feldFehler()['offerCode']) {
            <p class="fehler" role="alert">{{ feldFehler()['offerCode'] }}</p>
          }
        }

        @if (zeigeKurs()) {
          <mat-form-field appearance="outline" class="voll">
            <mat-label>Veranstaltungsnummer</mat-label>
            <input
              matInput
              [maxLength]="maxKursnummer"
              [value]="kursNummer()"
              (input)="kursNummer.set($any($event.target).value)"
            />
          </mat-form-field>
          @if (feldFehler()['courseCode']) {
            <p class="fehler" role="alert">{{ feldFehler()['courseCode'] }}</p>
          }
          <mat-form-field appearance="outline" class="voll">
            <mat-label>Veranstaltungstitel (optional)</mat-label>
            <input
              matInput
              [maxLength]="maxKurstitel"
              [value]="kursTitel()"
              (input)="kursTitel.set($any($event.target).value)"
            />
          </mat-form-field>
          @if (feldFehler()['courseTitle']) {
            <p class="fehler" role="alert">{{ feldFehler()['courseTitle'] }}</p>
          }
        }
      }
    </mat-dialog-content>

    <mat-dialog-actions align="end">
      @if (loeschenFrage()) {
        <span class="loeschen-hinweis" role="alert">
          Leistung für {{ moduleCode() }} wirklich löschen?
        </span>
        <button mat-button type="button" [disabled]="laeuft()" (click)="loeschenFrage.set(false)">
          Zurück
        </button>
        <button
          mat-flat-button
          type="button"
          class="ja"
          [disabled]="laeuft()"
          (click)="loeschenBestaetigt()"
        >
          Endgültig löschen
        </button>
      } @else {
        @if (daten.bestehend) {
          <button mat-button type="button" class="loeschen" [disabled]="laeuft()" (click)="loeschenFrage.set(true)">
            Löschen
          </button>
        }
        <button mat-button type="button" [disabled]="laeuft()" (click)="abbrechen()">Abbrechen</button>
        <button mat-flat-button type="button" [disabled]="!kannSpeichern()" (click)="speichern()">Speichern</button>
      }
    </mat-dialog-actions>
  `,
  styles: [
    `
      .voll {
        width: 100%;
      }

      .modul {
        margin: 0 0 1rem;
      }

      .fehler {
        color: var(--status-gesperrt);
        font-size: 0.85rem;
        margin: -0.85rem 0 0.85rem;
        overflow-wrap: break-word;
      }

      .feste-note {
        margin: 0 0 1rem;
      }

      .loeschen-hinweis {
        margin-right: auto;
      }

      .ja {
        background: var(--status-gesperrt);
        color: white;
      }

      .loeschen {
        color: var(--status-gesperrt);
        margin-right: auto;
      }
    `,
  ],
})
export class ResultDialogComponent implements OnInit {
  // --- Abhängigkeiten ---


  /** Vom Aufrufer übergebene Daten: vorgegebenes Modul und bestehende Leistung. */
  readonly daten = inject<ResultDialogData>(MAT_DIALOG_DATA);
  /** Zum Schließen des Dialogs; das Ergebnis geht an die aufrufende Seite zurück. */
  private readonly dialogRef = inject<MatDialogRef<ResultDialogComponent, ResultDialogErgebnis>>(MatDialogRef);
  private readonly resultService = inject(ResultService);
  private readonly moduleService = inject(ModuleService);
  private readonly authService = inject(AuthService);

  // --- Werte für das Template ---

  readonly noten = NOTEN;
  readonly maxKursnummer = MAX_KURSNUMMER;
  readonly maxKurstitel = MAX_KURSTITEL;
  readonly noteText = noteText;
  readonly statusText = STATUS_TEXT;
  /** Module mit bestehender Leistung; in der Modulauswahl gesperrt. */
  readonly eingetrageneCodes = new Set(this.daten.eingetragen ?? []);

  // --- Zustand: Modul ---

  /** Gewähltes Modul; auf /results zuerst leer. */
  readonly moduleCode = signal<string | null>(this.daten.moduleCode ?? this.daten.bestehend?.moduleCode ?? null);
  /** Alle Module für die Modulauswahl (nur auf /results ohne vorgegebenes Modul). */
  readonly modulListe = signal<ModuleDto[]>([]);
  /** Detaildaten des Moduls: geben graded und die Wahlangebote vor. */
  readonly detail = signal<ModuleDetailDto | null>(null);

  // --- Zustand: Eingaben, bei bestehender Leistung vorbelegt ---

  /**
   * Status der Leistung. „Belegt“ ist keine Auswahl mehr (eine Leistung ist ein Ergebnis mit Note,
   * geplant wird im Plan). Eine alte belegte Leistung startet beim Bearbeiten als „Bestanden“.
   */
  readonly status = signal<LeistungsStatus>(
    this.daten.bestehend && this.daten.bestehend.status !== 'BELEGT'
      ? this.daten.bestehend.status
      : 'BESTANDEN',
  );
  /** Kalendersemester der Leistung, z. B. "WS 2026" (nicht das empfohlene Fachsemester des Moduls). */
  readonly semester = signal<string>(this.daten.bestehend?.semester ?? '');
  readonly note = signal<number | null>(this.daten.bestehend?.grade ?? null);
  readonly versuch = signal<number>(versuchVorgabe(this.daten.bestehend, this.status()));
  readonly angebot = signal<string>(this.daten.bestehend?.offerCode ?? '');
  readonly kursNummer = signal<string>(this.daten.bestehend?.courseCode ?? '');
  readonly kursTitel = signal<string>(this.daten.bestehend?.courseTitle ?? '');

  // --- Zustand: Fehler und Ablauf ---

  /** Fehlermeldungen des Backends je Feld (errors[].field). */
  readonly feldFehler = signal<Record<string, string>>({});
  /** Fehler ohne Feldbezug, z. B. 404 oder Netzwerkfehler. */
  readonly allgemeinerFehler = signal('');
  /** true, solange gespeichert oder gelöscht wird; sperrt den Speichern-Knopf. */
  readonly laeuft = signal(false);
  /** true, solange die Rückfrage „wirklich löschen?" sichtbar ist. */
  readonly loeschenFrage = signal(false);

  // --- Abgeleitete Werte ---

  /** Versuchszahlen zur Auswahl; beim Bearbeiten nicht kleiner als der gespeicherte Wert. */
  readonly versuche = versuchAuswahl(this.daten.bestehend);

  /** Kalendersemester ab dem Startsemester der angemeldeten Person. */
  /**
   * Wählbare Kalendersemester ab dem Startsemester, nur im Turnus des Moduls (wie im Plan, E32).
   * Bis die Moduldetails geladen sind, gelten beide Turnusse.
   */
  readonly semesterListe = computed(() =>
    semesterAuswahl(
      this.authService.startSemester(),
      this.daten.bestehend?.semester ?? null,
      this.detail()?.term ?? 'BEIDE',
    ),
  );

  /** false bei unbenoteten Modulen (z. B. B43); bis die Details geladen sind, gilt true. */
  readonly graded = computed(() => this.detail()?.graded ?? true);
  /** Wahlangebote des Moduls aus GET /api/modules/{code}. */
  readonly angebote = computed(() => this.detail()?.offers ?? []);
  /** Wahlangebot nur bei B16, B26, B41 und B54. */
  readonly zeigeAngebot = computed(() => MODULE_MIT_ANGEBOT.includes(this.moduleCode() ?? ''));
  /** Veranstaltungsnummer und -titel nur bei B63 und B64. */
  readonly zeigeKurs = computed(() => MODULE_MIT_KURS.includes(this.moduleCode() ?? ''));
  /** Notenauswahl nur bei BESTANDEN und benoteten Modulen. */
  readonly zeigeNote = computed(() => this.status() === 'BESTANDEN' && this.graded());
  /** Bei NICHT_BESTANDEN steht die Note fest auf 5,0. */
  readonly zeigeFesteNote = computed(() => this.status() === 'NICHT_BESTANDEN' && this.graded());

  /** Alle Pflichtangaben sind gemacht. Fachliche Prüfungen übernimmt das Backend. */
  readonly kannSpeichern = computed(() => {
    if (this.laeuft() || !this.detail()) {
      return false;
    }
    if (this.zeigeNote() && this.note() === null) {
      return false;
    }
    if (this.zeigeAngebot() && !this.angebot()) {
      return false;
    }
    if (this.zeigeKurs() && !this.kursNummer().trim()) {
      return false;
    }
    return true;
  });

  // --- Aktionen ---

  /** Lädt die Moduldetails, wenn das Modul vorgegeben ist, sonst die Modulliste für die Auswahl. */
  ngOnInit(): void {
    // Direkt nach dem Login ist das Startsemester noch nicht geladen. Ohne Startsemester
    // bleibt die Semesterauswahl leer, deshalb wird es hier über GET /api/me nachgeladen.
    if (this.authService.startSemester() === null) {
      void this.authService.sitzungPruefen();
    }
    const code = this.moduleCode();
    if (code) {
      this.detailLaden(code);
    } else {
      this.moduleService.getModules().subscribe({
        next: (module) => this.modulListe.set(module),
        error: (fehler) => this.allgemeinerFehler.set(fehlermeldung(fehler, 'Die Module konnten nicht geladen werden.')),
      });
    }
  }

  /** Modulauswahl auf /results: das gewählte Modul nachladen und die Eingaben zurücksetzen. */
  moduleGewaehlt(code: string): void {
    this.moduleCode.set(code);
    this.detail.set(null);
    this.angebot.set('');
    this.kursNummer.set('');
    this.kursTitel.set('');
    this.feldFehler.set({});
    this.allgemeinerFehler.set('');
    this.detailLaden(code);
  }

  /** Beim Statuswechsel passen sich Note und Versuchszahl an. */
  statusGeaendert(neu: LeistungsStatus): void {
    this.status.set(neu);
    this.versuch.set(versuchVorgabe(this.daten.bestehend, neu));
    // Die feste Note 5,0 aus NICHT_BESTANDEN soll bei BESTANDEN nicht als Auswahl stehen bleiben.
    if (this.note() === 5) {
      this.note.set(null);
    }
  }

  /**
   * Sendet die Eingaben per PUT. Wahlangebot und Kursfelder gehen nur mit, wenn das Modul sie verlangt.
   * Bei Erfolg schließt der Dialog mit 'gespeichert', bei einem Fehler erscheint die Meldung am Feld.
   */
  speichern(): void {
    const code = this.moduleCode();
    if (!code || !this.kannSpeichern()) {
      return;
    }
    const request: ResultRequest = {
      status: this.status(),
      semester: this.semester() || null,
      grade: noteFuer(this.status(), this.graded(), this.note()),
      attempt: this.versuch(),
      offerCode: this.zeigeAngebot() ? this.angebot() || null : null,
      courseCode: this.zeigeKurs() ? this.kursNummer().trim() || null : null,
      courseTitle: this.zeigeKurs() ? this.kursTitel().trim() || null : null,
    };
    this.feldFehler.set({});
    this.allgemeinerFehler.set('');
    this.laeuft.set(true);
    this.resultService.saveResult(code, request).subscribe({
      next: () => this.dialogRef.close('gespeichert'),
      error: (fehler) => {
        this.laeuft.set(false);
        this.fehlerZuordnen(fehler);
      },
    });
  }

  /** Löscht die Leistung nach der Rückfrage und schließt den Dialog mit 'geloescht'. */
  loeschenBestaetigt(): void {
    const code = this.moduleCode();
    if (!code || this.laeuft()) {
      return;
    }
    this.laeuft.set(true);
    this.resultService.deleteResult(code).subscribe({
      next: () => this.dialogRef.close('geloescht'),
      error: (fehler) => {
        this.laeuft.set(false);
        this.loeschenFrage.set(false);
        this.fehlerZuordnen(fehler);
      },
    });
  }

  /** Schließt ohne Ergebnis; die aufrufende Seite lädt dann nicht neu. */
  abbrechen(): void {
    this.dialogRef.close();
  }

  // --- Hilfen ---

  /**
   * Lädt die Moduldetails (GET /api/modules/{code}); sie bestimmen graded und die Wahlangebote.
   * Antworten für ein inzwischen abgewähltes Modul werden verworfen, damit eine langsame
   * Antwort die Details des aktuell gewählten Moduls nicht überschreibt.
   */
  private detailLaden(code: string): void {
    this.moduleService.getModule(code).subscribe({
      next: (detail) => {
        if (this.moduleCode() === code) {
          this.detail.set(detail);
          // Ein schon gewähltes Semester im falschen Turnus des neuen Moduls zurücksetzen.
          if (this.semester() && !this.semesterListe().includes(this.semester())) {
            this.semester.set('');
          }
        }
      },
      error: (fehler) => {
        if (this.moduleCode() === code) {
          this.allgemeinerFehler.set(fehlermeldung(fehler, 'Das Modul konnte nicht geladen werden.'));
        }
      },
    });
  }

  /** Ordnet die Fehlerantwort des Backends dem Feld zu (errors[].field); sonst eine allgemeine Meldung. */
  private fehlerZuordnen(fehler: unknown): void {
    const body = fehler instanceof HttpErrorResponse ? (fehler.error as ApiFehler | null) : null;
    const neu: Record<string, string> = {};
    body?.errors?.forEach((e) => {
      if (e.field && e.message) {
        neu[e.field] = e.message;
      }
    });
    if (body?.field && body.message && Object.keys(neu).length === 0) {
      neu[body.field] = body.message;
    }
    if (Object.keys(neu).length > 0) {
      this.feldFehler.set(neu);
    } else {
      this.allgemeinerFehler.set(fehlermeldung(fehler, 'Die Änderung konnte nicht gespeichert werden.'));
    }
  }
}
