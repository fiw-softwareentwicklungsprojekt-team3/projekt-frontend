import { Component, OnInit, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { FormsModule } from '@angular/forms';
import * as pdfjsLib from 'pdfjs-dist';
import { ModuleDto, ModuleService } from '../../core/services/module.service';
import {
  ImportResultsRequest,
  ResultResponse,
  ResultService,
} from '../../core/services/result.service';

@Component({
  selector: 'app-lsf-import-dialog',
  standalone: true,
  imports: [
    MatButtonModule,
    MatDialogModule,
    MatProgressSpinnerModule,
    MatCheckboxModule,
    FormsModule,
  ],
  template: `
    <h2 mat-dialog-title>LSF-PDF importieren</h2>
    <mat-dialog-content class="import-content">
      <p class="hinweis">
        Hinweis: Die PDF wird ausschließlich lokal in Ihrem Browser gelesen. Persönliche Daten
        werden ignoriert.
      </p>
      @if (schritt() === 'upload') {
        <div
          class="upload-bereich"
          (dragover)="$event.preventDefault()"
          (drop)="dateiDroppen($event)"
        >
          <p>Ziehen Sie Ihre LSF-PDF hierher oder wählen Sie eine Datei aus:</p>
          <input
            type="file"
            accept=".pdf,application/pdf"
            (change)="abhaengigDateiWaehlen($event)"
            #fileInput
          />
          <button mat-flat-button type="button" (click)="fileInput.click()">Datei auswählen</button>
        </div>
      } @else if (schritt() === 'pruefung' || schritt() === 'speichern') {
        <div class="spinner-bereich">
          <mat-spinner diameter="40"></mat-spinner>
          <p>
            {{
              schritt() === 'pruefung'
                ? 'Prüfungsleistungen werden eingelesen und geprüft…'
                : 'Leistungen werden übernommen…'
            }}
          </p>
        </div>
      } @else if (schritt() === 'vorschau') {
        <div class="vorschau-bereich">
          <h3>Gefundene Leistungen (Vorschau)</h3>
          @if (vorschauMeldung()) {
            <p class="info-meldung">{{ vorschauMeldung() }}</p>
          }
          @if (parseFehlerListe().length > 0) {
            <div class="fehler-kasten" role="alert">
              <strong>Problematische Zeilen:</strong>
              <ul>
                @for (err of parseFehlerListe(); track err) {
                  <li>{{ err }}</li>
                }
              </ul>
            </div>
          }
          @if (items().length === 0) {
            <p class="leer">Keine gültigen Prüfungszeilen in der PDF gefunden.</p>
          } @else {
            <div class="tabelle-wrapper">
              <table class="vorschau-tabelle">
                <thead>
                  <tr>
                    <th>Übernehmen</th>
                    <th>Modulcode</th>
                    <th>Status</th>
                    <th>Semester</th>
                    <th>Note</th>
                    <th>Versuch</th>
                    <th>Info</th>
                  </tr>
                </thead>
                <tbody>
                  @for (item of items(); track $index) {
                    <tr>
                      <td data-label="Übernehmen">
                        <mat-checkbox [(ngModel)]="item.ausgewaehlt"></mat-checkbox>
                      </td>
                      <td data-label="Modulcode">
                        <input
                          class="input-code"
                          [(ngModel)]="item.moduleCode"
                          (blur)="modulCodeGeaendert($index)"
                        />
                      </td>
                      <td data-label="Status">
                        <select [(ngModel)]="item.status">
                          <option value="BESTANDEN">Bestanden</option>
                          <option value="NICHT_BESTANDEN">Nicht bestanden</option>
                          <option value="BELEGT">Belegt</option>
                        </select>
                      </td>
                      <td data-label="Semester">
                        <input
                          class="input-semester"
                          [(ngModel)]="item.semester"
                          placeholder="WS 2025"
                        />
                      </td>
                      <td data-label="Note">
                        <input
                          class="input-note"
                          inputmode="decimal"
                          [(ngModel)]="item.grade"
                          placeholder="2.3"
                        />
                      </td>
                      <td data-label="Versuch">
                        <input
                          class="input-versuch"
                          inputmode="numeric"
                          type="number"
                          [(ngModel)]="item.attempts"
                          min="1"
                        />
                      </td>
                      <td data-label="Info">
                        <span
                          class="status-info"
                          [class.neu]="item.typ === 'CREATE'"
                          [class.update]="item.typ === 'UPDATE'"
                          >{{ item.hinweis }}</span
                        >
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          }
        </div>
      }
      @if (allgemeinerFehler()) {
        <p class="fehler" role="alert">{{ allgemeinerFehler() }}</p>
      }
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      @if (schritt() === 'vorschau') {
        <button mat-button type="button" (click)="zuruecksetzen()">Zurück</button>
        <button
          mat-flat-button
          type="button"
          [disabled]="laeuft() || !hatAuswahl()"
          (click)="uebernehmen()"
        >
          Auswahl übernehmen
        </button>
      }
      <button mat-button type="button" [disabled]="laeuft()" (click)="dialogRef.close()">
        Abbrechen
      </button>
    </mat-dialog-actions>
  `,
  styles: [
    `
      @use '../../../styles/breakpoints' as bp;

      .import-content {
        display: flex;
        flex-direction: column;
        gap: 1rem;
        min-width: 0;
      }
      .hinweis {
        font-size: 0.9rem;
        background: #f4f4f4;
        padding: 0.75rem;
        border-radius: 6px;
        margin: 0;
      }
      .upload-bereich {
        border: 2px dashed #aaa;
        border-radius: 8px;
        padding: 2rem;
        text-align: center;
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 1rem;
      }
      .upload-bereich input[type='file'] {
        display: none;
      }
      .spinner-bereich {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 1rem;
        padding: 2rem;
      }
      .vorschau-bereich {
        display: flex;
        flex-direction: column;
        gap: 0.75rem;
        max-height: 400px;
        overflow-y: auto;
      }
      mat-dialog-content {
        overflow-y: auto;
        overscroll-behavior: contain;
      }
      .tabelle-wrapper {
        overflow-x: auto;
      }
      .vorschau-tabelle {
        width: 100%;
        border-collapse: collapse;
        font-size: 0.9rem;
      }
      .vorschau-tabelle th,
      .vorschau-tabelle td {
        border: 1px solid #ddd;
        padding: 0.5rem;
        text-align: left;
      }
      .vorschau-tabelle th {
        background: #f9f9f9;
      }
      .input-code {
        width: 70px;
      }
      .input-semester {
        width: 80px;
      }
      .input-note {
        width: 50px;
      }
      .input-versuch {
        width: 50px;
      }
      .status-info {
        font-weight: 500;
      }
      .status-info.neu {
        color: green;
      }
      .status-info.update {
        color: blue;
      }
      .fehler-kasten {
        background: #fde8e8;
        border: 1px solid #f8b4b4;
        color: #9b1c1c;
        padding: 0.75rem;
        border-radius: 6px;
      }
      .fehler {
        color: #b00020;
        margin: 0;
      }
      .info-meldung {
        margin: 0;
        color: #333;
      }
      .leer {
        text-align: center;
        padding: 1rem;
        color: #666;
      }
      @include bp.mobile {
        mat-dialog-content {
          max-height: calc(100dvh - 140px);
        }
        .vorschau-bereich {
          max-height: none;
        }
        .tabelle-wrapper {
          overflow-x: visible;
        }
        .vorschau-tabelle,
        .vorschau-tabelle tbody,
        .vorschau-tabelle tr,
        .vorschau-tabelle td {
          display: block;
          width: 100%;
        }
        .vorschau-tabelle thead {
          display: none;
        }
        .vorschau-tabelle tr {
          border: 1px solid #ddd;
          border-radius: 6px;
          margin-bottom: 0.75rem;
          padding: 0.5rem;
        }
        .vorschau-tabelle td {
          box-sizing: border-box;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 0.5rem;
          border: 0;
          border-bottom: 1px solid #eee;
          padding: 0.4rem 0;
          overflow-wrap: anywhere;
        }
        .vorschau-tabelle td:last-child {
          border-bottom: 0;
        }
        .vorschau-tabelle td::before {
          content: attr(data-label);
          flex: 0 0 40%;
          font-weight: 500;
        }
        .vorschau-tabelle input,
        .vorschau-tabelle select {
          box-sizing: border-box;
          max-width: 60%;
          min-width: 0;
          min-height: 44px;
          font-size: 16px;
        }
        .upload-bereich {
          padding: 1rem;
        }
        .upload-bereich button,
        mat-dialog-actions button {
          min-height: 44px;
        }
        mat-dialog-actions {
          flex-wrap: wrap;
        }
      }
    `,
  ],
})
export class LsfImportDialogComponent implements OnInit {
  readonly dialogRef = inject(MatDialogRef<LsfImportDialogComponent, string>);
  private readonly resultService = inject(ResultService);
  private readonly moduleService = inject(ModuleService);

  readonly schritt = signal<'upload' | 'pruefung' | 'vorschau' | 'speichern'>('upload');
  readonly allgemeinerFehler = signal('');
  readonly parseFehlerListe = signal<string[]>([]);
  readonly vorschauMeldung = signal('');
  readonly items = signal<ImportItem[]>([]);
  readonly laeuft = signal(false);

  private alleModule: ModuleDto[] = [];
  private bestehendeLeistungenMap = new Map<string, ResultResponse>();

  ngOnInit(): void {
    if (typeof window !== 'undefined') {
      (pdfjsLib as any).GlobalWorkerOptions.workerSrc = 'assets/pdf.worker.min.js';
    }
    this.moduleService.getModules().subscribe({
      next: (m) => (this.alleModule = m),
      error: () => {},
    });
    this.resultService.getResults().subscribe({
      next: (list) => {
        for (const l of list) {
          this.bestehendeLeistungenMap.set(l.moduleCode, l);
        }
      },
      error: () => {},
    });
  }

  abhaengigDateiWaehlen(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (input.files && input.files.length > 0) {
      this.dateiVerarbeiten(input.files[0]);
    }
  }

  dateiDroppen(event: DragEvent): void {
    event.preventDefault();
    if (event.dataTransfer?.files && event.dataTransfer.files.length > 0) {
      this.dateiVerarbeiten(event.dataTransfer.files[0]);
    }
  }

  async dateiVerarbeiten(file: File): Promise<void> {
    this.allgemeinerFehler.set('');
    this.parseFehlerListe.set([]);

    if (!file.name.toLowerCase().endsWith('.pdf') && file.type !== 'application/pdf') {
      this.allgemeinerFehler.set('Ungültige Datei: Es werden nur PDF-Dateien unterstützt.');
      return;
    }
    if (file.size === 0) {
      this.allgemeinerFehler.set('Die Datei ist leer (0 Byte).');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      this.allgemeinerFehler.set('Die Datei ist zu groß (maximal 5 MB).');
      return;
    }

    try {
      this.schritt.set('pruefung');
      this.laeuft.set(true);

      const arrayBuffer = await file.arrayBuffer();
      const uint8Array = new Uint8Array(arrayBuffer);

      const headerStr = new TextDecoder().decode(uint8Array.slice(0, 5));
      if (!headerStr.startsWith('%PDF-')) {
        this.allgemeinerFehler.set('Die Datei ist keine gültige PDF-Datei.');
        this.schritt.set('upload');
        this.laeuft.set(false);
        return;
      }

      const loadingTask = pdfjsLib.getDocument({ data: uint8Array });
      const pdfDoc = await loadingTask.promise;

      if (pdfDoc.numPages > 15) {
        this.allgemeinerFehler.set('Die PDF hat zu viele Seiten (maximal 15 Seiten erlaubt).');
        this.schritt.set('upload');
        this.laeuft.set(false);
        return;
      }

      let vollstaendigerText = '';
      for (let i = 1; i <= pdfDoc.numPages; i++) {
        const page = await pdfDoc.getPage(i);
        const textContent = await page.getTextContent();
        vollstaendigerText += textContent.items.map((item: any) => item.str).join(' ') + '\n';
      }

      const parsedItems = this.lsfTextParsen(vollstaendigerText);

      if (parsedItems.ergebnisse.length === 0 && parsedItems.fehler.length === 0) {
        this.allgemeinerFehler.set('In der PDF wurden keine LSF-Prüfungszeilen gefunden.');
        this.schritt.set('upload');
        this.laeuft.set(false);
        return;
      }

      this.parseFehlerListe.set(parsedItems.fehler);
      this.items.set(parsedItems.ergebnisse);

      const requestPayload = this.baueImportPayload(parsedItems.ergebnisse, true);

      this.resultService.importResults(requestPayload).subscribe({
        next: () => {
          this.laeuft.set(false);
          this.schritt.set('vorschau');
          this.vorschauMeldung.set('Vorschau erfolgreich generiert.');
        },
        error: () => {
          this.laeuft.set(false);
          this.schritt.set('vorschau');
          this.vorschauMeldung.set('Vorschau geladen (lokaler Modus).');
        },
      });
    } catch {
      this.laeuft.set(false);
      this.schritt.set('upload');
      this.allgemeinerFehler.set('Die PDF-Datei konnte nicht gelesen werden.');
    }
  }

  lsfTextParsen(text: string): { ergebnisse: ImportItem[]; fehler: string[] } {
    const ergebnisse: ImportItem[] = [];
    const fehler: string[] = [];
    const zeilen = text.split(/\r?\n/);
    const modulCodeRegex = /\b(B\d{2})\b/;
    const notenRegex = /\b([1-3][,\.][037]|4[,\.]0|5[,\.]0)\b/;

    for (const zeile of zeilen) {
      if (zeile.trim().length < 5) continue;
      const match = zeile.match(modulCodeRegex);
      if (!match) continue;
      const codeCandidate = match[1];
      const notenMatch = zeile.match(notenRegex);
      if (!/\b(?:BE|NB|bestanden)\b/i.test(zeile) && !notenMatch) continue;

      let status: 'BESTANDEN' | 'NICHT_BESTANDEN' | 'BELEGT' = 'BESTANDEN';
      if (/\bNB\b|\bnicht bestanden\b|5[,\.]0/i.test(zeile)) {
        status = 'NICHT_BESTANDEN';
      }

      let semester: string | null = null;
      const wsMatch = zeile.match(/\b(?:WiSe|WS)\s*(\d{4})(?:\/\d{2,4})?\b/i);
      const ssMatch = zeile.match(/\b(?:SoSe|SS)\s*(\d{4})\b/i);
      if (wsMatch) semester = `WS ${wsMatch[1]}`;
      else if (ssMatch) semester = `SS ${ssMatch[1]}`;
      else if (/\b(?:WiSe|WS|SoSe|SS)\b/i.test(zeile)) fehler.push(zeile);

      let grade: number | null = null;
      if (notenMatch) grade = parseFloat(notenMatch[1].replace(',', '.'));
      if (status === 'NICHT_BESTANDEN') grade = 5.0;

      const bestehend = this.bestehendeLeistungenMap.get(codeCandidate);
      let typ: 'CREATE' | 'UPDATE' = 'CREATE';
      let hinweis = 'Neu eintragen';
      if (bestehend) {
        typ = 'UPDATE';
        hinweis = 'Ändert bestehende Leistung';
      }

      ergebnisse.push({
        ausgewaehlt: true,
        moduleCode: codeCandidate,
        status,
        semester,
        grade,
        attempts: 1,
        typ,
        hinweis,
      });
    }

    return { ergebnisse, fehler };
  }

  hatAuswahl(): boolean {
    return this.items().some((item) => item.ausgewaehlt);
  }

  modulCodeGeaendert(index: number): void {
    const item = this.items()[index];
    if (item) {
      const code = item.moduleCode.trim();
      const bestehend = this.bestehendeLeistungenMap.get(code);
      if (bestehend) {
        item.typ = 'UPDATE';
        item.hinweis = 'Ändert bestehende Leistung';
      } else {
        item.typ = 'CREATE';
        item.hinweis = 'Neu eintragen';
      }
    }
  }

  zuruecksetzen(): void {
    this.schritt.set('upload');
    this.allgemeinerFehler.set('');
  }

  uebernehmen(): void {
    const ausgewaehlteItems = this.items().filter((i) => i.ausgewaehlt);
    if (ausgewaehlteItems.length === 0) return;

    this.schritt.set('speichern');
    this.laeuft.set(true);

    const requestPayload = this.baueImportPayload(ausgewaehlteItems, false);

    this.resultService.importResults(requestPayload).subscribe({
      next: () => {
        this.laeuft.set(false);
        this.dialogRef.close('gespeichert');
      },
      error: () => {
        this.laeuft.set(false);
        this.schritt.set('vorschau');
        this.allgemeinerFehler.set('Fehler beim Übernehmen der Leistungen.');
      },
    });
  }

  private baueImportPayload(items: ImportItem[], dryRun: boolean): ImportResultsRequest {
    return {
      dryRun,
      items: items.map((item) => {
        const noteText =
          item.grade !== null && item.grade !== undefined ? String(item.grade).trim() : '';
        return {
          moduleCode: item.moduleCode.trim(),
          status: item.status,
          semester: item.semester,
          grade: noteText !== '' ? Number(noteText.replace(',', '.')) : null,
          attempt: item.attempts,
          offerCode: null,
          courseCode: null,
          courseTitle: null,
        };
      }),
    };
  }
}

export interface ImportItem {
  ausgewaehlt: boolean;
  moduleCode: string;
  status: 'BESTANDEN' | 'NICHT_BESTANDEN' | 'BELEGT';
  semester: string | null;
  grade: number | null;
  attempts: number;
  typ: 'CREATE' | 'UPDATE';
  hinweis: string;
}
