import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialogRef } from '@angular/material/dialog';
import { LsfImportDialogComponent } from './lsf-import-dialog.component';

/**
 * Tests für den LSF-PDF-Import-Dialog (US-86):
 * Dateivalidierung, Text-Parsing (inkl. Bestehend-Erkennung) und Übernahme via POST /api/results/import.
 */
describe('LsfImportDialogComponent', () => {
  let fixture: ComponentFixture<LsfImportDialogComponent>;
  let component: LsfImportDialogComponent;
  let httpMock: HttpTestingController;
  let closeSpy: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    closeSpy = vi.fn();
    TestBed.configureTestingModule({
      imports: [LsfImportDialogComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: MatDialogRef, useValue: { close: closeSpy } },
      ],
    });

    httpMock = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(LsfImportDialogComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();

    httpMock.expectOne('/api/modules').flush([
      {
        code: 'B11',
        name: 'Programmierung 1',
        semester: 1,
        type: 'P',
        lp: 6,
        lectureHours: 2,
        exerciseHours: 2,
        term: 'WS',
      },
    ]);
    httpMock.expectOne('/api/results').flush([
      {
        moduleCode: 'B12',
        status: 'BELEGT',
        semester: 'WS 2024',
        grade: null,
        attempts: 1,
        offerCode: null,
        courseCode: null,
        courseTitle: null,
      },
    ]);
  });

  afterEach(() => httpMock.verify());

  it('sollte ungültige Dateitypen, leere Dateien und Dateien über 5 MB ablehnen', async () => {
    const textFile = new File(['abc'], 'notizen.txt', { type: 'text/plain' });
    await component.dateiVerarbeiten(textFile);
    expect(component.allgemeinerFehler()).toContain('nur PDF-Dateien');

    const emptyPdf = new File([], 'leer.pdf', { type: 'application/pdf' });
    await component.dateiVerarbeiten(emptyPdf);
    expect(component.allgemeinerFehler()).toContain('leer');

    const bigPdf = new File([new Uint8Array(5 * 1024 * 1024 + 1)], 'gross.pdf', {
      type: 'application/pdf',
    });
    await component.dateiVerarbeiten(bigPdf);
    expect(component.allgemeinerFehler()).toContain('maximal 5 MB');
  });

  it('sollte Dateien ohne %PDF-Header ablehnen', async () => {
    const fakePdf = new File(['KEIN-PDF-INHALT'], 'fake.pdf', { type: 'application/pdf' });
    await component.dateiVerarbeiten(fakePdf);
    expect(component.allgemeinerFehler()).toContain('keine gültige PDF-Datei');
    expect(component.schritt()).toBe('upload');
  });

  it('sollte LSF-Zeilen korrekt parsen und bestehende Leistungen als UPDATE markieren', () => {
    const text = [
      'B11 Programmierung 1 WiSe 2024/25 1,7 BE',
      'B12 Mathematik 1 SoSe 2025 5,0 NB',
      'Unbekannte Kopfzeile ohne Leistungen',
    ].join('\n');

    const parsed = component.lsfTextParsen(text);

    expect(parsed.ergebnisse).toHaveLength(2);
    expect(parsed.ergebnisse[0]).toMatchObject({
      moduleCode: 'B11',
      status: 'BESTANDEN',
      semester: 'WS 2024',
      grade: 1.7,
      typ: 'CREATE',
    });
    expect(parsed.ergebnisse[1]).toMatchObject({
      moduleCode: 'B12',
      status: 'NICHT_BESTANDEN',
      semester: 'SS 2025',
      grade: 5.0,
      typ: 'UPDATE',
    });
  });

  it('sollte bei Text ohne Prüfungszeilen keine fiktiven Module erfinden', () => {
    const parsed = component.lsfTextParsen('Dies ist ein beliebiger Text ohne LSF-Daten.');
    expect(parsed.ergebnisse).toHaveLength(0);
  });

  it('sollte nur Modulcodes im Format B plus zwei Ziffern erkennen', () => {
    const parsed = component.lsfTextParsen([
      'HTW 2025 BE Allgemeine Hinweise',
      'B12 LEBEN 2025 ohne Status',
      'B11 Programmierung 1 WiSe 2024/25 1,7 BE',
    ].join('\n'));

    expect(parsed.ergebnisse).toHaveLength(1);
    expect(parsed.ergebnisse[0].moduleCode).toBe('B11');
  });

  it('sollte bei einem Semester ohne Jahr keinen Jahrgang erfinden und die Zeile melden', () => {
    const zeile = 'B11 Programmierung 1 WiSe 1,7 BE';
    const parsed = component.lsfTextParsen(zeile);

    expect(parsed.ergebnisse[0].semester).toBeNull();
    expect(parsed.fehler).toEqual([zeile]);
  });

  it('sollte ausgewählte Leistungen mit moduleCode und dryRun=false importieren und schließen', () => {
    component.items.set([
      {
        ausgewaehlt: true,
        moduleCode: 'B11',
        status: 'BESTANDEN',
        semester: 'WS 2024',
        grade: 1.7,
        attempts: 1,
        typ: 'CREATE',
        hinweis: 'Neu eintragen',
      },
      {
        ausgewaehlt: false,
        moduleCode: 'B12',
        status: 'BELEGT',
        semester: 'SS 2025',
        grade: null,
        attempts: 1,
        typ: 'UPDATE',
        hinweis: 'Ändert bestehende Leistung',
      },
    ]);
    component.schritt.set('vorschau');

    component.uebernehmen();

    const req = httpMock.expectOne('/api/results/import');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({
      dryRun: false,
      results: [
        {
          moduleCode: 'B11',
          status: 'BESTANDEN',
          semester: 'WS 2024',
          grade: 1.7,
          attempt: 1,
          offerCode: null,
          courseCode: null,
          courseTitle: null,
        },
      ],
    });
    req.flush({});

    expect(closeSpy).toHaveBeenCalledWith('gespeichert');
  });

  it('sollte bei Import-Fehler in der Vorschau bleiben und eine Fehlermeldung anzeigen', () => {
    component.items.set([
      {
        ausgewaehlt: true,
        moduleCode: 'B11',
        status: 'BESTANDEN',
        semester: 'WS 2024',
        grade: 2.0,
        attempts: 1,
        typ: 'CREATE',
        hinweis: 'Neu eintragen',
      },
    ]);
    component.schritt.set('vorschau');

    component.uebernehmen();

    const req = httpMock.expectOne('/api/results/import');
    req.error(new ProgressEvent('error'), { status: 500 });

    expect(component.schritt()).toBe('vorschau');
    expect(component.allgemeinerFehler()).toContain('Fehler beim Übernehmen');
    expect(closeSpy).not.toHaveBeenCalled();
  });
});
