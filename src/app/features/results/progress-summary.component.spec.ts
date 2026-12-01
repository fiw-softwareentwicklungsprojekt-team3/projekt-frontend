import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { OpenModuleDto, ProgressResponse } from '../../core/services/progress.service';
import { ProgressSummaryComponent } from './progress-summary.component';

/**
 * Tests für die Fortschritts-Übersicht (US-59): Kennzahlen, Bachelorarbeit, offene Module
 * je Semester (gesperrt/frei) und die Zustände Laden, Fehler und leer.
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
  const gesperrt: OpenModuleDto = {
    moduleCode: 'B34',
    moduleName: 'Softwareentwicklungsprojekt',
    recommendedSemester: 3,
    lp: 10,
    resultStatus: null,
    locked: true,
    lockReasons: ['Programmierung 1 fehlt noch'],
  };
  const belegt: OpenModuleDto = {
    moduleCode: 'B12',
    moduleName: 'Mathematik 1',
    recommendedSemester: 1,
    lp: 6,
    resultStatus: 'BELEGT',
    locked: false,
    lockReasons: [],
  };
  /** Bachelorarbeit, noch offen; fehlt sie in openModules, ist sie bestanden. */
  const bachelorarbeit: OpenModuleDto = {
    moduleCode: 'B66',
    moduleName: 'Bachelorarbeit',
    recommendedSemester: 6,
    lp: 12,
    resultStatus: null,
    locked: true,
    lockReasons: ['Mindestens 141 LP nötig'],
  };

  const fortschritt: ProgressResponse = {
    earnedLp: 95,
    totalLp: 180,
    progressPercent: 52.8,
    averageGrade: 2.3,
    bachelorThesisEligible: false,
    bachelorThesisNeedsApproval: false,
    openModules: [frei, belegt, gesperrt, bachelorarbeit],
  };

  const text = () => (fixture.nativeElement as HTMLElement).textContent ?? '';
  const element = () => fixture.nativeElement as HTMLElement;

  function erstellen(): void {
    TestBed.configureTestingModule({
      imports: [ProgressSummaryComponent],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    httpMock = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(ProgressSummaryComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  /** Der Knopf „Eintragen“/„Bearbeiten“ eines offenen Moduls, oder null ohne Knopf. */
  function knopf(code: string): HTMLButtonElement | null {
    const modul = Array.from(element().querySelectorAll<HTMLElement>('.modul')).find(
      (m) => m.querySelector('strong')?.textContent === code,
    );
    return modul?.querySelector<HTMLButtonElement>('.modul-eintragen') ?? null;
  }

  function beantworten(antwort: ProgressResponse): void {
    httpMock.expectOne('/api/progress').flush(antwort);
    fixture.detectChanges();
  }

  afterEach(() => httpMock.verify());

  it('sollte beim Laden einen Spinner anzeigen', () => {
    erstellen();

    expect(element().querySelector('mat-spinner')).toBeTruthy();
    expect(text()).toContain('Fortschritt wird geladen');
    beantworten(fortschritt);
    expect(element().querySelector('mat-spinner')).toBeFalsy();
  });

  it('sollte LP mit Fortschrittsbalken und Notenschnitt anzeigen', () => {
    erstellen();
    beantworten(fortschritt);

    expect(text()).toContain('95 von 180 LP (52,8 %)');
    expect(element().querySelector('mat-progress-bar')).toBeTruthy();
    expect(element().querySelector('.note--zahl')?.textContent).toContain('2,3');
  });

  it('sollte „noch keine Note“ anzeigen, wenn es keinen Schnitt gibt', () => {
    erstellen();
    beantworten({ ...fortschritt, averageGrade: null });

    expect(text()).toContain('noch keine Note');
    expect(element().querySelector('.note')?.classList).not.toContain('note--zahl');
  });

  it('sollte die Stufen der Bachelorarbeit in der Kennzahl unterscheiden', () => {
    erstellen();
    beantworten(fortschritt);
    // Noch nicht möglich: keine Kennzahl, das zeigen die Striche am Balken.
    expect(element().querySelector('.bachelorarbeit')).toBeFalsy();
    expect(text()).not.toContain('Noch nicht möglich');

    component.laden();
    beantworten({ ...fortschritt, earnedLp: 145, bachelorThesisNeedsApproval: true });
    expect(text()).toContain('Nur mit Zulassung durch den Prüfungsausschuss möglich');
    expect(element().querySelector('.bachelorarbeit--MIT_ZULASSUNG')).toBeTruthy();

    component.laden();
    beantworten({ ...fortschritt, bachelorThesisEligible: true });
    expect(text()).toContain('Anmeldung möglich');
    expect(element().querySelector('.bachelorarbeit--REGULAER')).toBeTruthy();

    // B66 nicht mehr offen: bestanden, auch wenn das Backend noch „regulär möglich“ meldet.
    component.laden();
    beantworten({ ...fortschritt, bachelorThesisEligible: true, openModules: [frei] });
    expect(element().querySelector('.bachelorarbeit--BESTANDEN')?.textContent).toContain(
      'Bestanden',
    );
    expect(text()).not.toContain('Anmeldung möglich');
  });

  describe('Hinweise bei der Bachelorarbeit (B66)', () => {
    /** B66 mit LP-Grund und drei fehlenden Modulen, wie es das Backend unter 141 LP liefert. */
    const b66 = (lockReasons: string[], locked = lockReasons.length > 0): OpenModuleDto => ({
      ...bachelorarbeit,
      locked,
      lockReasons,
    });
    const langerLpGrund =
      'Mindestens 141 LP nötig (151 LP, ab 141 LP mit Zulassung durch den Prüfungsausschuss), du hast 95 LP';

    function b66Zeilen(earnedLp: number, modul: OpenModuleDto): HTMLElement[] {
      erstellen();
      beantworten({ ...fortschritt, earnedLp, openModules: [modul] });
      return Array.from(element().querySelectorAll<HTMLElement>('.modul .grund'));
    }

    it('unter 141 LP: kurze LP-Zeile und Anzahl fehlender Module statt der langen Liste', () => {
      const zeilen = b66Zeilen(
        95,
        b66([
          langerLpGrund,
          'Mathematik 1 fehlt noch',
          'Programmierung 2 fehlt noch',
          'Data Science fehlt noch',
        ]),
      );

      expect(zeilen.map((z) => z.textContent?.trim())).toEqual([
        'Zu wenig LP: du hast 95 LP. Regulär ab 151 LP, ab 141 LP mit Zulassung durch den Prüfungsausschuss.',
        'Es fehlen noch 3 Pflichtmodule aus Semester 1–3.',
      ]);
      expect(zeilen.every((z) => z.classList.contains('grund--gesperrt'))).toBe(true);
      expect(text()).not.toContain('Mathematik 1 fehlt noch');
      expect(text()).not.toContain(langerLpGrund);
    });

    it('141–150 LP: orange Hinweis auf die Zulassung, auch wenn B66 frei ist', () => {
      const zeilen = b66Zeilen(145, b66([], false));

      expect(zeilen.length).toBe(1);
      expect(zeilen[0].textContent).toContain(
        'Du hast 145 LP: Anmeldung nur mit Zulassung durch den Prüfungsausschuss (regulär ab 151 LP).',
      );
      expect(zeilen[0].classList).toContain('grund--warnung');
    });

    it('141–150 LP mit fehlendem Modul: Zulassungshinweis und Einzahl', () => {
      const zeilen = b66Zeilen(145, b66(['Mathematik 1 fehlt noch']));

      expect(zeilen.map((z) => z.textContent?.trim())).toEqual([
        'Du hast 145 LP: Anmeldung nur mit Zulassung durch den Prüfungsausschuss (regulär ab 151 LP).',
        'Es fehlt noch 1 Pflichtmodul aus Semester 1–3.',
      ]);
    });

    it('ab 151 LP und alle Module bestanden: keine Zeile', () => {
      expect(b66Zeilen(151, b66([], false)).length).toBe(0);
    });

    it('andere Module zeigen ihre Sperrgründe unverändert', () => {
      erstellen();
      beantworten(fortschritt);

      const b34 = Array.from(element().querySelectorAll<HTMLElement>('.modul')).find((m) =>
        m.textContent?.includes('B34'),
      )!;
      expect(b34.querySelector('.grund')?.textContent).toContain('Programmierung 1 fehlt noch');
    });
  });

  it('sollte offene Module nach empfohlenem Semester gruppieren', () => {
    erstellen();
    beantworten(fortschritt);

    expect(component.gruppen().map((g) => g.semester)).toEqual([1, 3, 6]);
    expect(component.gruppen()[0].module.map((m) => m.moduleCode)).toEqual(['B11', 'B12']);
    const panels = element().querySelectorAll('mat-expansion-panel');
    expect(panels.length).toBe(3);
    expect(panels[0].textContent).toContain('1. Semester');
    expect(panels[0].querySelector('.badge--offen')?.textContent?.trim()).toBe('2 offen');
    expect(panels[0].querySelector('.badge--gesperrt')).toBeFalsy();
    expect(panels[1].textContent).toContain('3. Semester');
    expect(panels[1].querySelector('.badge--gesperrt')?.textContent).toContain('1 gesperrt');
  });

  it('sollte gesperrte Module rot markieren und den Grund zeigen, freie nicht', () => {
    erstellen();
    beantworten(fortschritt);

    const module = Array.from(element().querySelectorAll<HTMLElement>('.modul'));
    const b34 = module.find((m) => m.textContent?.includes('B34'))!;
    const b11 = module.find((m) => m.textContent?.includes('B11'))!;

    expect(b34.classList).toContain('modul--gesperrt');
    expect(b34.querySelector('.schloss')).toBeTruthy();
    expect(b34.textContent).toContain('Programmierung 1 fehlt noch');

    expect(b11.classList).not.toContain('modul--gesperrt');
    expect(b11.querySelector('.schloss')).toBeFalsy();
    expect(b11.querySelector('.hinweise')).toBeFalsy();
  });

  it('sollte den Leistungsstatus offener Module anzeigen', () => {
    erstellen();
    beantworten(fortschritt);

    expect(element().querySelector('.status--NICHT_BESTANDEN')?.textContent).toContain(
      'Nicht bestanden',
    );
    expect(element().querySelector('.status--BELEGT')?.textContent).toContain('Belegt');
  });

  it('sollte melden, wenn alle Pflichtmodule bestanden sind', () => {
    erstellen();
    beantworten({ ...fortschritt, openModules: [] });

    expect(text()).toContain('Alle Pflichtmodule sind bestanden.');
    expect(element().querySelector('.bachelorarbeit--BESTANDEN')).toBeTruthy();
    expect(element().querySelector('mat-expansion-panel')).toBeFalsy();
  });

  it('sollte ohne Leistungen 0 von 180 LP zeigen (der Hinweis steht in der Liste darunter)', () => {
    erstellen();
    beantworten({ ...fortschritt, earnedLp: 0, progressPercent: 0, averageGrade: null });

    expect(text()).toContain('0 von 180 LP (0 %)');
    expect(text()).not.toContain('Du hast noch keine Leistungen eingetragen');
  });

  it('sollte die Grenzen der Bachelorarbeit als Striche am Balken zeigen', () => {
    erstellen();
    beantworten({ ...fortschritt, earnedLp: 145 });

    const striche = Array.from(element().querySelectorAll<HTMLElement>('.grenze'));
    expect(striche.length).toBe(2);
    expect(striche[0].style.left).toBe(`${(141 / 180) * 100}%`);
    expect(striche[1].style.left).toBe(`${(151 / 180) * 100}%`);
    // 145 LP: 141 ist erreicht, 151 noch nicht.
    expect(striche[0].classList).toContain('grenze--erreicht');
    expect(striche[1].classList).not.toContain('grenze--erreicht');
    const zahlen = Array.from(element().querySelectorAll('.grenze-zahl')).map((z) =>
      z.textContent?.trim(),
    );
    expect(zahlen).toEqual(['141', '151']);
    expect(text()).toContain('Bachelorarbeit: ab 141 LP mit Zulassung, ab 151 LP regulär');
  });

  it('sollte an offenen Modulen „Eintragen“ bzw. „Bearbeiten“ anbieten und das Modul melden', () => {
    erstellen();
    beantworten(fortschritt);
    const gemeldet: OpenModuleDto[] = [];
    component.modulEintragen.subscribe((m) => gemeldet.push(m));

    // B11 (nicht bestanden) und B12 (belegt) sind frei und haben schon eine Leistung.
    expect(knopf('B11')?.textContent).toContain('Bearbeiten');
    expect(knopf('B12')?.textContent).toContain('Bearbeiten');

    knopf('B11')!.click();
    expect(gemeldet).toEqual([frei]);
  });

  it('sollte freie Module ohne Leistung mit „Eintragen“ anbieten', () => {
    erstellen();
    const neu: OpenModuleDto = { ...frei, moduleCode: 'B13', resultStatus: null };
    beantworten({ ...fortschritt, openModules: [neu] });

    expect(knopf('B13')?.textContent).toContain('Eintragen');
  });

  it('sollte gesperrten Modulen ohne Leistung keinen Knopf geben, mit Leistung aber „Bearbeiten“', () => {
    erstellen();
    const gesperrtBelegt: OpenModuleDto = {
      ...gesperrt,
      moduleCode: 'B35',
      resultStatus: 'BELEGT',
    };
    beantworten({ ...fortschritt, openModules: [gesperrt, gesperrtBelegt] });

    expect(knopf('B34')).toBeNull();
    expect(knopf('B35')?.textContent).toContain('Bearbeiten');
  });

  it('sollte unbenoteten Modulen wie dem Fachpraktikum (B43) keinen Knopf geben', () => {
    erstellen();
    const praktikum: OpenModuleDto = {
      moduleCode: 'B43',
      moduleName: 'Fachpraktikum',
      recommendedSemester: 4,
      lp: 20,
      resultStatus: null,
      locked: false,
      lockReasons: [],
    };
    beantworten({ ...fortschritt, openModules: [frei, praktikum] });

    const b43 = Array.from(element().querySelectorAll<HTMLElement>('.modul')).find((m) =>
      m.textContent?.includes('B43'),
    )!;
    expect(b43.querySelector('.modul-eintragen')).toBeFalsy();
    expect(component.kannEintragen(frei)).toBe(true);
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
