 feature/US-60-plan-kapazitaetspruefung
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { PlanResponse } from '../../core/services/plan.service';

import { CdkDrag, CdkDragDrop, CdkDropList } from '@angular/cdk/drag-drop';
import { BreakpointObserver, BreakpointState } from '@angular/cdk/layout';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { By } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { BehaviorSubject, of } from 'rxjs';
import { vi } from 'vitest';
import { APP_BREAKPOINTS } from '../../core/layout/breakpoints';
import { ModuleDto } from '../../core/services/module.service';
import { PlanEntryDto, PlanResponse } from '../../core/services/plan.service';
import { ResultResponse } from '../../core/services/result.service';
import { ResultDialogComponent } from '../results/result-dialog.component';
import { PlanComponent } from './plan.component';

describe('PlanComponent', () => {
  let fixture: ComponentFixture<PlanComponent>;
 feature/US-60-plan-kapazitaetspruefung
  let httpMock: HttpTestingController;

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
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    }).compileComponents();

    httpMock = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(PlanComponent);
 feature/US-60-plan-kapazitaetspruefung

    component = fixture.componentInstance;
  });

  afterEach(() => {
    httpMock.verify();
  });

 feature/US-60-plan-kapazitaetspruefung
  it('sollte während des Ladens einen Ladezustand anzeigen', () => {
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      'Studienplan wird geladen',
    );

    httpMock.expectOne('/api/plan').flush({
      startSemester: 'WS 2026',
      totalLp: 0,
      maxLpPerSemester: 30,
      semesters: [],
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

 feature/US-60-plan-kapazitaetspruefung
    const plan: PlanResponse = {
      startSemester: 'WS 2026',
      totalLp: 30,
      maxLpPerSemester: 30,
      semesters: [{
        semester: 'WS 2026',
        lp: 30,
        sws: 26,
        lpLimitExceeded: false,
        entries: [{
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
        }],
      }],
    };

    httpMock.expectOne('/api/plan').flush(plan);
    fixture.detectChanges();

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('WS 2026');
    expect(text).toContain('30');
    expect(text).toContain('LP');
    expect(text).toContain('26');
    expect(text).toContain('SWS');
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

 feature/US-60-plan-kapazitaetspruefung
    httpMock.expectOne('/api/plan').flush({
      startSemester: 'WS 2026',
      totalLp: 30,
      maxLpPerSemester: 30,
      semesters: [{
        semester: 'WS 2026',
        lp: 30,
        sws: 20,
        lpLimitExceeded: false,
        entries: [],
      }],
    });
    fixture.detectChanges();

    startAnfragenBeantworten({
      ...leererPlan,
      totalLp: 30,
      semesters: [{ semester: 'WS 2026', lp: 30, sws: 20, lpLimitExceeded: false, entries: [] }],
    });

    expect((fixture.nativeElement as HTMLElement).querySelector('.warnung')).toBeNull();
  });

 feature/US-60-plan-kapazitaetspruefung
  it('sollte bei 31 LP eine Warnung anzeigen', () => {
    fixture.detectChanges();

    httpMock.expectOne('/api/plan').flush({
      startSemester: 'WS 2026',
      totalLp: 31,
      maxLpPerSemester: 30,
      semesters: [{
        semester: 'WS 2026',
        lp: 31,
        sws: 20,
        lpLimitExceeded: true,
        entries: [],
      }],
    });
    fixture.detectChanges();

    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('.warnung')).not.toBeNull();
    expect(element.textContent).toContain('31 LP');
    expect(element.textContent).toContain('Limit von 30 LP');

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
    expect(text()).toContain('Grenze von 30 LP');
    expect((element.querySelector('.warnung a') as HTMLAnchorElement).getAttribute('href'))
      .toBe('/profile');
  });

  it('sollte einen leeren Plan anzeigen', () => {
    fixture.detectChanges();

 feature/US-60-plan-kapazitaetspruefung
    httpMock.expectOne('/api/plan').flush({
      startSemester: 'WS 2026',
      totalLp: 0,
      maxLpPerSemester: 30,
      semesters: [],
    });
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      'Noch keine Module eingeplant.',
    );
  });

  it('sollte einen Backend-Fehler anzeigen', () => {
    fixture.detectChanges();

    httpMock.expectOne('/api/plan').flush(
      { message: 'Der Studienplan konnte nicht geladen werden.' },
      { status: 500, statusText: 'Internal Server Error' },
    );
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      'Der Studienplan konnte nicht geladen werden.',
    );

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

describe('PlanComponent – Drag-and-Drop (US-64)', () => {
  let fixture: ComponentFixture<PlanComponent>;
  let component: PlanComponent;
  let httpMock: HttpTestingController;
  let breakpointSubject: BehaviorSubject<BreakpointState>;
  let observeSpy: ReturnType<typeof vi.fn>;

  const eintragB11: PlanEntryDto = {
    id: 10,
    moduleCode: 'B11',
    moduleName: 'Programmierung 1',
    lp: 6,
    recommendedSemester: 1,
    offerCode: 'O1',
    offerName: 'Gruppe 1',
    courseCode: null,
    courseTitle: null,
    prerequisitesMet: true,
    violations: [],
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

  const beispielPlan: PlanResponse = {
    startSemester: 'WS 2026',
    totalLp: 6,
    maxLpPerSemester: 30,
    semesters: [
      {
        semester: 'WS 2026',
        lp: 6,
        sws: 4,
        lpLimitExceeded: false,
        entries: [eintragB11],
      },
      {
        semester: 'WS 2027',
        lp: 0,
        sws: 0,
        lpLimitExceeded: false,
        entries: [],
      },
    ],
  };

  function startAnfragenBeantworten(
    plan: PlanResponse,
    katalog: ModuleDto[] = [modul('B11', 'WS'), modul('B21', 'SS'), modul('B31', 'BEIDE')],
  ): void {
    httpMock.expectOne('/api/plan').flush(plan);
    httpMock.expectOne('/api/results').flush([]);
    httpMock
      .expectOne((r) => r.url === '/api/modules' && r.params.keys().length === 0)
      .flush(katalog);
    fixture.detectChanges();
  }

  function dropListen(): CdkDropList<string>[] {
    return fixture.debugElement
      .queryAll(By.directive(CdkDropList))
      .map((de) => de.injector.get(CdkDropList) as CdkDropList<string>);
  }

  function dragElemente(): CdkDrag<PlanEntryDto>[] {
    return fixture.debugElement
      .queryAll(By.directive(CdkDrag))
      .map((de) => de.injector.get(CdkDrag) as CdkDrag<PlanEntryDto>);
  }

  beforeEach(async () => {
    breakpointSubject = new BehaviorSubject<BreakpointState>({
      matches: false,
      breakpoints: {},
    });
    observeSpy = vi.fn().mockReturnValue(breakpointSubject.asObservable());

    await TestBed.configureTestingModule({
      imports: [PlanComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: BreakpointObserver,
          useValue: { observe: observeSpy },
        },
      ],
    }).compileComponents();

    httpMock = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(PlanComponent);
    component = fixture.componentInstance;
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('sollte beim Drop in eine andere Spalte PUT /api/plan/entries/{id} senden und den Plan neu laden', () => {
    fixture.detectChanges();
    startAnfragenBeantworten(beispielPlan);

    const listen = dropListen();
    const quellListe = listen.find((l) => l.data === 'WS 2026')!;
    const zielListe = listen.find((l) => l.data === 'WS 2027')!;
    const drag = dragElemente()[0];

    zielListe.dropped.emit({
      previousIndex: 0,
      currentIndex: 0,
      item: drag,
      container: zielListe,
      previousContainer: quellListe,
      isPointerOverContainer: true,
      distance: { x: 300, y: 0 },
      dropPoint: { x: 400, y: 100 },
      event: new MouseEvent('mouseup'),
    } as CdkDragDrop<string, string, PlanEntryDto>);

    const put = httpMock.expectOne({ method: 'PUT', url: '/api/plan/entries/10' });
    expect(put.request.body).toEqual({
      moduleCode: 'B11',
      semester: 'WS 2027',
      offerCode: 'O1',
      courseCode: null,
      courseTitle: null,
    });
    put.flush({ ...eintragB11 });

    const aktualisierterPlan: PlanResponse = {
      startSemester: 'WS 2026',
      totalLp: 6,
      maxLpPerSemester: 30,
      semesters: [
        {
          semester: 'WS 2027',
          lp: 6,
          sws: 4,
          lpLimitExceeded: false,
          entries: [eintragB11],
        },
      ],
    };
    httpMock.expectOne('/api/plan').flush(aktualisierterPlan);
    fixture.detectChanges();

    expect(component.spalten().find((s) => s.semester === 'WS 2026')?.entries).toEqual([]);
    expect(component.spalten().find((s) => s.semester === 'WS 2027')?.entries).toEqual([eintragB11]);
    expect(component.spalten().find((s) => s.semester === 'WS 2027')?.lp).toBe(6);
    expect(component.spalten().find((s) => s.semester === 'WS 2027')?.sws).toBe(4);
  });

  it('sollte beim Drop in dieselbe Spalte keine Anfrage senden', () => {
    fixture.detectChanges();
    startAnfragenBeantworten(beispielPlan);

    const listen = dropListen();
    const quellListe = listen.find((l) => l.data === 'WS 2026')!;
    const drag = dragElemente()[0];

    quellListe.dropped.emit({
      previousIndex: 0,
      currentIndex: 0,
      item: drag,
      container: quellListe,
      previousContainer: quellListe,
      isPointerOverContainer: true,
      distance: { x: 0, y: 10 },
      dropPoint: { x: 100, y: 100 },
      event: new MouseEvent('mouseup'),
    } as CdkDragDrop<string, string, PlanEntryDto>);

    httpMock.expectNone({ method: 'PUT', url: '/api/plan/entries/10' });
    expect(component.spalten().find((s) => s.semester === 'WS 2026')?.entries).toEqual([eintragB11]);
  });

  it('sollte bei abgelehntem PUT die Fehlermeldung anzeigen und den Eintrag in der alten Spalte belassen', () => {
    fixture.detectChanges();
    startAnfragenBeantworten(beispielPlan);

    const listen = dropListen();
    const quellListe = listen.find((l) => l.data === 'WS 2026')!;
    const zielListe = listen.find((l) => l.data === 'WS 2027')!;
    const drag = dragElemente()[0];

    zielListe.dropped.emit({
      previousIndex: 0,
      currentIndex: 0,
      item: drag,
      container: zielListe,
      previousContainer: quellListe,
      isPointerOverContainer: true,
      distance: { x: 300, y: 0 },
      dropPoint: { x: 400, y: 100 },
      event: new MouseEvent('mouseup'),
    } as CdkDragDrop<string, string, PlanEntryDto>);

    httpMock
      .expectOne({ method: 'PUT', url: '/api/plan/entries/10' })
      .flush(
        { message: 'Das Modul darf nicht in dieses Semester verschoben werden.' },
        { status: 409, statusText: 'Conflict' },
      );
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      'Das Modul darf nicht in dieses Semester verschoben werden.',
    );
    expect(component.spalten().find((s) => s.semester === 'WS 2026')?.entries).toEqual([eintragB11]);
    expect(component.spalten().find((s) => s.semester === 'WS 2027')?.entries).toEqual([]);
  });

  it('sollte im Predicate nur Spalten mit passendem Turnus zulassen', () => {
    fixture.detectChanges();
    startAnfragenBeantworten(beispielPlan);

    const listen = dropListen();
    const wsListe = listen.find((l) => l.data === 'WS 2027')!;
    const ssListe = listen.find((l) => l.data === 'SS 2027')!;

    for (const liste of listen) {
      expect(liste.enterPredicate).toBe(component.kannAblegen);
    }

    const fakeDrag = (moduleCode: string) =>
      ({ data: { ...eintragB11, moduleCode } }) as unknown as CdkDrag<PlanEntryDto>;

    // WS-Modul
    expect(component.kannAblegen(fakeDrag('B11'), wsListe)).toBe(true);
    expect(component.kannAblegen(fakeDrag('B11'), ssListe)).toBe(false);

    // SS-Modul
    expect(component.kannAblegen(fakeDrag('B21'), ssListe)).toBe(true);
    expect(component.kannAblegen(fakeDrag('B21'), wsListe)).toBe(false);

    // BEIDE-Modul
    expect(component.kannAblegen(fakeDrag('B31'), wsListe)).toBe(true);
    expect(component.kannAblegen(fakeDrag('B31'), ssListe)).toBe(true);

    // Unbekannter Turnus (nicht im Katalog)
    expect(component.kannAblegen(fakeDrag('UNBEKANNT'), wsListe)).toBe(true);
    expect(component.kannAblegen(fakeDrag('UNBEKANNT'), ssListe)).toBe(true);
  });

  it('sollte Drag-and-Drop sperren, solange beschaeftigt() gilt', () => {
    fixture.detectChanges();
    startAnfragenBeantworten(beispielPlan);

    expect(dragElemente()[0].disabled).toBe(false);

    component.verschieben(eintragB11, 'WS 2027');
    fixture.detectChanges();

    expect(dragElemente()[0].disabled).toBe(true);
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('app-plan-entry.cdk-drag-disabled'),
    ).not.toBeNull();

    httpMock.expectOne({ method: 'PUT', url: '/api/plan/entries/10' }).flush({ ...eintragB11 });
    httpMock.expectOne('/api/plan').flush(beispielPlan);
    fixture.detectChanges();

    expect(dragElemente()[0].disabled).toBe(false);
  });

  it('sollte unter 600 px Drag-and-Drop deaktivieren und das Dropdown behalten', () => {
    fixture.detectChanges();
    startAnfragenBeantworten(beispielPlan);

    expect(observeSpy).toHaveBeenCalledWith(APP_BREAKPOINTS.mobile);
    expect(dragElemente()[0].disabled).toBe(false);
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('app-plan-entry .grip')).not.toBeNull();

    breakpointSubject.next({
      matches: true,
      breakpoints: { [APP_BREAKPOINTS.mobile]: true },
    });
    fixture.detectChanges();

    expect(dragElemente()[0].disabled).toBe(true);
    expect(element.querySelector('app-plan-entry mat-select')).not.toBeNull();
    expect(element.querySelector('app-plan-entry .grip')).toBeNull();

    breakpointSubject.next({
      matches: false,
      breakpoints: {},
    });
    fixture.detectChanges();

    expect(dragElemente()[0].disabled).toBe(false);
    expect(element.querySelector('app-plan-entry .grip')).not.toBeNull();
  });

  it('sollte die Zielspalte beim Überfahren mit .drop-ziel hervorheben und beim Verlassen zurücksetzen', () => {
    fixture.detectChanges();
    startAnfragenBeantworten(beispielPlan);

    const listen = dropListen();
    const quellListe = listen.find((l) => l.data === 'WS 2026')!;
    const zielListe = listen.find((l) => l.data === 'WS 2027')!;
    const drag = dragElemente()[0] as unknown as CdkDrag<string>;

    // Eigene Quellspalte wird nicht als Drop-Ziel hervorgehoben
    quellListe.entered.emit({ container: quellListe, item: drag, currentIndex: 0 });
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).querySelector('.semester-card.drop-ziel')).toBeNull();

    // Fremde Zielspalte erhält .drop-ziel
    zielListe.entered.emit({ container: zielListe, item: drag, currentIndex: 0 });
    fixture.detectChanges();
    const hervorgehoben = (fixture.nativeElement as HTMLElement).querySelector(
      '.semester-card.drop-ziel',
    );
    expect(hervorgehoben?.getAttribute('aria-label')).toBe('WS 2027');

    // Beim Verlassen verschwindet .drop-ziel wieder
    zielListe.exited.emit({ container: zielListe, item: drag });
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).querySelector('.semester-card.drop-ziel')).toBeNull();
  });

  it('sollte beim Ziehen Spalten mit unpassendem Turnus als gesperrt markieren und danach zurücksetzen', () => {
    fixture.detectChanges();
    startAnfragenBeantworten(beispielPlan);

    const drag = dragElemente()[0];
    drag.started.emit({ source: drag, event: new MouseEvent('mousedown') });
    fixture.detectChanges();

    const element = fixture.nativeElement as HTMLElement;
    const gesperrt = Array.from(element.querySelectorAll('.semester-card.drop-gesperrt')).map((el) =>
      el.getAttribute('aria-label'),
    );
    expect(gesperrt).toEqual(['SS 2027', 'SS 2028']);

    const hinweise = Array.from(element.querySelectorAll('.gesperrt-hinweis')).map((el) =>
      el.textContent?.trim(),
    );
    expect(hinweise.length).toBe(2);
    expect(hinweise.every((t) => t?.includes('Wird im SS nicht angeboten'))).toBe(true);

    const wsKarten = ['WS 2026', 'WS 2027'].map((s) =>
      element.querySelector(`.semester-card[aria-label="${s}"]`),
    );
    for (const karte of wsKarten) {
      expect(karte?.classList.contains('drop-gesperrt')).toBe(false);
      expect(karte?.querySelector('.gesperrt-hinweis')).toBeNull();
    }

    drag.ended.emit({
      source: drag,
      distance: { x: 0, y: 0 },
      dropPoint: { x: 0, y: 0 },
      event: new MouseEvent('mouseup'),
    });
    fixture.detectChanges();

    expect(element.querySelectorAll('.semester-card.drop-gesperrt').length).toBe(0);
    expect(element.querySelectorAll('.gesperrt-hinweis').length).toBe(0);
  });

  it('sollte bei einem Modul mit Turnus BEIDE keine Spalte als gesperrt markieren', () => {
    fixture.detectChanges();
    const eintragB31: PlanEntryDto = { ...eintragB11, id: 11, moduleCode: 'B31', moduleName: 'Modul B31' };
    startAnfragenBeantworten({
      ...beispielPlan,
      semesters: [
        {
          semester: 'WS 2026',
          lp: 5,
          sws: 4,
          lpLimitExceeded: false,
          entries: [eintragB31],
        },
        {
          semester: 'WS 2027',
          lp: 0,
          sws: 0,
          lpLimitExceeded: false,
          entries: [],
        },
      ],
    });

    const drag = dragElemente()[0];
    drag.started.emit({ source: drag, event: new MouseEvent('mousedown') });
    fixture.detectChanges();

    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelectorAll('.semester-card.drop-gesperrt').length).toBe(0);
    expect(element.querySelectorAll('.gesperrt-hinweis').length).toBe(0);
  });
});
