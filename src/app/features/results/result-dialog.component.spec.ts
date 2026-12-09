import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { MatSelect } from '@angular/material/select';
import { By } from '@angular/platform-browser';
import { AuthService } from '../../core/services/auth.service';
import { ModuleDetailDto } from '../../core/services/module.service';
import { ResultResponse } from '../../core/services/result.service';
import { ResultDialogComponent, ResultDialogData } from './result-dialog.component';
import { aktuellesSemester, formatSemester } from '../../core/semester/semester';

/**
 * Tests für den Leistungsdialog (US-57): Formularlogik je Status und Modul,
 * Speichern, Löschen und Anzeige der Backend-Fehler am Feld.
 */
describe('ResultDialogComponent', () => {
  let fixture: ComponentFixture<ResultDialogComponent>;
  let component: ResultDialogComponent;
  let httpMock: HttpTestingController;
  /** Ersatz für MatDialogRef.close; zeigt, mit welchem Ergebnis der Dialog geschlossen wurde. */
  const schliessen = vi.fn();

  /** Moduldetails wie vom Backend, einzelne Felder lassen sich pro Test überschreiben. */
  const detailFuer = (code: string, extra: Partial<ModuleDetailDto> = {}): ModuleDetailDto => ({
    code,
    name: `Modul ${code}`,
    semester: 1,
    type: 'P',
    area: 'FACH',
    hasChoice: false,
    lp: 5,
    lectureHours: 2,
    exerciseHours: 2,
    level: null,
    term: 'BEIDE',
    countsForFinalGrade: true,
    graded: true,
    prerequisites: [],
    ...extra,
  });

  /** Bestehende Leistung als Ausgangspunkt für die Bearbeiten-Fälle. */
  const nichtBestanden: ResultResponse = {
    moduleCode: 'B11',
    status: 'NICHT_BESTANDEN',
    semester: 'WS 2026',
    grade: 5.0,
    attempts: 1,
    offerCode: null,
    courseCode: null,
    courseTitle: null,
  };

  /** Öffnet den Dialog und beantwortet die Anfrage beim Start (Moduldetail oder Modulliste). */
    function erzeugen(
    daten: ResultDialogData,
    detail?: ModuleDetailDto,
    startSemester: string | null = 'WS 2026',
    module: { code: string; name: string }[] = [{ code: 'B11', name: 'Programmierung 1' }],
  ): void {
    TestBed.configureTestingModule({
      imports: [ResultDialogComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        // Die Seite würde diese Daten beim Öffnen übergeben.
        { provide: MAT_DIALOG_DATA, useValue: daten },
        { provide: MatDialogRef, useValue: { close: schliessen } },
      ],
    });
    // Das Startsemester bestimmt, ab wann die Semesterauswahl beginnt.
    const auth = TestBed.inject(AuthService);
    auth.startSemester.set(startSemester);
    // Ersatz für GET /api/me, damit der Test keine echte Anfrage braucht.
    vi.spyOn(auth, 'sitzungPruefen').mockResolvedValue(undefined);
    httpMock = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(ResultDialogComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();

    // Mit Modul lädt der Dialog dessen Details, ohne Modul die Modulliste.
    if (detail) {
      httpMock.expectOne(`/api/modules/${detail.code}`).flush(detail);
    } else {
      httpMock.expectOne('/api/modules').flush(module);
    }
    fixture.detectChanges();
  }

  /** Sichtbarer Text des Dialogs. */
  const text = () => (fixture.nativeElement as HTMLElement).textContent ?? '';

  beforeEach(() => schliessen.mockClear());
  // Schlägt fehl, wenn eine Anfrage offen geblieben ist oder unerwartet gesendet wurde.
  afterEach(() => httpMock.verify());

  it('sollte beim Neu-Eintragen das Modul laden und mit BESTANDEN und Versuch 1 vorbelegen', () => {
    erzeugen({ moduleCode: 'B11', bestehend: null }, detailFuer('B11'));

    expect(text()).toContain('Leistung eintragen');
    expect(text()).toContain('Modul B11');
    expect(component.status()).toBe('BESTANDEN');
    expect(component.versuch()).toBe(1);
  });

  it('sollte beim Bearbeiten mit den Werten der bestehenden Leistung vorausgefüllt sein', () => {
    erzeugen({ moduleCode: 'B11', bestehend: nichtBestanden }, detailFuer('B11'));

    expect(text()).toContain('Leistung bearbeiten');
    expect(component.status()).toBe('NICHT_BESTANDEN');
    expect(component.semester()).toBe('WS 2026');
  });

  it('sollte Semester vom Startsemester bis zum aktuellen anbieten, keine in der Zukunft', () => {
    erzeugen({ moduleCode: 'B11', bestehend: null }, detailFuer('B11'), 'WS 2024');

    const liste = component.semesterListe();
    expect(liste[0]).toBe('WS 2024');
    // Die Liste endet beim aktuellen Semester (hängt vom Datum ab, siehe result-regeln.spec).
    expect(liste.at(-1)).toBe(formatSemester(aktuellesSemester()));
  });

  it('sollte nur Semester im Turnus des Moduls anbieten', () => {
    erzeugen({ moduleCode: 'B21', bestehend: null }, detailFuer('B21', { term: 'SS' }), 'WS 2024');

    const liste = component.semesterListe();
    expect(liste[0]).toBe('SS 2025');
    expect(liste.every((s) => s.startsWith('SS'))).toBe(true);
  });

  it('sollte beim Modulwechsel ein Semester im falschen Turnus zurücksetzen', () => {
    erzeugen({ moduleCode: null, bestehend: null }, undefined, 'WS 2024');
    component.moduleGewaehlt('B11');
    httpMock.expectOne('/api/modules/B11').flush(detailFuer('B11', { term: 'WS' }));
    component.semester.set('WS 2024');

    component.moduleGewaehlt('B21');
    httpMock.expectOne('/api/modules/B21').flush(detailFuer('B21', { term: 'SS' }));

    expect(component.semester()).toBe('');
  });

  it('sollte die Note nur bei BESTANDEN wählbar machen, bei NICHT_BESTANDEN fest 5,0 und sonst keine', () => {
    erzeugen({ moduleCode: 'B11', bestehend: null }, detailFuer('B11'));

    expect(component.zeigeNote()).toBe(true);

    component.statusGeaendert('NICHT_BESTANDEN');
    fixture.detectChanges();
    expect(component.zeigeNote()).toBe(false);
    expect(component.zeigeFesteNote()).toBe(true);
    expect(text()).toContain('Note: 5,0');

    component.statusGeaendert('BELEGT');
    expect(component.zeigeNote()).toBe(false);
    expect(component.zeigeFesteNote()).toBe(false);
  });

  it('sollte bei unbenoteten Modulen (B43) kein Notenfeld anzeigen', () => {
    erzeugen({ moduleCode: 'B43', bestehend: null }, detailFuer('B43', { graded: false }));

    expect(component.zeigeNote()).toBe(false);
    expect(component.zeigeFesteNote()).toBe(false);
  });

  it('sollte das Versuchsfeld bei allen Status anzeigen', () => {
    erzeugen({ moduleCode: 'B11', bestehend: null }, detailFuer('B11'));

    for (const status of ['BELEGT', 'BESTANDEN', 'NICHT_BESTANDEN'] as const) {
      component.statusGeaendert(status);
      fixture.detectChanges();
      expect(text()).toContain('Versuch (Gesamtzahl');
    }
  });

  it('sollte beim Bearbeiten keine kleinere Versuchszahl als die gespeicherte anbieten', () => {
    erzeugen({ moduleCode: 'B11', bestehend: { ...nichtBestanden, attempts: 3 } }, detailFuer('B11'));

    expect(component.versuche).toEqual([3, 4]);
  });

  it('sollte eine neue Leistung mit PUT speichern und mit "gespeichert" schließen', () => {
    erzeugen({ moduleCode: 'B11', bestehend: null }, detailFuer('B11'));
    component.statusGeaendert('BELEGT');
    component.semester.set('WS 2026');

    expect(component.kannSpeichern()).toBe(true);
    component.speichern();

    // Bei BELEGT geht keine Note raus, der Versuch ist mit 1 vorbelegt.
    const req = httpMock.expectOne('/api/results/B11');
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({
      status: 'BELEGT',
      semester: 'WS 2026',
      grade: null,
      attempt: 1,
      offerCode: null,
      courseCode: null,
      courseTitle: null,
    });
    req.flush({ ...nichtBestanden, status: 'BELEGT', grade: null });
    expect(schliessen).toHaveBeenCalledWith('gespeichert');
  });

  it('sollte BESTANDEN im 2. Versuch nach NICHT_BESTANDEN mit attempt 2 senden', () => {
    erzeugen({ moduleCode: 'B11', bestehend: nichtBestanden }, detailFuer('B11'));
    component.statusGeaendert('BESTANDEN');
    component.note.set(2.0);

    // Vorbelegung beim Wechsel: gespeicherter Wert 1 + 1 = 2.
    expect(component.versuch()).toBe(2);
    component.speichern();

    const req = httpMock.expectOne('/api/results/B11');
    expect(req.request.body).toMatchObject({ status: 'BESTANDEN', grade: 2.0, attempt: 2 });
    req.flush({ ...nichtBestanden, status: 'BESTANDEN', grade: 2.0, attempts: 2 });
  });

  it('sollte BESTANDEN erst speichern lassen, wenn eine Note gewählt ist', () => {
    erzeugen({ moduleCode: 'B11', bestehend: null }, detailFuer('B11'));

    expect(component.kannSpeichern()).toBe(false);
    component.note.set(1.7);
    expect(component.kannSpeichern()).toBe(true);
  });

  it('sollte bei Modulen mit Wahlangebot ein Angebot verlangen und den offerCode senden', () => {
    const offers = [
      { code: 'WP1', name: 'Angebot 1', group: 'WP' as const, level: null, sws: null, recommendedModuleCode: null },
    ];
    erzeugen({ moduleCode: 'B41', bestehend: null }, detailFuer('B41', { offers }));
    component.statusGeaendert('BELEGT');

    expect(component.zeigeAngebot()).toBe(true);
    // Ohne gewähltes Angebot ist Speichern gesperrt.
    expect(component.kannSpeichern()).toBe(false);

    component.angebot.set('WP1');
    expect(component.kannSpeichern()).toBe(true);
    component.speichern();

    const req = httpMock.expectOne('/api/results/B41');
    expect(req.request.body).toMatchObject({ offerCode: 'WP1', courseCode: null, courseTitle: null });
    req.flush({ ...nichtBestanden, moduleCode: 'B41', status: 'BELEGT', offerCode: 'WP1' });
  });

  it('sollte bei AWE-Modulen die Veranstaltungsnummer verlangen und den Titel optional lassen', () => {
    erzeugen({ moduleCode: 'B63', bestehend: null }, detailFuer('B63'));
    component.statusGeaendert('BELEGT');

    expect(component.zeigeKurs()).toBe(true);
    // Ohne Veranstaltungsnummer ist Speichern gesperrt.
    expect(component.kannSpeichern()).toBe(false);

    component.kursNummer.set('AWE-123');
    expect(component.kannSpeichern()).toBe(true);
    component.speichern();

    // Der leere Titel geht als null raus.
    const req = httpMock.expectOne('/api/results/B63');
    expect(req.request.body).toMatchObject({ courseCode: 'AWE-123', courseTitle: null, offerCode: null });
    req.flush({ ...nichtBestanden, moduleCode: 'B63', status: 'BELEGT', courseCode: 'AWE-123' });
  });

  it('sollte bei anderen Modulen weder Angebot noch Kurs anzeigen', () => {
    erzeugen({ moduleCode: 'B11', bestehend: null }, detailFuer('B11'));

    expect(component.zeigeAngebot()).toBe(false);
    expect(component.zeigeKurs()).toBe(false);
  });

  it('sollte beim Löschen erst nachfragen und erst nach der Bestätigung DELETE senden', () => {
    erzeugen({ moduleCode: 'B11', bestehend: nichtBestanden }, detailFuer('B11'));

    (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('.loeschen')?.click();
    fixture.detectChanges();
    expect(text()).toContain('wirklich löschen');
    // Bis zur Bestätigung geht keine Anfrage raus.
    httpMock.expectNone('/api/results/B11');

    component.loeschenBestaetigt();
    const req = httpMock.expectOne('/api/results/B11');
    expect(req.request.method).toBe('DELETE');
    req.flush(null, { status: 204, statusText: 'No Content' });
    expect(schliessen).toHaveBeenCalledWith('geloescht');
  });

  it('sollte Fehler des Backends direkt am Feld anzeigen, auch bei attempt, und offen bleiben', () => {
    erzeugen({ moduleCode: 'B11', bestehend: nichtBestanden }, detailFuer('B11'));
    component.speichern();

    // Fehlerformat des Backends: errors[] mit Feldname und Meldung.
    httpMock.expectOne('/api/results/B11').flush(
      {
        message: 'Die Eingabe ist ungültig.',
        errors: [{ field: 'attempt', message: 'Die Versuchszahl darf nicht kleiner sein als die bisher gespeicherte (1).' }],
      },
      { status: 400, statusText: 'Bad Request' },
    );
    fixture.detectChanges();

    expect(component.feldFehler()['attempt']).toContain('nicht kleiner');
    expect(text()).toContain('nicht kleiner sein als die bisher gespeicherte');
    // Der Dialog bleibt offen, damit die Eingabe korrigiert werden kann.
    expect(schliessen).not.toHaveBeenCalled();
  });

  it('sollte ohne Feldfehler eine allgemeine Meldung anzeigen', () => {
    erzeugen({ moduleCode: 'B11', bestehend: nichtBestanden }, detailFuer('B11'));
    component.speichern();

    httpMock.expectOne('/api/results/B11').flush({ message: 'Modul nicht gefunden.' }, { status: 404, statusText: 'Not Found' });
    fixture.detectChanges();

    expect(text()).toContain('Modul nicht gefunden.');
  });

  it('sollte auf /results ohne Modul eine Modulauswahl laden und das gewählte Modul nachladen', () => {
    erzeugen({ moduleCode: null, bestehend: null });

    expect(text()).toContain('Modul');
    expect(component.modulListe()).toHaveLength(1);

    component.moduleGewaehlt('B11');
    httpMock.expectOne('/api/modules/B11').flush(detailFuer('B11'));
    expect(component.detail()?.code).toBe('B11');
  });

  it('sollte Module mit bestehender Leistung in der Modulauswahl sperren und kennzeichnen', async () => {
    erzeugen({ moduleCode: null, bestehend: null, eingetragen: ['B11'] }, undefined, 'WS 2026', [
      { code: 'B11', name: 'Programmierung 1' },
      { code: 'B12', name: 'Rechnerarchitektur/Betriebssysteme' },
    ]);

    fixture.debugElement.query(By.directive(MatSelect)).componentInstance.open();
    fixture.detectChanges();
    await fixture.whenStable();

    const optionen = Array.from(document.querySelectorAll<HTMLElement>('mat-option'));
    const b11 = optionen.find((o) => o.textContent?.includes('B11'))!;
    const b12 = optionen.find((o) => o.textContent?.includes('B12'))!;
    expect(b11.getAttribute('aria-disabled')).toBe('true');
    expect(b11.textContent).toContain('bereits eingetragen');
    expect(b12.getAttribute('aria-disabled')).toBe('false');
    expect(b12.textContent).not.toContain('bereits eingetragen');
  });

  it('sollte „Belegt“ nicht als Status anbieten', async () => {
    erzeugen({ moduleCode: 'B11', bestehend: null }, detailFuer('B11'));

    const statusAuswahl = fixture.debugElement
      .queryAll(By.directive(MatSelect))
      .find((s) => s.componentInstance.value === 'BESTANDEN')!;
    statusAuswahl.componentInstance.open();
    fixture.detectChanges();
    await fixture.whenStable();
    const optionen = Array.from(document.querySelectorAll('mat-option')).map((o) =>
      o.textContent?.trim(),
    );
    expect(optionen).toEqual(['Bestanden', 'Nicht bestanden']);
  });

  it('sollte eine alte belegte Leistung beim Bearbeiten als „Bestanden“ starten', () => {
    const altBelegt: ResultResponse = {
      moduleCode: 'B11',
      status: 'BELEGT',
      semester: 'WS 2026',
      grade: null,
      attempts: 1,
      offerCode: null,
      courseCode: null,
      courseTitle: null,
    };
    erzeugen({ moduleCode: 'B11', bestehend: altBelegt }, detailFuer('B11'));

    expect(component.status()).toBe('BESTANDEN');
  });

  it('sollte beim Abbrechen ohne Ergebnis schließen', () => {
    erzeugen({ moduleCode: 'B11', bestehend: null }, detailFuer('B11'));

    component.abbrechen();
    expect(schliessen).toHaveBeenCalledWith();
  });

  it('sollte das Startsemester nachladen, wenn es nach dem Login noch fehlt', () => {
    erzeugen({ moduleCode: 'B11', bestehend: null }, detailFuer('B11'), null);

    expect(TestBed.inject(AuthService).sitzungPruefen).toHaveBeenCalledTimes(1);
  });

  it('sollte das Startsemester nicht erneut laden, wenn es schon bekannt ist', () => {
    erzeugen({ moduleCode: 'B11', bestehend: null }, detailFuer('B11'));

    expect(TestBed.inject(AuthService).sitzungPruefen).not.toHaveBeenCalled();
  });

  it('sollte bei schnellem Modulwechsel nur die Details des zuletzt gewählten Moduls übernehmen', () => {
    erzeugen({ moduleCode: null, bestehend: null });

    component.moduleGewaehlt('B43');
    component.moduleGewaehlt('B11');
    // Die Antwort für B11 kommt zuerst, die verspätete für B43 darf sie nicht überschreiben.
    httpMock.expectOne('/api/modules/B11').flush(detailFuer('B11'));
    httpMock.expectOne('/api/modules/B43').flush(detailFuer('B43', { graded: false }));

    expect(component.detail()?.code).toBe('B11');
  });

  it('sollte die Fehlermeldung beim Laden eines Moduls beim nächsten Modulwechsel zurücksetzen', () => {
    erzeugen({ moduleCode: null, bestehend: null });

    component.moduleGewaehlt('B43');
    httpMock
      .expectOne('/api/modules/B43')
      .flush({ message: 'Modul nicht gefunden.' }, { status: 404, statusText: 'Not Found' });
    expect(component.allgemeinerFehler()).toContain('Modul nicht gefunden.');

    component.moduleGewaehlt('B11');
    expect(component.allgemeinerFehler()).toBe('');
    httpMock.expectOne('/api/modules/B11').flush(detailFuer('B11'));
  });

  it('sollte bei doppeltem Klick auf „Endgültig löschen“ nur einmal DELETE senden', () => {
    erzeugen({ moduleCode: 'B11', bestehend: nichtBestanden }, detailFuer('B11'));

    component.loeschenBestaetigt();
    // Der zweite Aufruf kommt, solange das Löschen noch läuft, und muss wirkungslos bleiben.
    component.loeschenBestaetigt();

    httpMock.expectOne('/api/results/B11').flush(null, { status: 204, statusText: 'No Content' });
    expect(schliessen).toHaveBeenCalledTimes(1);
  });
});
