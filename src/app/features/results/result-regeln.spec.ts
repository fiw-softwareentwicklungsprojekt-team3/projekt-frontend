import { ResultResponse } from '../../core/services/result.service';
import {
  noteFuer,
  noteText,
  semesterAuswahl,
  STATUS_TEXT,
  versuchAuswahl,
  versuchVorgabe,
} from './result-regeln';

/** Tests für die Formularregeln der Leistungen (US-57). */
describe('Regeln des Leistungsformulars', () => {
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

  it('sollte bei BELEGT und unbenoteten Modulen keine Note senden', () => {
    expect(noteFuer('BELEGT', true, 2.0)).toBeNull();
    expect(noteFuer('BESTANDEN', false, 2.0)).toBeNull();
    expect(noteFuer('NICHT_BESTANDEN', false, null)).toBeNull();
  });

  it('sollte bei NICHT_BESTANDEN 5,0 und bei BESTANDEN die gewählte Note senden', () => {
    expect(noteFuer('NICHT_BESTANDEN', true, null)).toBe(5.0);
    expect(noteFuer('BESTANDEN', true, 2.3)).toBe(2.3);
  });

  it('sollte die Versuchszahl bei neuer Leistung mit 1 vorbelegen', () => {
    expect(versuchVorgabe(null, 'BESTANDEN')).toBe(1);
    expect(versuchVorgabe(null, 'NICHT_BESTANDEN')).toBe(1);
  });

  it('sollte beim Wechsel von NICHT_BESTANDEN auf BESTANDEN oder BELEGT gespeichert + 1 vorbelegen, höchstens 4', () => {
    expect(versuchVorgabe(nichtBestanden, 'BESTANDEN')).toBe(2);
    expect(versuchVorgabe(nichtBestanden, 'BELEGT')).toBe(2);
    // Bei 4 gespeicherten Versuchen bleibt es bei 4.
    expect(versuchVorgabe({ ...nichtBestanden, attempts: 4 }, 'BESTANDEN')).toBe(4);
  });

  it('sollte ohne Statuswechsel den gespeicherten Wert behalten', () => {
    expect(versuchVorgabe(nichtBestanden, 'NICHT_BESTANDEN')).toBe(1);
    expect(versuchVorgabe({ ...nichtBestanden, status: 'BESTANDEN', attempts: 2 }, 'BESTANDEN')).toBe(2);
  });

  it('sollte beim Bearbeiten keine kleineren Versuchszahlen als die gespeicherte anbieten', () => {
    expect(versuchAuswahl(null)).toEqual([1, 2, 3, 4]);
    expect(versuchAuswahl({ ...nichtBestanden, attempts: 3 })).toEqual([3, 4]);
  });

  /** 2. Dezember 2026: aktuelles Semester ist WS 2026. */
  const heute = new Date(2026, 11, 2);

  it('sollte nur das aktuelle und ältere Semester bis zum Startsemester anbieten, neuestes zuerst', () => {
    expect(semesterAuswahl('WS 2024', null, heute)).toEqual([
      'WS 2026',
      'SS 2026',
      'WS 2025',
      'SS 2025',
      'WS 2024',
    ]);
  });

  it('sollte kein Semester in der Zukunft anbieten', () => {
    const liste = semesterAuswahl('WS 2022', null, heute);
    expect(liste[0]).toBe('WS 2026');
    expect(liste).not.toContain('SS 2027');
    expect(liste.at(-1)).toBe('WS 2022');
  });

  it('sollte bei Start im aktuellen Semester nur dieses anbieten', () => {
    expect(semesterAuswahl('WS 2026', null, heute)).toEqual(['WS 2026']);
  });

  it('sollte bei Startsemester in der Zukunft nur das Startsemester anbieten', () => {
    expect(semesterAuswahl('WS 2027', null, heute)).toEqual(['WS 2027']);
  });

  it('sollte das Semester einer bestehenden Leistung außerhalb der Auswahl einsortieren', () => {
    expect(semesterAuswahl('WS 2025', 'SS 2027', heute)).toEqual([
      'SS 2027',
      'WS 2026',
      'SS 2026',
      'WS 2025',
    ]);
  });

  it('sollte ohne Startsemester nur das bestehende Semester anbieten', () => {
    expect(semesterAuswahl(null, null)).toEqual([]);
    expect(semesterAuswahl(null, 'WS 2026')).toEqual(['WS 2026']);
  });

  it('sollte Noten mit Komma darstellen', () => {
    expect(noteText(2.3)).toBe('2,3');
    expect(noteText(5)).toBe('5,0');
    expect(noteText(null)).toBe('–');
  });

  it('sollte für alle Status einen lesbaren Anzeigetext liefern', () => {
    expect(STATUS_TEXT).toEqual({
      BELEGT: 'Belegt',
      BESTANDEN: 'Bestanden',
      NICHT_BESTANDEN: 'Nicht bestanden',
    });
  });
});
