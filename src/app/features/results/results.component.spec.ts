import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { of } from 'rxjs';
import { OpenModuleDto, ProgressResponse } from '../../core/services/progress.service';
import { ResultResponse } from '../../core/services/result.service';
import { ResultDialogComponent } from './result-dialog.component';

import { leistungenSortieren, ResultsComponent } from './results.component';

import { LsfImportDialogComponent } from './lsf-import-dialog.component';
import { ResultsComponent } from './results.component';

/**
 * Tests für die Seite „Meine Leistungen“ (US-57): Anzeige, Zustände und das Öffnen des Dialogs
 * mit anschließendem Neuladen von Liste und Fortschritt (US-59). Die Formularlogik ist im
 * Dialog-Test abgedeckt, die Fortschrittsanzeige im Test der ProgressSummaryComponent.
 */
describe('ResultsComponent', () => {
  let fixture: ComponentFixture<ResultsComponent>;
  let component: ResultsComponent;
  let httpMock: HttpTestingController;
  let dialogOeffnen: ReturnType<typeof vi.fn>;

  const bestanden: ResultResponse = {
    moduleCode: 'B11',
    status: 'BESTANDEN',
    semester: 'WS 2026',
    grade: 2.3,
    attempts: 1,
    offerCode: null,
    courseCode: null,
    courseTitle: null,
  };
  /** Anerkannte Leistung ohne Semester, mit AWE-Kurs. */
  const awe: ResultResponse = {
    moduleCode: 'B63',
    status: 'BELEGT',
    semester: null,
    grade: null,
    attempts: 1,
    offerCode: null,
    courseCode: 'AWE-123',
    courseTitle: 'Rhetorik',
  };

  const fortschritt = (earnedLp: number): ProgressResponse => ({
    earnedLp,
    totalLp: 180,
    progressPercent: Math.round((earnedLp / 180) * 1000) / 10,
    averageGrade: null,
    finalGradeAverage: null,
    finalGrade: null,
    bachelorThesisEligible: false,
    bachelorThesisNeedsApproval: false,
    openModules: [],
  });

  /** Beantwortet die drei Anfragen beim Laden der Seite (Fortschritt, Leistungen, Module). */
  function ladenBeantworten(results: ResultResponse[], earnedLp = 0): void {
    httpMock.expectOne('/api/progress').flush(fortschritt(earnedLp));
    httpMock.expectOne('/api/results').flush(results);
    httpMock.expectOne('/api/modules').flush([{ code: 'B11', name: 'Programmierung 1', lp: 6 }]);
    fixture.detectChanges();
  }

  const text = () => (fixture.nativeElement as HTMLElement).textContent ?? '';

  /** Richtet den Dialog-Ersatz ein; er liefert das Ergebnis, mit dem der Dialog angeblich schließt. */
  function mitDialogErgebnis(ergebnis: 'gespeichert' | 'geloescht' | undefined): void {
    dialogOeffnen = vi.fn().mockReturnValue({ afterClosed: () => of(ergebnis) });
    TestBed.configureTestingModule({
      imports: [ResultsComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: MatDialog, useValue: { open: dialogOeffnen } },
      ],
    });
    httpMock = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(ResultsComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  // Schlägt fehl, wenn eine Anfrage offen geblieben ist oder unerwartet gesendet wurde.
  afterEach(() => httpMock.verify());

  it('sollte während des Ladens einen Ladezustand anzeigen', () => {
    mitDialogErgebnis(undefined);

    expect(text()).toContain('Leistungen werden geladen');
    ladenBeantworten([bestanden]);
    expect(text()).not.toContain('Leistungen werden geladen');
  });

  it('sollte Code, Name, LP, Status und „Semester · Note · Versuch“ anzeigen', () => {
    mitDialogErgebnis(undefined);
    ladenBeantworten([bestanden]);

    const karte = (fixture.nativeElement as HTMLElement).querySelector('.karte')!;
    expect(karte.querySelector('.titel')?.textContent).toContain('B11 Programmierung 1');
    expect(karte.querySelector('.lp')?.textContent?.trim()).toBe('6 LP');
    expect(karte.querySelector('.status')?.textContent).toContain('Bestanden');
    expect(karte.querySelector('.angaben')?.textContent).toContain('WS 2026 · Note 2,3 · 1. Versuch');
    expect(karte.querySelector('.bearbeiten')?.getAttribute('aria-label')).toBe(
      'Leistung B11 bearbeiten',
    );
  });

  it('sollte den Status in den Statusfarben der Design-Regeln kennzeichnen', () => {
    mitDialogErgebnis(undefined);
    ladenBeantworten([bestanden, awe, { ...bestanden, moduleCode: 'B12', status: 'NICHT_BESTANDEN', grade: 5.0 }]);

    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('.status--BESTANDEN')).toBeTruthy();
    expect(element.querySelector('.status--BELEGT')).toBeTruthy();
    expect(element.querySelector('.status--NICHT_BESTANDEN')).toBeTruthy();
  });

  it('sollte bei Leistungen ohne Planeintrag AWE-Kurs und fehlendes Semester anzeigen', () => {
    mitDialogErgebnis(undefined);
    ladenBeantworten([awe]);

    expect(text()).toContain('AWE-Kurs: AWE-123 – Rhetorik');
    expect(text()).toContain('ohne Semester · 1. Versuch');
  });

  it('sollte bei leerem Leistungsstand genau einen Hinweis mit Knopf zeigen', () => {
    mitDialogErgebnis(undefined);
    ladenBeantworten([]);

    expect(text().match(/noch keine Leistungen eingetragen/gi)?.length).toBe(1);
    (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('.erste-eintragen')?.click();
    expect(dialogOeffnen).toHaveBeenCalledWith(
      ResultDialogComponent,
      expect.objectContaining({ data: { moduleCode: null, bestehend: null, eingetragen: [] } }),
    );
  });

  it('sollte Leistungen nach Semester sortieren, neuestes zuerst, ohne Semester am Ende', () => {
    expect(
      leistungenSortieren([
        awe,
        { ...bestanden, moduleCode: 'B13', semester: 'WS 2026' },
        { ...bestanden, moduleCode: 'B21', semester: 'SS 2027' },
        bestanden,
      ]).map((l) => l.moduleCode),
    ).toEqual(['B21', 'B11', 'B13', 'B63']);
  });

  it('sollte alte belegte Leistungen in derselben Liste zeigen (keine eigene Gruppe)', () => {
    mitDialogErgebnis(undefined);
    ladenBeantworten([awe, bestanden]);

    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelectorAll('ul.liste').length).toBe(1);
    expect(Array.from(element.querySelectorAll('.karte strong')).map((e) => e.textContent)).toEqual([
      'B11',
      'B63',
    ]);
  });

  it('sollte bei „Leistung eintragen“ die Module mit bestehender Leistung übergeben', () => {
    mitDialogErgebnis(undefined);
    ladenBeantworten([bestanden, awe]);

    (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('.eintragen')?.click();

    expect(dialogOeffnen).toHaveBeenCalledWith(
      ResultDialogComponent,
      expect.objectContaining({
        data: { moduleCode: null, bestehend: null, eingetragen: ['B11', 'B63'] },
      }),
    );
  });

  it('sollte aus der Übersicht den Dialog mit dem Modul öffnen', () => {
    mitDialogErgebnis(undefined);
    ladenBeantworten([]);
    const offen: OpenModuleDto = {
      moduleCode: 'B34',
      moduleName: 'Softwareentwicklungsprojekt',
      recommendedSemester: 3,
      lp: 10,
      resultStatus: null,
      locked: false,
      lockReasons: [],
    };

    component.modulEintragen(offen);
    expect(dialogOeffnen).toHaveBeenLastCalledWith(
      ResultDialogComponent,
      expect.objectContaining({ data: { moduleCode: 'B34', bestehend: null } }),
    );
  });

  it('sollte bei einem Fehler die Meldung des Backends anzeigen', () => {
    mitDialogErgebnis(undefined);
    // Erst die Modulliste beantworten: Ein Fehler bei den Leistungen bricht die zweite Anfrage ab.
    httpMock.expectOne('/api/modules').flush([]);
    httpMock.expectOne('/api/results').flush({ message: 'Nicht erlaubt.' }, { status: 403, statusText: 'Forbidden' });
    httpMock.expectOne('/api/progress').flush(fortschritt(0));
    fixture.detectChanges();

    expect(text()).toContain('Nicht erlaubt.');
    // Ein Fehler bei den Leistungen blockiert die Fortschritts-Übersicht nicht.
    expect(text()).toContain('0 von 180 LP');
  });

  it('sollte die Fortschritts-Übersicht oben anzeigen und bei Fehler die Liste weiter zeigen', () => {
    mitDialogErgebnis(undefined);
    httpMock.expectOne('/api/progress').error(new ProgressEvent('error'), { status: 0 });
    httpMock.expectOne('/api/results').flush([bestanden]);
    httpMock.expectOne('/api/modules').flush([]);
    fixture.detectChanges();

    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('app-progress-summary')).toBeTruthy();
    expect(text()).toContain('Der Server ist gerade nicht erreichbar');
    expect(text()).toContain('B11');
  });

  it('sollte „Leistung eintragen“ mit leerem Dialog und nach dem Speichern neu laden', () => {
    mitDialogErgebnis('gespeichert');
    ladenBeantworten([]);

    (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('.eintragen')?.click();

    // Der Dialog wird ohne Modul und ohne Leistung geöffnet (Modulauswahl im Dialog).
    expect(dialogOeffnen).toHaveBeenCalledWith(
      ResultDialogComponent,
      expect.objectContaining({ data: { moduleCode: null, bestehend: null, eingetragen: [] } }),
    );
    // Nach dem Ergebnis „gespeichert“ (PUT) werden Liste und Fortschritt neu geladen.
    ladenBeantworten([bestanden], 6);
    expect(text()).toContain('B11');
    expect(text()).toContain('6 von 180 LP');
  });

  it('sollte „Bearbeiten“ mit der bestehenden Leistung öffnen und nach dem Löschen neu laden', () => {
    mitDialogErgebnis('geloescht');
    ladenBeantworten([bestanden], 6);
    expect(text()).toContain('6 von 180 LP');

    (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('.bearbeiten')?.click();

    expect(dialogOeffnen).toHaveBeenCalledWith(
      ResultDialogComponent,
      expect.objectContaining({ data: { moduleCode: 'B11', bestehend: bestanden } }),
    );
    // Nach dem Ergebnis „geloescht“ (DELETE) werden Liste und Fortschritt neu geladen.
    ladenBeantworten([]);
    expect(text()).toContain('Du hast noch keine Leistungen eingetragen');
    expect(text()).toContain('0 von 180 LP');
  });

  it('sollte nach Abbrechen im Dialog nicht neu laden', () => {
    mitDialogErgebnis(undefined);
    ladenBeantworten([bestanden]);

    component.bearbeiten(bestanden);

    // Ohne Ergebnis aus dem Dialog darf keine neue Anfrage folgen.
    httpMock.expectNone('/api/results');
    httpMock.expectNone('/api/progress');
  });

  it('sollte „LSF-PDF importieren“ öffnen und nach „gespeichert“ Liste und Fortschritt neu laden', () => {
    mitDialogErgebnis('gespeichert');
    ladenBeantworten([]);

    (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('.import')?.click();

    expect(dialogOeffnen).toHaveBeenCalledWith(
      LsfImportDialogComponent,
      expect.objectContaining({ width: '700px', maxWidth: '95vw' }),
    );
    ladenBeantworten([bestanden], 6);
    expect(text()).toContain('B11');
    expect(text()).toContain('6 von 180 LP');
  });
});
