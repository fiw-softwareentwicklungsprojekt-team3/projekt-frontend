import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { AuthService } from '../../core/services/auth.service';
import { ProfileService } from '../../core/services/profile.service';
import { ApiFehler } from '../../core/services/registration.service';

const STANDARD_LP_GRENZE = 30;

/** Liefert die letzten Wintersemester, z. B. ["WS 2021", ..., "WS 2026"]. */
function mehereWintersemester(startSem?: string | null, anzahl = 8, heute = new Date()): string[] {
  const aktuell = heute.getMonth() >= 9 ? heute.getFullYear() : heute.getFullYear() - 1;
  const options = Array.from({ length: anzahl }, (_, i) => `WS ${aktuell - (anzahl - 1) + i}`);
  if (startSem && !options.includes(startSem)) {
    options.unshift(startSem);
  }
  return options;
}

/**
 * Profilseite: Zeigt E-Mail und Rolle der angemeldeten Person.
 * Studierende können Startsemester und persönliche LP-Grenze über PUT /api/me ändern.
 */
@Component({
  selector: 'app-profile',
  standalone: true,
  imports: [
    FormsModule,
    MatCardModule,
    MatButtonModule,
    MatIconModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatSnackBarModule,
  ],
  template: `
    <section class="page-container">
      <h1>Mein Profil</h1>

      <mat-card class="profile-card">
        <mat-card-header>
          <div mat-card-avatar class="profile-avatar">
            <mat-icon>account_circle</mat-icon>
          </div>
          <mat-card-title>Kontoinformationen</mat-card-title>
          <mat-card-subtitle>{{ rolleLabel() }}</mat-card-subtitle>
        </mat-card-header>

        <mat-card-content class="profile-content">
          <!-- E-Mail (nur Anzeige) -->
          <div class="info-row">
            <mat-icon class="info-icon">email</mat-icon>
            <div class="info-text">
              <span class="info-label">E-Mail-Adresse</span>
              <span class="info-value">{{ authService.email() }}</span>
            </div>
          </div>

          <!-- Rolle (nur Anzeige) -->
          <div class="info-row">
            <mat-icon class="info-icon">badge</mat-icon>
            <div class="info-text">
              <span class="info-label">Rolle</span>
              <span class="info-value">{{ rolleLabel() }}</span>
            </div>
          </div>

          <!-- Startsemester (nur für Studierende, änderbar) -->
          @if (authService.aktuelleRolle() === 'STUDIERENDE') {
            <form #f="ngForm" class="semester-form" (submit)="$event.preventDefault()">
              <mat-form-field appearance="outline" subscriptSizing="dynamic" class="semester-field">
                <mat-label>Startsemester</mat-label>
                <mat-select
                  name="startSemester"
                  [(ngModel)]="gewaehlteSemester"
                  (ngModelChange)="startsemesterFehler.set('')"
                  required
                >
                  @for (sem of semesterOptions; track sem) {
                    <mat-option [value]="sem">{{ sem }}</mat-option>
                  }
                </mat-select>
              </mat-form-field>

              @if (startsemesterFehler()) {
                <p class="field-error" role="alert">{{ startsemesterFehler() }}</p>
              }

              @if (allgemeinerFehler()) {
                <p class="allgemeiner-fehler" role="alert">{{ allgemeinerFehler() }}</p>
              }

              <button
                mat-flat-button
                type="button"
                class="speichern-btn"
                [disabled]="laedt() || f.invalid"
                (click)="startsemesterSpeichern()"
              >
                <mat-icon>save</mat-icon>
                {{ laedt() ? 'Wird gespeichert …' : 'Startsemester speichern' }}
              </button>
            </form>

            <section class="lp-grenze-section" aria-labelledby="lp-grenze-titel">
              <h2 id="lp-grenze-titel">LP-Grenze pro Semester</h2>
              @if (lpGrenzeLaedt()) {
                <p role="status">Profileinstellung wird geladen …</p>
              } @else if (profilFehler()) {
                <p class="allgemeiner-fehler" role="alert">{{ profilFehler() }}</p>
              } @else {
                <p class="lp-grenze-status" aria-live="polite">
                  @if (eigeneLpGrenze() === null) {
                    Es gilt der Standard von {{ standardLpGrenze }} LP.
                  } @else {
                    Deine eigene Grenze: {{ eigeneLpGrenze() }} LP.
                  }
                </p>

                <form class="lp-grenze-form" (submit)="$event.preventDefault()">
                  <mat-form-field appearance="outline" subscriptSizing="dynamic" class="semester-field">
                    <mat-label>Maximale LP pro Semester</mat-label>
                    <input
                      matInput
                      type="number"
                      inputmode="numeric"
                      name="maxLpPerSemester"
                      [(ngModel)]="gewaehlteLpGrenze"
                      #lpGrenze="ngModel"
                      min="15"
                      max="35"
                      step="1"
                      required
                      (ngModelChange)="lpGrenzeFehler.set('')"
                    />
                    <mat-hint>Gib einen Wert zwischen 15 und 35 LP ein.</mat-hint>
                  </mat-form-field>

                  @if (lpGrenzeFehler()) {
                    <p class="field-error" role="alert">{{ lpGrenzeFehler() }}</p>
                  }

                  <div class="lp-grenze-aktionen">
                    <button
                      mat-flat-button
                      type="button"
                      class="speichern-btn"
                      [disabled]="laedt() || lpGrenze.invalid"
                      (click)="lpGrenzeSpeichern()"
                    >
                      <mat-icon>save</mat-icon>
                      {{ laedt() ? 'Wird gespeichert …' : 'LP-Grenze speichern' }}
                    </button>
                    <button
                      mat-button
                      type="button"
                      [disabled]="laedt()"
                      (click)="standardGrenzeVerwenden()"
                    >
                      Standard verwenden
                    </button>
                  </div>
                </form>
              }
            </section>
          }
        </mat-card-content>
      </mat-card>
    </section>
  `,
  styles: [`
    @use '../../../styles/breakpoints' as bp;

    .page-container {
      max-width: 600px;
      margin: 2rem auto;
      padding: 0 1rem;
    }

    h1 {
      margin-bottom: 1.5rem;
    }

    .profile-card {
      padding: 0.5rem 0;
    }

    .profile-avatar {
      display: flex;
      align-items: center;
      justify-content: center;
      background: var(--htw-green, var(--mat-sys-primary));
      border-radius: 50%;
      width: 40px;
      height: 40px;
    }

    .profile-avatar mat-icon {
      color: white;
    }

    .profile-content {
      display: flex;
      flex-direction: column;
      gap: 1.25rem;
      padding: 1rem 1rem 0;
    }

    .info-row {
      display: flex;
      align-items: center;
      gap: 0.75rem;
    }

    .info-icon {
      color: var(--htw-green, var(--mat-sys-primary));
      flex-shrink: 0;
    }

    .info-text {
      display: flex;
      flex-direction: column;
      min-width: 0;
    }

    .info-label {
      font-size: 0.75rem;
      color: rgba(0, 0, 0, 0.6);
      line-height: 1.2;
    }

    .info-value {
      font-size: 1rem;
      font-weight: 500;
      overflow-wrap: anywhere;
    }

    .semester-form {
      display: flex;
      flex-direction: column;
      gap: 1rem;
      margin-top: 0.5rem;
    }

    .semester-field {
      width: 100%;
    }

    .lp-grenze-section {
      display: flex;
      flex-direction: column;
      gap: 0.75rem;
      margin-top: 0.5rem;
    }

    .lp-grenze-section h2 {
      margin: 0;
      font-size: 1.125rem;
    }

    .lp-grenze-status {
      margin: 0;
    }

    .lp-grenze-form {
      display: flex;
      flex-direction: column;
      gap: 1rem;
    }

    .lp-grenze-aktionen {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.5rem;
    }

    .speichern-btn {
      align-self: flex-start;
      background-color: var(--htw-green, var(--mat-sys-primary)) !important;
      color: white !important;
      font-weight: 600;
    }

    .field-error {
      color: var(--status-gesperrt, #d32f2f);
      font-size: 0.875rem;
      margin: 0;
      overflow-wrap: break-word;
    }

    .allgemeiner-fehler {
      color: var(--status-gesperrt, #d32f2f);
      font-size: 0.875rem;
      margin: 0;
      overflow-wrap: break-word;
    }

    @include bp.mobile {
      .page-container {
        margin: 0;
        padding: 0;
      }

      input[type='number'] {
        font-size: 16px;
      }

      h1 {
        margin-bottom: 1rem;
        font-size: 1.5rem;
      }

      .speichern-btn {
        align-self: stretch;
      }
    }
  `],
})
export class ProfileComponent implements OnInit {
  protected readonly authService = inject(AuthService);
  private readonly profileService = inject(ProfileService);
  private readonly snackBar = inject(MatSnackBar);

  protected readonly standardLpGrenze = STANDARD_LP_GRENZE;
  protected semesterOptions = mehereWintersemester(this.authService.startSemester());
  protected gewaehlteSemester = this.authService.startSemester() ?? this.semesterOptions.at(-1) ?? '';
  protected gewaehlteLpGrenze = this.authService.maxLpPerSemester() ?? STANDARD_LP_GRENZE;

  protected readonly laedt = signal(false);
  protected readonly lpGrenzeLaedt = signal(true);
  protected readonly eigeneLpGrenze = signal<number | null>(null);
  protected readonly startsemesterFehler = signal('');
  protected readonly lpGrenzeFehler = signal('');
  protected readonly allgemeinerFehler = signal('');
  protected readonly profilFehler = signal('');

  ngOnInit(): void {
    this.profileService.getMe().subscribe({
      next: (antwort) => {
        this.authService.aktuelleRolle.set(antwort.role);
        this.authService.email.set(antwort.email);
        this.authService.startSemester.set(antwort.startSemester ?? null);
        const eigeneLpGrenze = antwort.maxLpPerSemesterCustom
          ? antwort.maxLpPerSemester
          : null;
        this.authService.maxLpPerSemester.set(eigeneLpGrenze);
        this.semesterOptions = mehereWintersemester(antwort.startSemester);
        this.gewaehlteSemester =
          antwort.startSemester ?? this.semesterOptions.at(-1) ?? '';
        this.setzeLpGrenze(eigeneLpGrenze);
        this.lpGrenzeLaedt.set(false);
      },
      error: () => {
        this.lpGrenzeLaedt.set(false);
        this.profilFehler.set('Deine Profileinstellungen konnten nicht geladen werden.');
      },
    });
  }

  /** Liefert den angezeigten Namen der Rolle. */
  protected rolleLabel(): string {
    const rolle = this.authService.aktuelleRolle();
    if (rolle === 'STUDIERENDE') return 'Studierende:r';
    if (rolle === 'PROFESSOR_IN') return 'Lehrende:r';
    return '';
  }

  /** Sendet PUT /api/me mit dem gewählten Startsemester. */
  protected startsemesterSpeichern(): void {
    this.laedt.set(true);
    this.startsemesterFehler.set('');
    this.allgemeinerFehler.set('');

    this.profileService.updateMe({ startSemester: this.gewaehlteSemester }).subscribe({
      next: (antwort) => {
        this.laedt.set(false);
        // AuthService-Signal aktualisieren, damit Header & App den neuen Stand zeigen.
        this.authService.startSemester.set(antwort.startSemester);
        this.snackBar.open('Startsemester erfolgreich gespeichert!', 'OK', { duration: 4000 });
      },
      error: (fehler: HttpErrorResponse) => {
        this.laedt.set(false);
        this.fehlerZuordnen(fehler, 'startSemester');
      },
    });
  }

  protected lpGrenzeSpeichern(): void {
    if (
      !Number.isInteger(this.gewaehlteLpGrenze) ||
      this.gewaehlteLpGrenze < 15 ||
      this.gewaehlteLpGrenze > 35
    ) {
      this.lpGrenzeFehler.set('Gib eine ganze Zahl zwischen 15 und 35 LP ein.');
      return;
    }
    this.lpGrenzeAendern(this.gewaehlteLpGrenze);
  }

  protected standardGrenzeVerwenden(): void {
    this.lpGrenzeAendern(null);
  }

  private lpGrenzeAendern(grenze: number | null): void {
    this.laedt.set(true);
    this.lpGrenzeFehler.set('');
    this.allgemeinerFehler.set('');
    this.profilFehler.set('');

    this.profileService.updateMe({ maxLpPerSemester: grenze }).subscribe({
      next: (antwort) => {
        const eigeneLpGrenze = antwort.maxLpPerSemesterCustom
          ? antwort.maxLpPerSemester
          : null;
        this.authService.maxLpPerSemester.set(eigeneLpGrenze);
        this.setzeLpGrenze(eigeneLpGrenze);
        this.laedt.set(false);
        this.snackBar.open('LP-Grenze erfolgreich gespeichert!', 'OK', { duration: 4000 });
      },
      error: (fehler: HttpErrorResponse) => {
        this.laedt.set(false);
        this.fehlerZuordnen(fehler, 'maxLpPerSemester');
      },
    });
  }

  private setzeLpGrenze(grenze: number | null): void {
    this.eigeneLpGrenze.set(grenze);
    this.gewaehlteLpGrenze = grenze ?? STANDARD_LP_GRENZE;
  }

  private fehlerZuordnen(
    fehler: HttpErrorResponse,
    feld: 'startSemester' | 'maxLpPerSemester',
  ): void {
    const body = fehler.error as ApiFehler | null;

    const feldFehler =
      body?.errors?.find((e) => e.field === feld)?.message ??
      (body?.field === feld ? body.message : undefined);
    if (feldFehler) {
      this.setFeldFehler(feld, feldFehler);
      return;
    }

    if (fehler.status === 0) {
      this.allgemeinerFehler.set('Der Server ist gerade nicht erreichbar. Bitte später erneut versuchen.');
      return;
    }

    // Eine Validierungsantwort ohne feldspezifische Details bleibt beim bearbeiteten Feld.
    if (body?.message) {
      if (fehler.status === 400) {
        this.setFeldFehler(feld, body.message);
        return;
      }
      this.allgemeinerFehler.set(body.message);
      return;
    }

    this.allgemeinerFehler.set('Speichern nicht möglich. Bitte später erneut versuchen.');
  }

  private setFeldFehler(feld: 'startSemester' | 'maxLpPerSemester', meldung: string): void {
    if (feld === 'startSemester') {
      this.startsemesterFehler.set(meldung);
    } else {
      this.lpGrenzeFehler.set(meldung);
    }
  }
}
