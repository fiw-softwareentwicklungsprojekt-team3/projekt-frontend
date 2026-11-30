import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';                        
import { of } from 'rxjs';  
import { ModuleDto } from '../../core/services/module.service';
import { PlanResponse } from '../../core/services/plan.service';
import { ResultResponse } from '../../core/services/result.service';         
import { ResultDialogComponent } from '../results/result-dialog.component';  
import { PlanComponent } from './plan.component';

describe('PlanComponent', () => {
  let fixture: ComponentFixture<PlanComponent>;
  let component: PlanComponent;
  let httpMock: HttpTestingController;

  const leererPlan: PlanResponse = {
    startSemester: 'WS 2026',
    totalLp: 0,
    maxLpPerSemester: 30,
    semesters: [],
  };

  const modul = (code: string, term: ModuleDto['term']): ModuleDto => ({
    code,
    name: `Modul ${code}`,
    semester: 1,
    type: 'P',
    lp: 5,
    lectureHours: 2,
    exerciseHours: 2,
    term,
  });

  /** Beantwortet die drei Anfragen beim Start der Seite. */
  function startAnfragenBeantworten(plan: PlanResponse): void {
    httpMock.expectOne('/api/plan').flush(plan);
    httpMock.expectOne('/api/results').flush([]);
    httpMock.expectOne((r) => r.url === '/api/modules' && r.params.keys().length === 0).flush([]);
    fixture.detectChanges();
  }

  const text = () => (fixture.nativeElement as HTMLElement).textContent ?? '';

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [PlanComponent],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();

    httpMock = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(PlanComponent);
    component = fixture.componentInstance;
  });

  afterEach(() => {
    httpMock.verify();
  });

  // --- Tests aus #42 (Rawan), an die Spalten angepasst ---

  it('sollte während des Ladens einen Ladezustand anzeigen', () => {
    fixture.detectChanges();

    expect(text()).toContain('Studienplan wird geladen');

    startAnfragenBeantworten(leererPlan);
    expect(text()).not.toContain('Studienplan wird geladen');
  });

  it('sollte LP und SWS pro Semester anzeigen', () => {
    fixture.detectChanges();

    startAnfragenBeantworten({
      startSemester: 'WS 2026',
      totalLp: 30,
      maxLpPerSemester: 30,
      semesters: [
        {
          semester: 'WS 2026',
          lp: 30,
          sws: 26,
          lpLimitExceeded: false,
          entries: [
            {
              id: 1,
              moduleCode: 'B11',
              moduleName: 'Programmierung 1',
              lp: 6,
              recommendedSemester: 1,
              offerCode: null,
              offerName: null,
              courseCode: null,
              courseTitle: null,
              prerequisitesMet: true,
              violations: [],
            },
          ],
        },
      ],
    });

    const kopf = (fixture.nativeElement as HTMLElement).querySelector('.semester-header');
    expect(kopf?.textContent).toContain('WS 2026');
    expect(kopf?.textContent).toContain('30 LP');
    expect(kopf?.textContent).toContain('26 SWS');
    expect(text()).toContain('Gesamt: 30 LP');
  });

  it('sollte bei genau 30 LP keine Warnung anzeigen', () => {
    fixture.detectChanges();

    startAnfragenBeantworten({
      ...leererPlan,
      totalLp: 30,
      semesters: [{ semester: 'WS 2026', lp: 30, sws: 20, lpLimitExceeded: false, entries: [] }],
    });

    expect((fixture.nativeElement as HTMLElement).querySelector('.warnung')).toBeNull();
  });

  it('sollte bei 31 LP eine Warnung mit der Grenze anzeigen', () => {
    fixture.detectChanges();

    startAnfragenBeantworten({
      ...leererPlan,
      totalLp: 31,
      semesters: [{ semester: 'WS 2026', lp: 31, sws: 20, lpLimitExceeded: true, entries: [] }],
    });

    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('.warnung')).not.toBeNull();
    expect(element.querySelector('.semester-card.ueberlast')?.getAttribute('aria-label')).toBe(
      'WS 2026',
    );
    expect(text()).toContain('31 LP');
    expect(text()).toContain('Limit von 30 LP');
  });

  it('sollte einen leeren Plan anzeigen', () => {
    fixture.detectChanges();

    startAnfragenBeantworten(leererPlan);

    expect(text()).toContain('Noch keine Module eingeplant.');
    // Auch ein leerer Plan zeigt Spalten, damit Module eingeplant werden können
    expect(component.spaltenNamen()).toEqual(['WS 2026', 'SS 2027']);
  });

  it('sollte einen Backend-Fehler anzeigen', () => {
    fixture.detectChanges();

    httpMock
      .expectOne('/api/plan')
      .flush(
        { message: 'Der Studienplan konnte nicht geladen werden.' },
        { status: 500, statusText: 'Internal Server Error' },
      );
    // forkJoin hat sich nach dem Fehler abgemeldet; die übrigen Anfragen nur noch abräumen.
    httpMock.match('/api/results');
    httpMock.match((r) => r.url === '/api/modules');
    fixture.detectChanges();

    expect(text()).toContain('Der Studienplan konnte nicht geladen werden.');
  });

  // --- Neu in US-40 ---

  it('sollte Lücken füllen: eine Spalte pro Semester plus ein leeres', () => {
    fixture.detectChanges();

    startAnfragenBeantworten({
      ...leererPlan,
      totalLp: 11,
      semesters: [
        { semester: 'WS 2026', lp: 6, sws: 6, lpLimitExceeded: false, entries: [] },
        { semester: 'WS 2027', lp: 5, sws: 4, lpLimitExceeded: false, entries: [] },
      ],
    });

    expect(component.spaltenNamen()).toEqual(['WS 2026', 'SS 2027', 'WS 2027', 'SS 2028']);
    expect((fixture.nativeElement as HTMLElement).querySelectorAll('.semester-card').length).toBe(
      4,
    );
  });

  it('sollte nach dem Hinzufügen GET /api/plan neu laden', () => {
    fixture.detectChanges();
    startAnfragenBeantworten(leererPlan);

    component.formularOeffnen(component.spalten()[1]); // SS 2027
    httpMock
      .expectOne((r) => r.url === '/api/modules' && r.params.get('term') === 'SS')
      .flush([modul('B21', 'SS')]);
    component.modulGewaehlt('B21');
    httpMock.expectOne('/api/modules/B21').flush({ hasChoice: false, offers: [] });

    component.einplanen();
    const post = httpMock.expectOne('/api/plan/entries');
    expect(post.request.body.semester).toBe('SS 2027');
    post.flush({ id: 3 });

    httpMock.expectOne('/api/plan').flush(leererPlan);
  });

  it('sollte die message des Backends zeigen, wenn Hinzufügen abgelehnt wird', () => {
    fixture.detectChanges();
    startAnfragenBeantworten(leererPlan);

    component.formularOeffnen(component.spalten()[0]); // WS 2026
    httpMock
      .expectOne((r) => r.url === '/api/modules' && r.params.get('term') === 'WS')
      .flush([modul('B11', 'WS')]);
    component.modulGewaehlt('B11');
    httpMock.expectOne('/api/modules/B11').flush({ hasChoice: false, offers: [] });

    component.einplanen();
    httpMock
      .expectOne('/api/plan/entries')
      .flush(
        { message: 'Das Modul B11 ist bereits im Plan eingeplant.' },
        { status: 409, statusText: 'Conflict' },
      );
    fixture.detectChanges();

    expect(text()).toContain('Das Modul B11 ist bereits im Plan eingeplant.');
  });

    it('sollte den Lade-Spinner nicht durch die Antwort einer anderen Spalte beenden', () => {
    fixture.detectChanges();
    startAnfragenBeantworten(leererPlan);

    // WS-Spalte öffnen, Antwort kommt noch nicht
    component.formularOeffnen(component.spalten()[0]); // WS 2026
    const wsAnfrage = httpMock.expectOne(
      (r) => r.url === '/api/modules' && r.params.get('term') === 'WS',
    );

    // schnell zur SS-Spalte wechseln
    component.formularOeffnen(component.spalten()[1]); // SS 2027
    const ssAnfrage = httpMock.expectOne(
      (r) => r.url === '/api/modules' && r.params.get('term') === 'SS',
    );

    // die alte WS-Antwort kommt zuerst: SS lädt weiterhin
    wsAnfrage.flush([modul('B11', 'WS')]);
    fixture.detectChanges();
    expect(text()).toContain('Module werden geladen');

    // erst die SS-Antwort beendet den Spinner
    ssAnfrage.flush([modul('B21', 'SS')]);
    fixture.detectChanges();
    expect(text()).not.toContain('Module werden geladen');
  });

  // --- Leistung eintragen und bearbeiten (US-57) ---

  /** Plan mit einem Modul, damit eine Modulkarte mit dem Button sichtbar ist. */
  const planMitModul: PlanResponse = {
    ...leererPlan,
    totalLp: 6,
    semesters: [
      {
        semester: 'WS 2026',
        lp: 6,
        sws: 4,
        lpLimitExceeded: false,
        entries: [
          {
            id: 1,
            moduleCode: 'B11',
            moduleName: 'Programmierung 1',
            lp: 6,
            recommendedSemester: 1,
            offerCode: null,
            offerName: null,
            courseCode: null,
            courseTitle: null,
            prerequisitesMet: true,
            violations: [],
          },
        ],
      },
    ],
  };

  /** Bestehende Leistung zum Modul B11 für den Fall „bearbeiten“. */
  const bestehendeLeistung: ResultResponse = {
    moduleCode: 'B11',
    status: 'NICHT_BESTANDEN',
    semester: 'WS 2026',
    grade: 5.0,
    attempts: 1,
    offerCode: null,
    courseCode: null,
    courseTitle: null,
  };

  const leistungKnopf = () =>
    (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('.leistung');

  it('sollte „Leistung eintragen“ mit dem Modul im Dialog öffnen und danach Plan und Leistungen neu laden', () => {
    // Der Dialog wird durch einen Ersatz ersetzt, der sofort mit „gespeichert“ schließt.
    const oeffnen = vi
      .spyOn(TestBed.inject(MatDialog), 'open')
      .mockReturnValue({ afterClosed: () => of('gespeichert') } as never);
    fixture.detectChanges();
    startAnfragenBeantworten(planMitModul);
    expect(leistungKnopf()?.textContent).toContain('Leistung eintragen');

    leistungKnopf()?.click();

    expect(oeffnen).toHaveBeenCalledWith(
      ResultDialogComponent,
      expect.objectContaining({ data: { moduleCode: 'B11', bestehend: null } }),
    );
    // Nach dem Speichern lädt die Seite Plan und Leistungen neu.
    startAnfragenBeantworten(planMitModul);
  });

  it('sollte „Leistung bearbeiten“ mit der bestehenden Leistung im Dialog öffnen', () => {
    // Dieser Dialog schließt ohne Ergebnis, die Seite darf danach nicht neu laden.
    const oeffnen = vi
      .spyOn(TestBed.inject(MatDialog), 'open')
      .mockReturnValue({ afterClosed: () => of(undefined) } as never);
    fixture.detectChanges();
    httpMock.expectOne('/api/plan').flush(planMitModul);
    httpMock.expectOne('/api/results').flush([bestehendeLeistung]);
    httpMock.expectOne((r) => r.url === '/api/modules' && r.params.keys().length === 0).flush([]);
    fixture.detectChanges();
    expect(leistungKnopf()?.textContent).toContain('Leistung bearbeiten');

    leistungKnopf()?.click();

    expect(oeffnen).toHaveBeenCalledWith(
      ResultDialogComponent,
      expect.objectContaining({ data: { moduleCode: 'B11', bestehend: bestehendeLeistung } }),
    );
    // Abbrechen im Dialog lädt nicht neu (afterEach prüft, dass keine Anfrage offen ist).
  });
});