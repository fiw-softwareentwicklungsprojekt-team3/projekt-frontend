import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { OpenModuleDto, ProgressResponse } from '../../core/services/progress.service';
import { ProgressSummaryComponent } from './progress-summary.component';

/**
 * Tests für die Fortschritts-Übersicht (US-59): Kennzahlen, Bachelorarbeit, offene Module nach
 * Semester (gesperrt/frei) und die Zustände Laden, Fehler und leer.
 */
describe('ProgressSummaryComponent', () => {
  let fixture: ComponentFixture<ProgressSummaryComponent>;
  let component: ProgressSummaryComponent;
  let httpMock: HttpTestingController;

  const frei: OpenModuleDto = {
    moduleCode: 'B11',
    moduleName: 'Programmierung 1',
    recommendedSemester: 1,
    lp: 6,
    resultStatus: 'NICHT_BESTANDEN',
    locked: false,
    lockReasons: [],
  };
  const auchFrei: OpenModuleDto = {
    moduleCode: 'B12',
    moduleName: 'Rechnerarchitektur/Betriebssysteme',
    recommendedSemester: 1,
    lp: 5,
    resultStatus: null,
    locked: false,
    lockReasons: [],
  };
  const gesperrt: OpenModuleDto = {
    moduleCode: 'B34',
    moduleName: 'Softwareentwicklungsprojekt',
    recommendedSemester: 3,
    lp: 10,
    resultStatus: null,
    locked: true,
    lockReasons: ['Programmierung 1 fehlt noch'],
  };

  const fortschritt: ProgressResponse = {
    earnedLp: 95,
    totalLp: 180,
    progressPercent: 52.8,
    averageGrade: 2.3,
    bachelorThesisEligible: false,
    bachelorThesisNeedsApproval: false,
    openModules: [frei, auchFrei, gesperrt],
  };

  const element = () => fixture.nativeElement as HTMLElement;
  const text = () => element().textContent ?? '';

  function erstellen(ohneLeistungen = false): void {
    TestBed.configureTestingModule({
      imports: [ProgressSummaryComponent],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    httpMock = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(ProgressSummaryComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('ohneLeistungen', ohneLeistungen);
    fixture.detectChanges();
  }

  function beantworten(antwort: ProgressResponse): void {
    httpMock.expectOne('/api/progress').flush(antwort);
    fixture.detectChanges();
  }

  /** Das Listenelement eines offenen Moduls. */
  function modul(code: string): HTMLElement {
    return Array.from(element().querySelectorAll<HTMLElement>('.modul')).find(
      (m) => m.querySelector('strong')?.textContent === code,
    )!;
  }

  afterEach(() => httpMock.verify());

  it('sollte beim Laden einen Spinner anzeigen', () => {
    erstellen();

    expect(element().querySelector('mat-spinner')).toBeTruthy();
    expect(text()).toContain('Fortschritt wird geladen');
    beantworten(fortschritt);
    expect(element().querySelector('mat-spinner')).toBeFalsy();
  });

  it('sollte „X von 180 LP“ mit Fortschrittsbalken und den Notenschnitt anzeigen', () => {
    erstellen();
    beantworten(fortschritt);

    expect(text()).toContain('95 von 180 LP (52,8 %)');
    expect(element().querySelector('mat-progress-bar')).toBeTruthy();
    expect(element().querySelector('.note')?.textContent).toContain('2,3');
  });

  it('sollte „noch keine Note“ anzeigen, wenn es keinen Schnitt gibt', () => {
    erstellen();
    beantworten({ ...fortschritt, averageGrade: null });

    expect(element().querySelector('.note')?.textContent).toContain('noch keine Note');
  });

  it('sollte anzeigen, ob die Bachelorarbeit möglich ist', () => {
    erstellen();
    beantworten(fortschritt);
    expect(element().querySelector('.bachelorarbeit')?.textContent).toContain('Noch nicht möglich');

    component.laden();
    beantworten({ ...fortschritt, bachelorThesisNeedsApproval: true });
    expect(element().querySelector('.bachelorarbeit')?.textContent).toContain(
      'Nur mit Zulassung durch den Prüfungsausschuss möglich',
    );

    component.laden();
    beantworten({ ...fortschritt, bachelorThesisEligible: true });
    expect(element().querySelector('.bachelorarbeit')?.textContent?.trim()).toBe('Möglich');
  });

  it('sollte offene Module nach empfohlenem Semester gruppieren', () => {
    erstellen();
    beantworten(fortschritt);

    expect(component.gruppen().map((g) => g.semester)).toEqual([1, 3]);
    expect(component.gruppen()[0].module.map((m) => m.moduleCode)).toEqual(['B11', 'B12']);
    const panels = element().querySelectorAll('mat-expansion-panel');
    expect(panels.length).toBe(2);
    expect(panels[0].querySelector('mat-panel-title')?.textContent).toContain('1. Semester');
    expect(panels[0].querySelector('.badge--offen')?.textContent?.trim()).toBe('2 offen');
    expect(panels[0].querySelector('.badge--gesperrt')).toBeFalsy();
    expect(panels[1].querySelector('mat-panel-title')?.textContent).toContain('3. Semester');
    expect(panels[1].querySelector('.badge--gesperrt')?.textContent).toContain('1 gesperrt');
  });

  it('sollte nur das erste Semester aufgeklappt zeigen', () => {
    erstellen();
    beantworten(fortschritt);

    const panels = element().querySelectorAll('mat-expansion-panel');
    expect(panels[0].classList).toContain('mat-expanded');
    expect(panels[1].classList).not.toContain('mat-expanded');
  });

  it('sollte gesperrte Module rot markieren und den Grund als Text zeigen', () => {
    erstellen();
    beantworten(fortschritt);

    const b34 = modul('B34');
    expect(b34.classList).toContain('modul--gesperrt');
    expect(b34.querySelector('.schloss')).toBeTruthy();
    expect(b34.querySelector('.gruende')?.textContent).toContain('Programmierung 1 fehlt noch');
  });

  it('sollte freie Module ohne Sperre und ohne Grund zeigen', () => {
    erstellen();
    beantworten(fortschritt);

    for (const code of ['B11', 'B12']) {
      const frei = modul(code);
      expect(frei.classList).not.toContain('modul--gesperrt');
      expect(frei.querySelector('.schloss')).toBeFalsy();
      expect(frei.querySelector('.gruende')).toBeFalsy();
    }
  });

  describe('Sperrgründe der Bachelorarbeit (B66)', () => {
    const b66 = (lockReasons: string[]): OpenModuleDto => ({
      moduleCode: 'B66',
      moduleName: 'Bachelorarbeit',
      recommendedSemester: 6,
      lp: 12,
      resultStatus: null,
      locked: true,
      lockReasons,
    });
    const lpGrund =
      'Mindestens 141 LP nötig (151 LP, ab 141 LP mit Zulassung durch den Prüfungsausschuss), du hast 95 LP';

    function gruendeVonB66(earnedLp: number, lockReasons: string[]): string[] {
      erstellen();
      beantworten({ ...fortschritt, earnedLp, openModules: [b66(lockReasons)] });
      return Array.from(modul('B66').querySelectorAll('.grund')).map(
        (g) => g.textContent?.trim() ?? '',
      );
    }

    it('zeigt statt der langen Liste eine LP-Zeile und die Anzahl fehlender Module', () => {
      expect(
        gruendeVonB66(95, [lpGrund, 'Mathematik 1 fehlt noch', 'Data Science fehlt noch']),
      ).toEqual([
        'Zu wenig LP: 95 von 141 (regulär 151)',
        'Noch 2 Pflichtmodule aus Semester 1–3 offen',
      ]);
      expect(modul('B66').textContent).not.toContain('Mathematik 1 fehlt noch');
    });

    it('zeigt ab 141 LP nur die fehlenden Module, in der Einzahl bei einem', () => {
      expect(gruendeVonB66(145, ['Mathematik 1 fehlt noch'])).toEqual([
        'Noch 1 Pflichtmodul aus Semester 1–3 offen',
      ]);
    });

    it('lässt die Gründe anderer Module unverändert', () => {
      erstellen();
      beantworten(fortschritt);

      expect(modul('B34').querySelector('.grund')?.textContent).toContain(
        'Programmierung 1 fehlt noch',
      );
    });
  });

  it('sollte melden, wenn alle Pflichtmodule bestanden sind', () => {
    erstellen();
    beantworten({ ...fortschritt, openModules: [] });

    expect(text()).toContain('Alle Pflichtmodule sind bestanden.');
    expect(element().querySelector('.modul')).toBeFalsy();
  });

  it('sollte ohne Leistungen einen Hinweis und trotzdem 0 von 180 LP zeigen', () => {
    erstellen(true);
    beantworten({ ...fortschritt, earnedLp: 0, progressPercent: 0, averageGrade: null });

    expect(text()).toContain('Du hast noch keine Leistungen eingetragen');
    expect(text()).toContain('0 von 180 LP (0 %)');
  });

  it('sollte bei einem Fehler die Meldung des Backends anzeigen', () => {
    erstellen();
    httpMock
      .expectOne('/api/progress')
      .flush({ message: 'Nur für Studierende.' }, { status: 403, statusText: 'Forbidden' });
    fixture.detectChanges();

    expect(element().querySelector('[role="alert"]')?.textContent).toContain(
      'Nur für Studierende.',
    );
  });

  it('sollte bei Status 0 einen Verbindungshinweis anzeigen', () => {
    erstellen();
    httpMock.expectOne('/api/progress').error(new ProgressEvent('error'), { status: 0 });
    fixture.detectChanges();

    expect(text()).toContain('Der Server ist gerade nicht erreichbar');
  });

  it('sollte beim Neuladen die alte Anzeige stehen lassen und dann aktualisieren', () => {
    erstellen();
    beantworten(fortschritt);

    component.laden();
    fixture.detectChanges();
    expect(element().querySelector('mat-spinner')).toBeFalsy();
    expect(text()).toContain('95 von 180 LP');

    beantworten({ ...fortschritt, earnedLp: 101, progressPercent: 56.1 });
    expect(text()).toContain('101 von 180 LP');
  });
});
