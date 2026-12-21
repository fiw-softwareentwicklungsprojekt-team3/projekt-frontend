import { DragDropModule } from '@angular/cdk/drag-drop';
import { Component, computed, input, output, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatSelectChange, MatSelectModule } from '@angular/material/select';
import { PlanEntryDto } from '../../core/services/plan.service';
import { ResultResponse } from '../../core/services/result.service';
import {
  Turnus,
  formatSemester,
  naechstesSemester,
  parseSemester,
  passtZumTurnus,
} from '../../core/semester/semester';

/**
 * Ein Modul in einer Semesterspalte (US-40): Name, LP, gewähltes Angebot,
 * bestanden-Markierung, Verstöße, Verschieben und Entfernen mit Bestätigung.
 * Die Komponente ruft selbst keine API auf, sondern meldet Aktionen an die Seite.
 */
@Component({
  selector: 'app-plan-entry',
  standalone: true,
  imports: [DragDropModule, MatButtonModule, MatFormFieldModule, MatIconModule, MatSelectModule],
  template: `
    <article
      class="eintrag"
      [class.eintrag--bestanden]="bestanden()"
      [class.eintrag--fehler]="!eintrag().prerequisitesMet"
    >
      <div class="kopf">
        <div class="kopf-links">
          @if (ziehbar()) {
            <mat-icon class="grip" cdkDragHandle aria-hidden="true" title="Zum Verschieben ziehen"
              >drag_indicator</mat-icon
            >
          }
          <strong>{{ eintrag().moduleCode }}</strong>
          <span class="lp">{{ eintrag().lp }} LP</span>
          @if (bestanden()) {
            <span class="badge-bestanden"><mat-icon inline>check_circle</mat-icon> bestanden</span>
          }
        </div>
        <span class="fachsemester" title="Empfohlenes Fachsemester laut StuPO">
          FS {{ eintrag().recommendedSemester }}
        </span>
      </div>
      <div class="name">{{ eintrag().moduleName }}</div>
      @if (auswahlText(); as text) {
        <div class="auswahl">{{ text }}</div>
      }

      @if (eintrag().violations.length > 0) {
        <ul class="verstoesse">
          @for (v of eintrag().violations; track $index) {
            <li class="verstoss" [class]="'verstoss--' + v.severity">
              <span class="schwere">{{ v.severity }}</span> {{ v.message }}
            </li>
          }
        </ul>
      }

      @if (bestaetigen()) {
        <div class="bestaetigung" role="alertdialog" aria-label="Entfernen bestätigen">
          <span>{{ eintrag().moduleCode }} wirklich aus dem Plan entfernen?</span>
          <button mat-flat-button type="button" class="ja" (click)="entfernenBestaetigt()">
            Entfernen
          </button>
          <button mat-button type="button" (click)="bestaetigen.set(false)">Abbrechen</button>
        </div>
      } @else {
        <div class="aktionen">
          <div class="aktionen-zeile">
            <button
              mat-button
              type="button"
              class="leistung"
              [disabled]="gesperrt()"
              (click)="leistungOeffnen.emit()"
            >
              {{ leistung() ? 'Leistung bearbeiten' : 'Leistung eintragen' }}
            </button>
            <button
              mat-icon-button
              type="button"
              [disabled]="gesperrt()"
              (click)="bestaetigen.set(true)"
              [attr.aria-label]="eintrag().moduleCode + ' entfernen'"
              title="Aus dem Plan entfernen"
            >
              <mat-icon>delete</mat-icon>
            </button>
          </div>
          <mat-form-field appearance="outline" subscriptSizing="dynamic" class="verschieben">
            <mat-label>Verschieben nach</mat-label>
            <mat-select
              [value]="null"
              [disabled]="gesperrt() || zielSemester().length === 0"
              (selectionChange)="zielGewaehlt($event)"
              [attr.aria-label]="eintrag().moduleCode + ' verschieben'"
            >
              @for (s of zielSemester(); track s) {
                <mat-option [value]="s">{{ s }}</mat-option>
              }
            </mat-select>
          </mat-form-field>
        </div>
      }
    </article>
  `,
  styles: [
    `
      @use '../../../styles/breakpoints' as bp;

      :host {
        display: block;
      }
      /* Farben aus den Design-Regeln (E10.1, styles.scss):
         FEHLER = --status-gesperrt (Rot), WARNUNG = --status-warnung (Orange),
         HINWEIS = --status-belegt (Blau), bestanden = --status-bestanden (Grün) */
      .eintrag {
        background: white;
        border: 1px solid #ddd;
        border-left: 4px solid var(--status-offen);
        border-radius: 6px;
        padding: 0.5rem 0.6rem;
        display: flex;
        flex-direction: column;
        gap: 0.25rem;
      }
      .eintrag--fehler {
        border-left-color: var(--status-gesperrt);
      }
      .eintrag--bestanden {
        border-left-color: var(--status-bestanden);
      }
      .kopf {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 0.5rem;
      }
      .kopf-links {
        display: flex;
        align-items: center;
        flex-wrap: wrap;
      }
      .grip {
        box-sizing: content-box;
        font-size: 18px;
        width: 18px;
        height: 18px;
        line-height: 18px;
        padding: 4px;
        margin: -4px 2px -4px -6px;
        color: #999;
        flex-shrink: 0;
        cursor: grab;
      }
      .grip:active {
        cursor: grabbing;
      }
      :host.cdk-drag-disabled .grip {
        cursor: default;
      }
      .eintrag:hover .grip {
        color: #555;
      }
      .lp,
      .fachsemester,
      .auswahl {
        font-size: 0.8rem;
        color: #555;
      }
      .lp {
        margin-left: 0.4rem;
      }
      .name {
        font-size: 0.9rem;
      }
      .badge-bestanden {
        margin-left: 0.4rem;
        font-size: 0.75rem;
        color: var(--htw-green-dark);
        font-weight: 500;
      }
      .verstoesse {
        list-style: none;
        margin: 0.2rem 0 0;
        padding: 0;
        display: flex;
        flex-direction: column;
        gap: 0.2rem;
      }
      .verstoss {
        font-size: 0.8rem;
        padding: 0.2rem 0.4rem;
        border-radius: 4px;
        border-left: 3px solid;
      }
      .schwere {
        font-weight: 600;
        font-size: 0.7rem;
      }
      .verstoss--FEHLER {
        border-color: var(--status-gesperrt);
        background: #fdecea;
      }
      .verstoss--FEHLER .schwere {
        color: var(--status-gesperrt);
      }
      .verstoss--WARNUNG {
        border-color: var(--status-warnung);
        background: #fff1e6;
      }
      .verstoss--WARNUNG .schwere {
        color: #b34200;
      }
      .verstoss--HINWEIS {
        border-color: var(--status-belegt);
        background: #e6f3fb;
      }
      .verstoss--HINWEIS .schwere {
        color: #005c94;
      }
      .aktionen {
        display: flex;
        flex-direction: column;
        gap: 0.35rem;
        margin-top: 0.25rem;
      }
      .aktionen-zeile {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 0.25rem;
      }
      .verschieben {
        width: 100%;
      }
      .bestaetigung {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 0.25rem;
        margin-top: 0.25rem;
        font-size: 0.85rem;
      }
      .bestaetigung .ja {
        background: var(--status-gesperrt);
        color: white;
      }
      @include bp.mobile {
        .kopf,
        .aktionen-zeile {
          flex-wrap: wrap;
        }
        .name,
        .auswahl,
        .verstoss,
        .bestaetigung {
          overflow-wrap: anywhere;
        }
        .aktionen-zeile > button {
          min-height: 44px;
        }
        .aktionen-zeile > button[mat-icon-button] {
          width: 44px;
          height: 44px;
        }
        .verschieben mat-select {
          font-size: 16px;
        }
        .bestaetigung button {
          min-height: 44px;
        }
      }
    `,
  ],
})
export class PlanEntryComponent {
  readonly eintrag = input.required<PlanEntryDto>();
  /** Plansemester, in dem der Eintrag steht. */
  readonly semester = input.required<string>();
  /** Alle angezeigten Semesterspalten, Grundlage für die Verschiebe-Auswahl. */
  readonly spalten = input.required<string[]>();
  /** Turnus aus dem Katalog; null, wenn unbekannt (dann sind alle Semester erlaubt). */
  readonly turnus = input<Turnus | null>(null);
  readonly bestanden = input(false);
  /** Bestehende Leistung zum Modul; null, wenn noch keine eingetragen ist. */
  readonly leistung = input<ResultResponse | null>(null);
  /** true, solange eine Aktion läuft; sperrt die Bedienelemente. */
  readonly gesperrt = input(false);
  /** true ab 600 px: zeigt das Grip-Symbol als Hinweis auf Drag-and-drop. */
  readonly ziehbar = input(false);

  readonly verschieben = output<string>();
  readonly entfernen = output<void>();
  /** Wunsch, die Leistung einzutragen oder zu bearbeiten (öffnet den Dialog in der Seite). */
  readonly leistungOeffnen = output<void>();

  /** true, solange die Rückfrage „Wirklich entfernen?“ sichtbar ist. */
  readonly bestaetigen = signal(false);

  /**
   * Nur Semester mit passendem Turnus, ohne das aktuelle.
   * Passt die letzte Spalte nicht zum Turnus (z. B. WS-Modul, letzte Spalte SS 2027),
   * kommt das Semester danach dazu, damit man auch über die angezeigten Spalten
   * hinaus verschieben kann. Nach dem PUT lädt die Seite neu und zeigt die neue Spalte.
   */
  readonly zielSemester = computed(() => {
    const turnus = this.turnus() ?? 'BEIDE';
    const spalten = this.spalten();
    const letzte = spalten.at(-1);
    const kandidaten =
      letzte && !passtZumTurnus(turnus, letzte)
        ? [...spalten, formatSemester(naechstesSemester(parseSemester(letzte)))]
        : spalten;
    return kandidaten.filter((s) => s !== this.semester() && passtZumTurnus(turnus, s));
  });

  /** Angebot oder freie Veranstaltung als eine Zeile, oder null. */
  readonly auswahlText = computed(() => {
    const e = this.eintrag();
    if (e.offerCode) {
      return e.offerName ? `${e.offerCode} – ${e.offerName}` : e.offerCode;
    }
    // Bei B63/B64 sind Kursnummer und Titel einzeln optional, also beide prüfen.
    if (e.courseCode || e.courseTitle) {
      return [e.courseCode, e.courseTitle].filter(Boolean).join(' – ');
    }
    return null;
  });

  /**
   * Meldet das gewählte Zielsemester und setzt die Auswahl sofort zurück.
   * Sonst bliebe das Semester nach einem abgelehnten PUT stehen, und ein zweiter Klick
   * auf dasselbe Semester löste kein selectionChange mehr aus.
   */
  zielGewaehlt(event: MatSelectChange): void {
    const ziel = event.value as string | null;
    event.source.value = null;
    if (ziel) {
      this.verschieben.emit(ziel);
    }
  }

  entfernenBestaetigt(): void {
    this.bestaetigen.set(false);
    this.entfernen.emit();
  }
}
