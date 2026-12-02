import {
  formatSemester,
  naechstesSemester,
  parseSemester,
  semesterBereich,
} from '../../core/semester/semester';
import { LeistungsStatus, ResultResponse } from '../../core/services/result.service';

/**
 * Regeln für das Leistungsformular (US-57) als reine Funktionen,
 * damit sie ohne Oberfläche testbar sind.
 */

/** Erlaubte Noten bei BESTANDEN. */
export const NOTEN: readonly number[] = [1.0, 1.3, 1.7, 2.0, 2.3, 2.7, 3.0, 3.3, 3.7, 4.0];

/** Mögliche Versuchszahlen (Gesamtzahl aller Versuche einschließlich des aktuellen). */
export const VERSUCHE: readonly number[] = [1, 2, 3, 4];

/** Module mit Wahlangebot (offerCode). */
export const MODULE_MIT_ANGEBOT: readonly string[] = ['B16', 'B26', 'B41', 'B54'];

/** Module mit AWE-Kurs (courseCode, courseTitle). */
export const MODULE_MIT_KURS: readonly string[] = ['B63', 'B64'];

/**
 * Unbenotete Module (benotet = false im Modulkatalog, z. B. das Fachpraktikum B43).
 * Sie bekommen in der Fortschritts-Übersicht keinen Knopf zum Eintragen.
 */
export const MODULE_OHNE_NOTE: readonly string[] = ['B43'];

/**
 * Module, deren notwendige Voraussetzungen auch im selben Semester erfüllt werden dürfen (E28,
 * gleiches_semester im Backend), mit den vorausgesetzten Modulen. Betrifft nur B65: Kolloquium
 * und Bachelorarbeit (B66) schließen gemeinsam das Studium ab. Solange B66 belegt ist, darf B65
 * belegt, aber noch nicht abgeschlossen werden.
 */
export const MODULE_GLEICHES_SEMESTER: Readonly<Record<string, readonly string[]>> = {
  B65: ['B66'],
};

/** Höchstlänge der Veranstaltungsnummer. */
export const MAX_KURSNUMMER = 30;

/** Höchstlänge des Veranstaltungstitels. */
export const MAX_KURSTITEL = 150;

/** Anzahl der Kalendersemester ab dem Startsemester in der Auswahl (deckt auch Teilzeitstudium ab). */
export const ANZAHL_SEMESTER_AUSWAHL = 30;

/**
 * Note, die an das Backend geht: null bei BELEGT und unbenoteten Modulen (z. B. B43),
 * 5,0 bei NICHT_BESTANDEN, sonst die gewählte Note.
 */
export function noteFuer(
  status: LeistungsStatus,
  graded: boolean,
  gewaehlt: number | null,
): number | null {
  if (status === 'BELEGT' || !graded) {
    return null;
  }
  return status === 'NICHT_BESTANDEN' ? 5.0 : gewaehlt;
}

/**
 * Vorgabe für die Versuchszahl: 1 bei neuer Leistung, sonst der gespeicherte Wert.
 * Beim Wechsel von NICHT_BESTANDEN auf BESTANDEN oder BELEGT: gespeicherter Wert + 1, höchstens 4.
 */
export function versuchVorgabe(bestehend: ResultResponse | null, status: LeistungsStatus): number {
  if (!bestehend) {
    return 1;
  }
  const gewechselt = bestehend.status === 'NICHT_BESTANDEN' && status !== 'NICHT_BESTANDEN';
  return gewechselt ? Math.min(bestehend.attempts + 1, 4) : bestehend.attempts;
}

/** Wählbare Versuchszahlen: beim Bearbeiten nicht kleiner als der gespeicherte Wert. */
export function versuchAuswahl(bestehend: ResultResponse | null): number[] {
  const minimum = bestehend?.attempts ?? 1;
  return VERSUCHE.filter((v) => v >= minimum);
}

/**
 * Kalendersemester für die Auswahl, z. B. "WS 2026" (nicht das empfohlene Fachsemester des Moduls).
 * Die Auswahl beginnt beim Startsemester und umfasst ANZAHL_SEMESTER_AUSWAHL Semester.
 * Liegt das Semester einer bestehenden Leistung außerhalb, wird es angehängt, damit es angezeigt wird.
 */
export function semesterAuswahl(startSemester: string | null, bestehendes: string | null): string[] {
  if (!startSemester) {
    return bestehendes ? [bestehendes] : [];
  }
  const start = parseSemester(startSemester);
  let ende = start;
  for (let i = 1; i < ANZAHL_SEMESTER_AUSWAHL; i++) {
    ende = naechstesSemester(ende);
  }
  const liste = semesterBereich(start, ende).map(formatSemester);
  return bestehendes && !liste.includes(bestehendes) ? [...liste, bestehendes] : liste;
}

/** Note als Text mit Komma, z. B. 2,3; ohne Note ein Gedankenstrich. */
export function noteText(note: number | null): string {
  return note === null ? '–' : note.toFixed(1).replace('.', ',');
}

/** Lesbare Anzeigetexte der Leistungsstatus (die Enum-Werte bleiben für API und CSS unverändert). */
export const STATUS_TEXT: Record<LeistungsStatus, string> = {
  BELEGT: 'Belegt',
  BESTANDEN: 'Bestanden',
  NICHT_BESTANDEN: 'Nicht bestanden',
};
