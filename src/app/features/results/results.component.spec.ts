import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { BreakpointObserver, BreakpointState } from '@angular/cdk/layout';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { BehaviorSubject, of } from 'rxjs';
import { APP_BREAKPOINTS } from '../../core/layout/breakpoints';
import { ProgressResponse } from '../../core/services/progress.service';
import { ResultResponse } from '../../core/services/result.service';
import { ResultDialogComponent } from './result-dialog.component';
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
  let breakpointSubject: BehaviorSubject<BreakpointState>;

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
    bachelorThesisEligible: false,
    bachelorThesisNeedsApproval: false,
    openModules: [],
  });

  /** Beantwortet die drei Anfragen beim Laden der Seite (Fortschritt, Leistungen, Module). */
  function ladenBeantworten(results: ResultResponse[], earnedLp = 0): void {
    httpMock.expectOne('/api/progress').flush(fortschritt(earnedLp));
    httpMock.expectOne('/api/results').flush(results);
    httpMock.expectOne('/api/modules').flush([{ code: 'B11', name: 'Programmierung 1' }]);
    fixture.detectChanges();
  }

  const text = () => (fixture.nativeElement as HTMLElement).textContent ?? '';

  /** Richtet den Dialog-Ersatz ein; er liefert das Ergebnis, mit dem der Dialog angeblich schließt. */
  function mitDialogErgebnis(ergebnis: 'gespeichert' | 'geloescht' | undefined): void {
    breakpointSubject = new BehaviorSubject<BreakpointState>({
      matches: false,
      breakpoints: {},
    });
    dialogOeffnen = vi.fn().mockReturnValue({ afterClosed: () => of(ergebnis) });
    TestBed.configureTestingModule({
      imports: [ResultsComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: BreakpointObserver,
          useValue: { observe: () => breakpointSubject.asObservable() },
        },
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

  it('sollte Status, Note, Semester, Versuch und Modulname anzeigen', () => {
    mitDialogErgebnis(undefined);
    ladenBeantworten([bestanden]);

    expect(text()).toContain('B11');
    expect(text()).toContain('Programmierung 1');
    expect(text()).toContain('Bestanden');
    expect(text()).toContain('Note: 2,3');
    expect(text()).toContain('Semester: WS 2026');
    expect(text()).toContain('Versuch: 1');
  });

  it('sollte bei schmaler Breite auf einspaltige Leistungskarten wechseln', () => {
    mitDialogErgebnis(undefined);
    ladenBeantworten([bestanden, awe]);

    const element = fixture.nativeElement as HTMLElement;
    const liste = element.querySelector('.liste') as HTMLElement;
    expect(liste.classList).not.toContain('liste--mobil');

    breakpointSubject.next({
      matches: true,
      breakpoints: { [APP_BREAKPOINTS.mobile]: true },
    });
    fixture.detectChanges();

    expect(liste.classList).toContain('liste--mobil');
    expect(element.querySelectorAll('.karte').length).toBe(2);
    expect(text()).toContain('AWE-Kurs: AWE-123 – Rhetorik');

    breakpointSubject.next({ matches: false, breakpoints: {} });
    fixture.detectChanges();
    expect(liste.classList).not.toContain('liste--mobil');
  });

  it('sollte den Status in den Statusfarben der Design-Regeln kennzeichnen', () => {
    mitDialogErgebnis(undefined);
    ladenBeantworten([
      bestanden,
      awe,
      { ...bestanden, moduleCode: 'B12', status: 'NICHT_BESTANDEN', grade: 5.0 },
    ]);

    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('.status--BESTANDEN')).toBeTruthy();
    expect(element.querySelector('.status--BELEGT')).toBeTruthy();
    expect(element.querySelector('.status--NICHT_BESTANDEN')).toBeTruthy();
  });

  it('sollte bei Leistungen ohne Planeintrag AWE-Kurs und fehlendes Semester anzeigen', () => {
    mitDialogErgebnis(undefined);
    ladenBeantworten([awe]);

    expect(text()).toContain('AWE-Kurs: AWE-123 – Rhetorik');
    expect(text()).toContain('Semester: –');
  });

  it('sollte bei leerem Leistungsstand einen Hinweis anzeigen, auch in der Übersicht', () => {
    mitDialogErgebnis(undefined);
    ladenBeantworten([]);

    expect(text()).toContain('Noch keine Leistungen eingetragen');
    expect(text()).toContain('Du hast noch keine Leistungen eingetragen');
  });

  it('sollte bei einem Fehler die Meldung des Backends anzeigen', () => {
    mitDialogErgebnis(undefined);
    // Erst die Modulliste beantworten: Ein Fehler bei den Leistungen bricht die zweite Anfrage ab.
    httpMock.expectOne('/api/modules').flush([]);
    httpMock
      .expectOne('/api/results')
      .flush({ message: 'Nicht erlaubt.' }, { status: 403, statusText: 'Forbidden' });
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
      expect.objectContaining({
        data: { moduleCode: null, bestehend: null },
        maxWidth: '100vw',
        maxHeight: '100dvh',
      }),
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
      expect.objectContaining({
        data: { moduleCode: 'B11', bestehend: bestanden },
        maxWidth: '100vw',
        maxHeight: '100dvh',
      }),
    );
    // Nach dem Ergebnis „geloescht“ (DELETE) werden Liste und Fortschritt neu geladen.
    ladenBeantworten([]);
    expect(text()).toContain('Noch keine Leistungen eingetragen');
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
      expect.objectContaining({
        width: '700px',
        maxWidth: '100vw',
        maxHeight: '100dvh',
      }),
    );
    ladenBeantworten([bestanden], 6);
    expect(text()).toContain('B11');
    expect(text()).toContain('6 von 180 LP');
  });
});
