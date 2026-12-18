import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { BreakpointObserver, BreakpointState } from '@angular/cdk/layout';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpRequest } from '@angular/common/http';
import { BehaviorSubject } from 'rxjs';
import { APP_BREAKPOINTS } from '../../core/layout/breakpoints';
import { CohortStatisticsDto, ModuleStatisticsDto } from '../../core/services/statistics.service';
import {
  DashboardComponent,
  modulHinweis,
  noteAnzeige,
  quote,
  wiederholungsquote,
} from './dashboard.component';

describe('DashboardComponent', () => {
  let fixture: ComponentFixture<DashboardComponent>;
  let component: DashboardComponent;
  let httpMock: HttpTestingController;
  let breakpointSubject: BehaviorSubject<BreakpointState>;

  const kohorte = (
    cohort: string,
    werte: Partial<CohortStatisticsDto> = {},
  ): CohortStatisticsDto => ({
    cohort,
    studentCount: 45,
    averageLp: 62.4,
    averageProgressPercent: 34.7,
    completedSemesters1To3Count: 28,
    bachelorThesisEligibleCount: 0,
    bachelorThesisWithApprovalCount: 0,
    ...werte,
  });

  const modul = (code: string, werte: Partial<ModuleStatisticsDto> = {}): ModuleStatisticsDto => ({
    code,
    name: `Modul ${code}`,
    semester: 1,
    passedCount: 80,
    enrolledCount: 10,
    failedCount: 10,
    repeatCount: 5,
    criticalAttemptCount: 0,
    averageGrade: 2.3,
    ...werte,
  });

  const istModulRequest = (r: HttpRequest<unknown>) => r.url === '/api/statistics/modules';

  const text = () => (fixture.nativeElement as HTMLElement).textContent ?? '';
  const karten = () => (fixture.nativeElement as HTMLElement).querySelectorAll('mat-card.kohorte');

  const zeilen = () =>
    (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>('tr.modul-zeile');

  /** Startet die Seite und beantwortet GET /api/statistics/cohorts und /modules. */
  function laden(kohorten: CohortStatisticsDto[], module: ModuleStatisticsDto[] = []): void {
    fixture.detectChanges();
    httpMock.expectOne('/api/statistics/cohorts').flush(kohorten);
    httpMock.expectOne(istModulRequest).flush(module);
    fixture.detectChanges();
  }

  beforeEach(async () => {
    breakpointSubject = new BehaviorSubject<BreakpointState>({
      matches: false,
      breakpoints: {},
    });

    await TestBed.configureTestingModule({
      imports: [DashboardComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: BreakpointObserver,
          useValue: {
            observe: (query: string) => {
              expect(query).toBe(APP_BREAKPOINTS.mobile);
              return breakpointSubject.asObservable();
            },
          },
        },
      ],
    }).compileComponents();

    httpMock = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(DashboardComponent);
    component = fixture.componentInstance;
  });

  afterEach(() => httpMock.verify());

  it('zeigt während des Ladens einen Spinner', () => {
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('mat-spinner')).toBeTruthy();
    expect(text()).toContain('Statistiken werden geladen');

    httpMock.expectOne('/api/statistics/cohorts').flush([]);
    httpMock.expectOne(istModulRequest).flush([]);
  });

  it('zeigt pro Kohorte alle Kennzahlen mit Quote und Fortschrittsbalken', () => {
    laden([
      kohorte('WS 2023', {
        studentCount: 40,
        averageLp: 120.5,
        averageProgressPercent: 66.9,
        completedSemesters1To3Count: 30,
        bachelorThesisEligibleCount: 10,
      }),
    ]);

    expect(karten().length).toBe(1);
    expect(text()).toContain('WS 2023');
    expect(text()).toContain('40 Studierende');
    expect(text()).toContain('120.5 von 180 LP (66.9 %)');
    expect(text()).toContain('30 von 40 (75 %)');
    expect(text()).toContain('10 von 40 (25 %)');
    expect(fixture.nativeElement.querySelector('mat-progress-bar')).toBeTruthy();
    expect(fixture.nativeElement.querySelector('mat-spinner')).toBeNull();
  });

  it('zeigt aggregierte KPIs und filtert sie mit der gewählten Kohorte', () => {
    laden(
      [
        kohorte('WS 2022', {
          studentCount: 20,
          averageProgressPercent: 30,
          bachelorThesisEligibleCount: 5,
        }),
        kohorte('WS 2023', {
          studentCount: 40,
          averageProgressPercent: 60,
          bachelorThesisEligibleCount: 20,
        }),
      ],
      [
        modul('B11', { criticalAttemptCount: 2 }),
        modul('B12', { criticalAttemptCount: null }),
        modul('B13', { criticalAttemptCount: 3 }),
      ],
    );

    const root = fixture.nativeElement as HTMLElement;
    const kpiCards = (): NodeListOf<HTMLElement> =>
      root.querySelectorAll<HTMLElement>('app-kpi-header mat-card.kpi-card');
    const kpiText = (title: string) => {
      const card = Array.from(kpiCards()).find((element) =>
        element.querySelector('mat-card-title')?.textContent?.includes(title),
      ) as HTMLElement | undefined;
      return card?.textContent ?? '';
    };

    expect(kpiCards().length).toBe(4);
    expect(kpiText('Studierende gesamt')).toContain('60');
    expect(kpiText('Studierende gesamt')).toContain('Kohorten ab 5 Personen');
    expect(kpiText('Ø-Fortschritt')).toContain('50,0 %');
    expect(kpiText('Bachelorarbeit möglich')).toContain('25 (42 %)');
    expect(kpiText('Kritische Fehlversuche')).toContain('5');
    expect(kpiText('Kritische Fehlversuche')).toContain(
      'eine Person kann in mehreren Modulen zählen',
    );
    expect(kpiCards()[3].classList).toContain('kpi-card--critical');

    component.kohorteWaehlen('WS 2022');
    fixture.detectChanges();
    expect(kpiText('Kritische Fehlversuche')).toContain('…');
    httpMock.expectOne(istModulRequest).flush([modul('B11', { criticalAttemptCount: 0 })]);
    fixture.detectChanges();

    expect(kpiText('Studierende gesamt')).toContain('20');
    expect(kpiText('Ø-Fortschritt')).toContain('30,0 %');
    expect(kpiText('Bachelorarbeit möglich')).toContain('5 (25 %)');
    expect(kpiText('Kritische Fehlversuche')).toContain('0');
    expect(kpiCards()[3].classList).not.toContain('kpi-card--critical');
    httpMock.expectNone('/api/statistics/cohorts');
  });

  it('zeigt Personen mit Zulassung durch den Prüfungsausschuss nur, wenn es welche gibt', () => {
    laden([kohorte('WS 2021', { bachelorThesisWithApprovalCount: 3 }), kohorte('WS 2024')]);

    expect(text()).toContain('+ 3 mit Zulassung durch den Prüfungsausschuss');
    expect(text().match(/mit Zulassung/g)?.length).toBe(1);
  });

  it('zeigt bei „Alle Kohorten“ alle und nach Auswahl nur die gewählte Kohorte', () => {
    laden([kohorte('WS 2022'), kohorte('WS 2023'), kohorte('WS 2024')]);
    expect(karten().length).toBe(3);

    component.filter.set('WS 2023');
    fixture.detectChanges();
    expect(karten().length).toBe(1);
    expect(karten()[0].textContent).toContain('WS 2023');

    component.filter.set(null);
    fixture.detectChanges();
    expect(karten().length).toBe(3);
  });

  it('bietet im Filter „Alle Kohorten“ und jede Kohorte an', () => {
    laden([kohorte('WS 2022'), kohorte('WS 2023')]);

    const trigger = fixture.nativeElement.querySelector('mat-select') as HTMLElement;
    trigger.click();
    fixture.detectChanges();

    const optionen = Array.from(document.querySelectorAll('mat-option')).map((o) =>
      o.textContent?.trim(),
    );
    expect(optionen).toEqual(['Alle Kohorten', 'WS 2022', 'WS 2023']);
  });

  it('zeigt bei leerer Liste einen Hinweis und keinen Filter', () => {
    laden([]);

    expect(text()).toContain('Noch keine Kohorten mit mindestens 5 Studierenden vorhanden.');
    expect(
      fixture.nativeElement.querySelector('mat-select[aria-label="Kohorte auswählen"]'),
    ).toBeNull();
    expect(karten().length).toBe(0);
  });

  it('zeigt die Fehlermeldung des Backends', () => {
    fixture.detectChanges();
    httpMock
      .expectOne('/api/statistics/cohorts')
      .flush({ message: 'Zugriff verweigert' }, { status: 403, statusText: 'Forbidden' });
    httpMock.expectOne(istModulRequest).flush([]);
    fixture.detectChanges();

    const alert = fixture.nativeElement.querySelector('[role="alert"]') as HTMLElement;
    expect(alert.textContent).toContain('Zugriff verweigert');
    expect(fixture.nativeElement.querySelector('mat-spinner')).toBeNull();
  });

  it('zeigt bei Status 0 einen Verbindungshinweis', () => {
    fixture.detectChanges();
    httpMock
      .expectOne('/api/statistics/cohorts')
      .error(new ProgressEvent('error'), { status: 0, statusText: 'Unknown Error' });
    httpMock.expectOne(istModulRequest).flush([]);
    fixture.detectChanges();

    expect(text()).toContain('Der Server ist gerade nicht erreichbar');
  });

  it('rechnet die Quote in ganzen Prozent und fängt 0 Studierende ab', () => {
    expect(quote(28, 45)).toBe(62);
    expect(quote(0, 45)).toBe(0);
    expect(quote(3, 0)).toBe(0);
  });

  describe('Modul-Auswertung (US-56)', () => {
    it('wechselt unter 600 px von der Tabelle in mobile Modulkarten', () => {
      laden(
        [kohorte('WS 2023')],
        [
          modul('B11', {
            name: 'Ein sehr langer Modulname für den schmalen Bildschirm',
            criticalAttemptCount: 1,
          }),
        ],
      );

      const element = fixture.nativeElement as HTMLElement;
      expect(element.querySelector('table.modul-tabelle')).toBeTruthy();

      breakpointSubject.next({
        matches: true,
        breakpoints: { [APP_BREAKPOINTS.mobile]: true },
      });
      fixture.detectChanges();

      expect((element.querySelector('.tabelle-scroll') as HTMLElement).hidden).toBe(true);
      const mobileCard = element.querySelector('.modul-karte') as HTMLElement;
      expect(mobileCard.textContent).toContain(
        'B11 · Ein sehr langer Modulname für den schmalen Bildschirm',
      );
      expect(mobileCard.textContent).toContain('Bestanden / Belegt / Nicht bestanden');
      expect(mobileCard.textContent).toContain('Kritische Versuche');
      expect(mobileCard.textContent).toContain('Ø Note');
      expect(mobileCard.classList).toContain('modul-karte-fehler');

      breakpointSubject.next({ matches: false, breakpoints: {} });
      fixture.detectChanges();
      expect((element.querySelector('.tabelle-scroll') as HTMLElement).hidden).toBe(false);
      expect(element.querySelector('.modul-karte')).toBeNull();
    });

    it('lädt beim Start die Module ohne ?cohort', () => {
      fixture.detectChanges();
      httpMock.expectOne('/api/statistics/cohorts').flush([kohorte('WS 2023')]);

      const req = httpMock.expectOne(istModulRequest);
      expect(req.request.params.has('cohort')).toBe(false);
      req.flush([]);
    });

    it('zeigt pro Modul alle Spalten und – bei fehlender Note', () => {
      laden(
        [kohorte('WS 2023')],
        [
          modul('B11', {
            name: 'Programmierung 1',
            semester: 1,
            passedCount: 140,
            enrolledCount: 15,
            failedCount: 8,
            repeatCount: 22,
            criticalAttemptCount: 3,
            averageGrade: 2.3,
          }),
          modul('B43', { name: 'Fachpraktikum', semester: 4, averageGrade: null }),
        ],
      );

      expect(zeilen().length).toBe(2);
      const b11 = zeilen()[0].textContent ?? '';
      expect(b11).toContain('B11');
      expect(b11).toContain('Programmierung 1');
      expect(b11).toContain('140 / 15 / 8');
      expect(b11).toContain('22 (13 %)');
      expect(b11).toContain('3');
      expect(b11).toContain('2,3');
      expect(zeilen()[1].textContent).toContain('Fachpraktikum');
      expect(zeilen()[1].querySelector('td.mat-column-note')?.textContent?.trim()).toBe('–');
    });

    it('hebt kritische Versuche als Fehler und hohe Wiederholungsquote als Warnung hervor', () => {
      laden(
        [kohorte('WS 2023')],
        [
          modul('B11', { criticalAttemptCount: 1 }),
          modul('B12', { repeatCount: 30 }),
          modul('B13', { repeatCount: 5 }),
        ],
      );

      const [kritisch, warnung, normal] = Array.from(zeilen());
      expect(kritisch.classList).toContain('zeile-fehler');
      expect(kritisch.querySelector('mat-icon')?.textContent).toContain('error');
      expect(warnung.classList).toContain('zeile-warnung');
      expect(warnung.querySelector('mat-icon')?.textContent).toContain('warning');

      // Hinweis nicht nur über die Farbe: Screenreader lesen das aria-label vor
      const fehlerIcon = kritisch.querySelector('mat-icon') as HTMLElement;
      const warnIcon = warnung.querySelector('mat-icon') as HTMLElement;
      expect(fehlerIcon.getAttribute('aria-hidden')).toBe('false');
      expect(fehlerIcon.getAttribute('aria-label')).toBe('Kritische Versuche');
      expect(warnIcon.getAttribute('aria-hidden')).toBe('false');
      expect(warnIcon.getAttribute('aria-label')).toBe('Hohe Wiederholungsquote');
      expect(normal.classList).not.toContain('zeile-fehler');
      expect(normal.classList).not.toContain('zeile-warnung');
      expect(normal.querySelector('mat-icon')).toBeNull();
    });

    it('lädt die Module beim Kohorten-Wechsel mit ?cohort=... neu', () => {
      laden([kohorte('WS 2023')], [modul('B11')]);

      component.kohorteWaehlen('WS 2023');
      const req = httpMock.expectOne(istModulRequest);
      expect(req.request.params.get('cohort')).toBe('WS 2023');
      req.flush([modul('B21', { semester: 2 })]);
      fixture.detectChanges();

      expect(zeilen().length).toBe(1);
      expect(zeilen()[0].textContent).toContain('B21');

      component.kohorteWaehlen(null);
      expect(httpMock.expectOne(istModulRequest).request.params.has('cohort')).toBe(false);
    });

    it('bricht bei schnellen Kohorten-Wechseln den laufenden Request ab', () => {
      laden([kohorte('WS 2022'), kohorte('WS 2023')]);

      component.kohorteWaehlen('WS 2022');
      const alt = httpMock.expectOne(istModulRequest);
      component.kohorteWaehlen('WS 2023');
      const neu = httpMock.expectOne(istModulRequest);

      expect(alt.cancelled).toBe(true);
      expect(neu.cancelled).toBe(false);
      expect(neu.request.params.get('cohort')).toBe('WS 2023');
      neu.flush([modul('B31', { semester: 3 })]);
      fixture.detectChanges();

      expect(zeilen().length).toBe(1);
      expect(zeilen()[0].textContent).toContain('B31');
    });

    it('filtert nach Fachsemester im Frontend ohne neuen Request', () => {
      laden(
        [kohorte('WS 2023')],
        [
          modul('B11', { semester: 1 }),
          modul('B21', { semester: 2 }),
          modul('B22', { semester: 2 }),
        ],
      );
      expect(zeilen().length).toBe(3);

      component.semesterFilter.set(2);
      fixture.detectChanges();
      expect(
        Array.from(zeilen()).map((z) => z.querySelector('.modul-code')?.textContent?.trim()),
      ).toEqual(['B21', 'B22']);

      component.semesterFilter.set(5);
      fixture.detectChanges();
      expect(zeilen().length).toBe(0);
      expect(text()).toContain('Keine Modul-Statistiken für diese Auswahl vorhanden.');

      httpMock.expectNone(istModulRequest);
    });

    it('bietet im Fachsemester-Filter „Alle“ und 1–6 an', () => {
      laden([kohorte('WS 2023')], [modul('B11')]);

      const trigger = fixture.nativeElement.querySelector(
        'mat-select[aria-label="Fachsemester auswählen"]',
      ) as HTMLElement;
      trigger.click();
      fixture.detectChanges();

      const optionen = Array.from(document.querySelectorAll('mat-option')).map((o) =>
        o.textContent?.trim(),
      );
      expect(optionen).toEqual([
        'Alle Fachsemester',
        '1. Fachsemester',
        '2. Fachsemester',
        '3. Fachsemester',
        '4. Fachsemester',
        '5. Fachsemester',
        '6. Fachsemester',
      ]);
    });

    it('zeigt die Fehlermeldung der Modul-Statistiken getrennt von den Kohorten', () => {
      fixture.detectChanges();
      httpMock.expectOne('/api/statistics/cohorts').flush([kohorte('WS 2023')]);
      httpMock
        .expectOne(istModulRequest)
        .flush({ message: 'Ungültige Kohorte' }, { status: 400, statusText: 'Bad Request' });
      fixture.detectChanges();

      expect(karten().length).toBe(1);
      const alert = fixture.nativeElement.querySelector(
        '.modul-auswertung [role="alert"]',
      ) as HTMLElement;
      expect(alert.textContent).toContain('Ungültige Kohorte');
    });

    it('zeigt einen eigenen Spinner, solange die Module laden', () => {
      fixture.detectChanges();
      httpMock.expectOne('/api/statistics/cohorts').flush([kohorte('WS 2023')]);
      fixture.detectChanges();

      const bereich = () => fixture.nativeElement.querySelector('.modul-auswertung') as HTMLElement;
      expect(bereich().querySelector('mat-spinner')).toBeTruthy();
      expect(bereich().textContent).toContain('Modul-Statistiken werden geladen');
      expect(karten().length).toBe(1);

      httpMock.expectOne(istModulRequest).flush([modul('B11')]);
      fixture.detectChanges();

      expect(bereich().querySelector('mat-spinner')).toBeNull();
      expect(zeilen().length).toBe(1);
    });

    it('zeigt einen Hinweis, wenn das Backend eine leere Liste liefert', () => {
      laden([kohorte('WS 2023')], []);

      expect(text()).toContain('Keine Modul-Statistiken für diese Auswahl vorhanden.');
      expect(fixture.nativeElement.querySelector('table.modul-tabelle')).toBeNull();
      expect(karten().length).toBe(1);
    });

    it('zeigt bei Status 0 einen Verbindungshinweis in der Modul-Auswertung', () => {
      fixture.detectChanges();
      httpMock.expectOne('/api/statistics/cohorts').flush([kohorte('WS 2023')]);
      httpMock
        .expectOne(istModulRequest)
        .error(new ProgressEvent('error'), { status: 0, statusText: 'Unknown Error' });
      fixture.detectChanges();

      const alert = fixture.nativeElement.querySelector(
        '.modul-auswertung [role="alert"]',
      ) as HTMLElement;
      expect(alert.textContent).toContain('Der Server ist gerade nicht erreichbar');
      expect(fixture.nativeElement.querySelector('.modul-auswertung mat-spinner')).toBeNull();
    });

    it('zeigt die Durchschnittsnote mit Komma und einer Nachkommastelle', () => {
      expect(noteAnzeige(2.3)).toBe('2,3');
      expect(noteAnzeige(2)).toBe('2,0');
      expect(noteAnzeige(1.7)).toBe('1,7');
      expect(noteAnzeige(null)).toBe('–');
    });

    it('bewertet Module für die Hervorhebung', () => {
      expect(wiederholungsquote(modul('X', { repeatCount: 20 }))).toBe(20);
      expect(
        wiederholungsquote(modul('X', { passedCount: 0, enrolledCount: 0, failedCount: 0 })),
      ).toBe(0);
      expect(modulHinweis(modul('X', { criticalAttemptCount: 1, repeatCount: 0 }))).toBe('fehler');
      expect(modulHinweis(modul('X', { repeatCount: 20 }))).toBe('warnung');
      expect(modulHinweis(modul('X', { repeatCount: 19 }))).toBeNull();
    });
  });
});
