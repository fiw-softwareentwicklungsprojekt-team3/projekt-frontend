import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatSelectChange } from '@angular/material/select';
import { PlanEntryDto } from '../../core/services/plan.service';
import { ResultResponse } from '../../core/services/result.service';
import { PlanEntryComponent } from './plan-entry.component';

describe('PlanEntryComponent', () => {
  let fixture: ComponentFixture<PlanEntryComponent>;
  let component: PlanEntryComponent;

  const eintrag: PlanEntryDto = {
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
  };

  /** Ein selectionChange-Ereignis, wie MatSelect es schickt (nur die genutzten Felder). */
  function auswahl(wert: string | null): MatSelectChange {
    return { value: wert, source: { value: wert } } as unknown as MatSelectChange;
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [PlanEntryComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(PlanEntryComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('eintrag', eintrag);
    fixture.componentRef.setInput('semester', 'WS 2026');
    fixture.componentRef.setInput('spalten', ['WS 2026', 'SS 2027', 'WS 2027', 'SS 2028']);
  });

  it('sollte das Zielsemester melden und die Auswahl danach zurücksetzen', () => {
    const gemeldet: string[] = [];
    component.verschieben.subscribe((ziel) => gemeldet.push(ziel));
    const ereignis = auswahl('WS 2027');

    component.zielGewaehlt(ereignis);

    expect(gemeldet).toEqual(['WS 2027']);
    // Zurückgesetzt: ein zweiter Klick auf WS 2027 löst wieder ein Ereignis aus.
    expect(ereignis.source.value).toBeNull();
  });

  it('sollte ohne gewähltes Semester nichts melden', () => {
    const gemeldet: string[] = [];
    component.verschieben.subscribe((ziel) => gemeldet.push(ziel));

    component.zielGewaehlt(auswahl(null));

    expect(gemeldet).toEqual([]);
  });

    it('sollte einen freien Veranstaltungstitel auch ohne Kursnummer anzeigen', () => {
    fixture.componentRef.setInput('eintrag', { ...eintrag, courseTitle: 'Rhetorik' });

    expect(component.auswahlText()).toBe('Rhetorik');
  });

  it('sollte Kursnummer und Titel mit Gedankenstrich verbinden', () => {
    fixture.componentRef.setInput('eintrag', {
      ...eintrag,
      courseCode: '12345',
      courseTitle: 'Rhetorik',
    });

    expect(component.auswahlText()).toBe('12345 – Rhetorik');
  });

    it('sollte nur Semester mit passendem Turnus anbieten', () => {
    fixture.componentRef.setInput('turnus', 'WS');

    // Spalten WS 2026 bis SS 2028, Eintrag in WS 2026: kein SS, nicht WS 2026 selbst.
    // WS 2028 kommt dazu, weil die letzte Spalte (SS 2028) nicht zum Turnus passt.
    expect(component.zielSemester()).toEqual(['WS 2027', 'WS 2028']);
  });

  it('sollte das nächste passende Semester hinter der letzten Spalte anbieten', () => {
    // Leerer Plan mit einem WS-Modul: Spalten WS 2026 und SS 2027.
    fixture.componentRef.setInput('spalten', ['WS 2026', 'SS 2027']);
    fixture.componentRef.setInput('turnus', 'WS');

    expect(component.zielSemester()).toEqual(['WS 2027']);
  });

  it('sollte bei Turnus BEIDE keine zusätzliche Spalte anbieten', () => {
    fixture.componentRef.setInput('spalten', ['WS 2026', 'SS 2027']);
    fixture.componentRef.setInput('turnus', 'BEIDE');

    expect(component.zielSemester()).toEqual(['SS 2027']);
  });


  it('sollte ohne Leistung „Leistung eintragen“ anbieten und den Wunsch melden', () => {
    let gemeldet = 0;
    component.leistungOeffnen.subscribe(() => gemeldet++);
    fixture.detectChanges();

    const knopf = (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('.leistung');
    expect(knopf?.textContent).toContain('Leistung eintragen');

    // Ein Klick meldet den Wunsch genau einmal an die Seite.
    knopf?.click();
    expect(gemeldet).toBe(1);
  });

  it('sollte mit bestehender Leistung „Leistung bearbeiten“ anbieten', () => {
    const leistung: ResultResponse = {
      moduleCode: 'B11',
      status: 'BESTANDEN',
      semester: 'WS 2026',
      grade: 2.0,
      attempts: 1,
      offerCode: null,
      courseCode: null,
      courseTitle: null,
    };
    fixture.componentRef.setInput('leistung', leistung);
    fixture.detectChanges();

    const knopf = (fixture.nativeElement as HTMLElement).querySelector('.leistung');
    expect(knopf?.textContent).toContain('Leistung bearbeiten');
  });

  it('sollte bei ziehbar = true das Grip-Symbol mit cdkDragHandle anzeigen und sonst ausblenden', () => {
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).querySelector('.grip')).toBeNull();

    fixture.componentRef.setInput('ziehbar', true);
    fixture.detectChanges();

    const grip = (fixture.nativeElement as HTMLElement).querySelector('.grip');
    expect(grip).not.toBeNull();
    expect(grip?.hasAttribute('cdkdraghandle')).toBe(true);
  });
});
