import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { OpenModuleDto, ProgressResponse } from '../../core/services/progress.service';
import { ProgressSummaryComponent } from './progress-summary.component';

/**
 * Tests für die Fortschritts-Übersicht (US-59 und UI-Verfeinerung): Kennzahlen, Striche am
 * Balken, Bachelorarbeit, offene Module ohne Leistung nach Semester (gesperrt/frei), Knopf
 * „Eintragen“ und die Zustände Laden und Fehler.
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
    resultStatus: null,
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
  /** Belegt: schon eingetragen, steht deshalb nicht bei den offenen Modulen. */
  const belegt: OpenModuleDto = {
    ...auchFrei,
    moduleCode: 'B13',
    moduleName: 'Grundlegende Konzepte der Informatik',
    resultStatus: 'BELEGT',
  };
  /** Nicht bestanden: schon eingetragen, steht deshalb nicht bei den offenen Modulen. */
  const nichtBestanden: OpenModuleDto = {
    ...auchFrei,
    moduleCode: 'B15',
    moduleName: 'Mathematik 1',
    resultStatus: 'NICHT_BESTANDEN',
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
  const bachelorarbeit: OpenModuleDto = {
    moduleCode: 'B66',
    moduleName: 'Bachelorarbeit',
    recommendedSemester: 6,
    lp: 12,
    resultStatus: null,
    locked: true,
    lockReasons: ['Mindestens 141 LP nötig', 'Mathematik 1 fehlt noch'],
  };

  const fortschritt: ProgressResponse = {
    earnedLp: 95,
    totalLp: 180,
    progressPercent: 52.8,
    averageGrade: 2.3,
    finalGradeAverage: 2.02,
    finalGrade: null,
    bachelorThesisEligible: false,
    bachelorThesisNeedsApproval: false,
    openModules: [frei, auchFrei, gesperrt, bachelorarbeit],
  };

  const element = () => fixture.nativeElement as HTMLElement;
  const text = () => element().textContent ?? '';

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

  function beantworten(antwort: ProgressResponse): void {
    httpMock.expectOne('/api/progress').flush(antwort);
    fixture.detectChanges();
  }

  /** Das Listenelement eines offenen Moduls, oder undefined, wenn es nicht angezeigt wird. */
  function modul(code: string): HTMLElement | undefined {
    return Array.from(element().querySelectorAll<HTMLElement>('.modul')).find(
      (m) => m.querySelector('strong')?.textContent === code,
    );
  }

  /** Der Knopf eines offenen Moduls, oder null ohne Knopf. */
  function knopf(code: string): HTMLButtonElement | null {
    return modul(code)?.querySelector<HTMLButtonElement>('.modul-eintragen') ?? null;
  }

  afterEach(() => httpMock.verify());

  describe('Kennzahlen', () => {
    it('zeigt beim Laden einen Spinner', () => {
      erstellen();

      expect(element().querySelector('mat-spinner')).toBeTruthy();
      expect(text()).toContain('Fortschritt wird geladen');
      beantworten(fortschritt);
      expect(element().querySelector('mat-spinner')).toBeFalsy();
    });

    it('zeigt „X von 180 LP“ mit Balken', () => {
      erstellen();
      beantworten(fortschritt);

      expect(text()).toContain('95 von 180 LP (52,8 %)');
      expect(element().querySelector('mat-progress-bar')).toBeTruthy();
    });

    it('zeigt alle Module und den Schnitt für die Abschlussnote (X1 mit zwei Stellen)', () => {
      erstellen();
      beantworten(fortschritt);

      const alle = element().querySelector('.note-block.alle')!;
      const abschluss = element().querySelector('.note-block.abschluss')!;
      expect(alle.querySelector('.note--zahl')?.textContent).toContain('2,3');
      expect(alle.textContent).toContain('Alle Module');
      // X1 = 2,02 steht mit zwei Nachkommastellen (StuPO § 15).
      expect(abschluss.querySelector('.note--zahl')?.textContent?.trim()).toBe('2,02');
      expect(abschluss.textContent).toContain('Für die Abschlussnote');
      expect(abschluss.textContent).toContain(
        'ohne 1. Semester, vor Bachelorarbeit und Kolloquium',
      );
    });

    it('zeigt den Schnitt für die Abschlussnote mit zwei Nachkommastellen', () => {
      expect(component.modulschnittText(2.02)).toBe('2,02');
      expect(component.modulschnittText(2.87)).toBe('2,87');
      expect(component.modulschnittText(1.99)).toBe('1,99');
      expect(component.modulschnittText(2.3)).toBe('2,30');
    });

    it('zeigt die Gesamtnote, sobald Bachelorarbeit und Kolloquium benotet sind', () => {
      erstellen();
      beantworten({ ...fortschritt, finalGrade: 1.8 });

      const abschluss = element().querySelector('.note-block.abschluss')!;
      expect(abschluss.querySelector('.note--zahl')?.textContent?.trim()).toBe('1,8');
      expect(abschluss.textContent).toContain('Gesamtnote');
      expect(abschluss.textContent).not.toContain('Für die Abschlussnote');
    });

    it('zeigt „noch keine Note“ in normaler Größe, wenn es keinen Schnitt gibt', () => {
      erstellen();
      beantworten({
        ...fortschritt,
        averageGrade: null,
        finalGradeAverage: null,
        finalGrade: null,
      });

      for (const block of Array.from(element().querySelectorAll('.note-block'))) {
        expect(block.querySelector('.note')?.textContent).toContain('noch keine Note');
        expect(block.querySelector('.note')?.classList).not.toContain('note--zahl');
      }
    });

    it('zeigt nur für die Abschlussnote „noch keine Note“, solange nur 1. Semester benotet ist', () => {
      erstellen();
      beantworten({ ...fortschritt, finalGradeAverage: null });

      expect(element().querySelector('.note-block.alle .note--zahl')?.textContent).toContain('2,3');
      expect(element().querySelector('.note-block.abschluss .note')?.textContent).toContain(
        'noch keine Note',
      );
    });

    it('zeigt ohne Leistungen 0 von 180 LP (der Hinweis steht in der Liste darunter)', () => {
      erstellen();
      beantworten({
        ...fortschritt,
        earnedLp: 0,
        progressPercent: 0,
        averageGrade: null,
        finalGradeAverage: null,
        finalGrade: null,
      });

      expect(text()).toContain('0 von 180 LP (0 %)');
      expect(text()).not.toContain('Du hast noch keine Leistungen eingetragen');
    });

    it('hat keine sichtbare Überschrift „Mein Fortschritt“, nur ein aria-label', () => {
      erstellen();
      beantworten(fortschritt);

      expect(text()).not.toContain('Mein Fortschritt');
      expect(element().querySelector('section')?.getAttribute('aria-label')).toBe(
        'Mein Fortschritt',
      );
    });
  });

  describe('Bachelorarbeit', () => {
    it('zeigt die Grenzen 141 und 151 LP als Striche am Balken', () => {
      erstellen();
      beantworten({ ...fortschritt, earnedLp: 145 });

      const striche = Array.from(element().querySelectorAll<HTMLElement>('.grenze'));
      expect(striche.length).toBe(2);
      expect(striche[0].style.left).toBe(`${(141 / 180) * 100}%`);
      expect(striche[1].style.left).toBe(`${(151 / 180) * 100}%`);
      // 145 LP: 141 ist erreicht, 151 noch nicht.
      expect(striche[0].classList).toContain('grenze--erreicht');
      expect(striche[1].classList).not.toContain('grenze--erreicht');
      expect(text()).toContain('Bachelorarbeit: ab 141 LP mit Zulassung, ab 151 LP regulär');
    });

    it('zeigt keine Kennzahl, solange sie noch nicht möglich ist', () => {
      erstellen();
      beantworten(fortschritt);

      expect(element().querySelector('.bachelorarbeit')).toBeFalsy();
      expect(text()).not.toContain('Noch nicht möglich');
    });

    it('zeigt „Nur mit Zulassung …“, „Möglich“ und „Bestanden“', () => {
      erstellen();
      beantworten({ ...fortschritt, bachelorThesisNeedsApproval: true });
      expect(element().querySelector('.bachelorarbeit--MIT_ZULASSUNG')?.textContent).toContain(
        'Nur mit Zulassung durch den Prüfungsausschuss möglich',
      );

      component.laden();
      beantworten({ ...fortschritt, bachelorThesisEligible: true });
      expect(element().querySelector('.bachelorarbeit--REGULAER')?.textContent?.trim()).toBe(
        'Möglich',
      );

      // B66 nicht mehr offen: bestanden, auch wenn das Backend noch „möglich“ meldet.
      component.laden();
      beantworten({ ...fortschritt, bachelorThesisEligible: true, openModules: [frei] });
      expect(element().querySelector('.bachelorarbeit--BESTANDEN')?.textContent?.trim()).toBe(
        'Bestanden',
      );
    });

    it('kürzt die Sperrgründe von B66 auf zwei Zeilen', () => {
      erstellen();
      beantworten(fortschritt);

      const zeilen = Array.from(modul('B66')!.querySelectorAll('.grund')).map((g) =>
        g.textContent?.trim(),
      );
      expect(zeilen).toEqual([
        'Zu wenig LP: 95 von 141 (regulär 151)',
        'Noch 1 Pflichtmodul aus Semester 1–3 offen',
      ]);
    });
  });

  describe('Offene Pflichtmodule', () => {
    it('zeigt nur Module ohne Leistung, nach Semester aufklappbar', () => {
      erstellen();
      beantworten({ ...fortschritt, openModules: [frei, belegt, nichtBestanden, gesperrt] });

      expect(component.gruppen().map((g) => g.semester)).toEqual([1, 3]);
      expect(component.gruppen()[0].module.map((m) => m.moduleCode)).toEqual(['B11']);
      expect(modul('B13')).toBeUndefined();
      expect(modul('B15')).toBeUndefined();

      const panels = element().querySelectorAll('mat-expansion-panel');
      expect(panels.length).toBe(2);
      expect(panels[0].classList).toContain('mat-expanded');
      expect(panels[1].classList).not.toContain('mat-expanded');
      expect(panels[0].querySelector('.badge--offen')?.textContent?.trim()).toBe('1 offen');
      expect(panels[1].querySelector('.badge--gesperrt')?.textContent).toContain('1 gesperrt');
    });

    it('markiert gesperrte Module rot mit Grund, freie nicht', () => {
      erstellen();
      beantworten(fortschritt);

      const b34 = modul('B34')!;
      expect(b34.classList).toContain('modul--gesperrt');
      expect(b34.querySelector('.schloss')).toBeTruthy();
      expect(b34.querySelector('.gruende')?.textContent).toContain('Programmierung 1 fehlt noch');

      const b11 = modul('B11')!;
      expect(b11.classList).not.toContain('modul--gesperrt');
      expect(b11.querySelector('.gruende')).toBeFalsy();
    });

    it('meldet, wenn die übrigen Pflichtmodule eingetragen sind', () => {
      erstellen();
      beantworten({ ...fortschritt, openModules: [belegt, nichtBestanden] });

      expect(text()).toContain('Keine offenen Pflichtmodule mehr, die übrigen sind eingetragen.');
      expect(element().querySelector('mat-expansion-panel')).toBeFalsy();
    });

    it('meldet, wenn alle Pflichtmodule bestanden sind', () => {
      erstellen();
      beantworten({ ...fortschritt, openModules: [] });

      expect(text()).toContain('Alle Pflichtmodule sind bestanden.');
    });
  });

  describe('Knöpfe an offenen Modulen', () => {
    it('bietet bei freien Modulen „Eintragen“ an und meldet das Modul', () => {
      erstellen();
      beantworten(fortschritt);
      const gemeldet: OpenModuleDto[] = [];
      component.modulEintragen.subscribe((m) => gemeldet.push(m));

      expect(knopf('B11')?.textContent).toContain('Eintragen');
      knopf('B11')!.click();
      expect(gemeldet).toEqual([frei]);
    });

    it('gibt gesperrten Modulen und B43 (unbenotet) keinen Knopf', () => {
      erstellen();
      const praktikum: OpenModuleDto = {
        ...frei,
        moduleCode: 'B43',
        moduleName: 'Fachpraktikum',
        lp: 20,
      };
      beantworten({ ...fortschritt, openModules: [gesperrt, praktikum] });

      expect(knopf('B34')).toBeNull();
      expect(knopf('B43')).toBeNull();
    });
  });

  describe('Fehler und Neuladen', () => {
    it('zeigt die Meldung des Backends', () => {
      erstellen();
      httpMock
        .expectOne('/api/progress')
        .flush({ message: 'Nur für Studierende.' }, { status: 403, statusText: 'Forbidden' });
      fixture.detectChanges();

      expect(element().querySelector('[role="alert"]')?.textContent).toContain(
        'Nur für Studierende.',
      );
    });

    it('zeigt bei Status 0 einen Verbindungshinweis', () => {
      erstellen();
      httpMock.expectOne('/api/progress').error(new ProgressEvent('error'), { status: 0 });
      fixture.detectChanges();

      expect(text()).toContain('Der Server ist gerade nicht erreichbar');
    });

    it('lässt beim Neuladen die alte Anzeige stehen und aktualisiert dann', () => {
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
});
