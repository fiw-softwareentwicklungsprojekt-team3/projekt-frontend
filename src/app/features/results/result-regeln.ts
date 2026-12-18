import {
  aktuellesSemester,
  formatSemester,
  parseSemester,
  passtZumTurnus,
  semesterBereich,
  Turnus,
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

/** Höchstlänge der Veranstaltungsnummer. */
export const MAX_KURSNUMMER = 30;

/** Höchstlänge des Veranstaltungstitels. */
export const MAX_KURSTITEL = 150;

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
 *
 * - Eine Leistung ist ein Ergebnis mit Note und liegt nie in der Zukunft: Die Auswahl reicht vom
 *   Startsemester bis zum aktuellen Semester (E18) und wächst mit der Zeit von selbst.
 * - Ohne feste Anzahl, passt also auch für ein Teilzeitstudium. Vor dem Startsemester lehnt das
 *   Backend ab (E31); liegt das Startsemester in der Zukunft, ist die Auswahl leer.
 * - Nur Semester im Turnus des Moduls (WS, SS oder beide), wie im Plan (E32).
 * - Liegt das Semester einer bestehenden Leistung außerhalb, wird es angehängt, damit es angezeigt wird.
 */
export function semesterAuswahl(
  startSemester: string | null,
  bestehendes: string | null,
  turnus: Turnus = 'BEIDE',
  heute = new Date(),
): string[] {
  if (!startSemester) {
    return bestehendes ? [bestehendes] : [];
  }
  const liste = semesterBereich(parseSemester(startSemester), aktuellesSemester(heute))
    .map(formatSemester)
    .filter((s) => passtZumTurnus(turnus, s));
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
