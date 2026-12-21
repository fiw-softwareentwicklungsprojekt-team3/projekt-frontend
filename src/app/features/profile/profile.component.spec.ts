import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatSnackBarModule } from '@angular/material/snack-bar';
import { provideAnimationsAsync } from '@angular/platform-browser/animations/async';
import { provideRouter } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { ProfileComponent } from './profile.component';

describe('ProfileComponent', () => {
  let fixture: ComponentFixture<ProfileComponent>;
  let authService: AuthService;
  let httpMock: HttpTestingController;

  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [ProfileComponent, MatSnackBarModule],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        provideAnimationsAsync(),
      ],
    }).compileComponents();

    authService = TestBed.inject(AuthService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  function profilLaden(
    maxLpPerSemester = 30,
    maxLpPerSemesterCustom = false,
  ): void {
    const req = httpMock.expectOne({ method: 'GET', url: '/api/me' });
    req.flush({
      id: 1,
      email: authService.email(),
      role: authService.aktuelleRolle() ?? 'STUDIERENDE',
      startSemester: authService.startSemester(),
      maxLpPerSemester,
      maxLpPerSemesterCustom,
    });
    fixture.detectChanges();
  }

  it('sollte E-Mail, Rolle und das Startsemester-Formular für Studierende anzeigen', () => {
    authService.aktuelleRolle.set('STUDIERENDE');
    authService.email.set('s12345@student.htw-berlin.de');
    authService.startSemester.set('WS 2024');

    fixture = TestBed.createComponent(ProfileComponent);
    fixture.detectChanges();
    profilLaden();

    const text = (fixture.nativeElement as HTMLElement).textContent;
    expect(text).toContain('s12345@student.htw-berlin.de');
    expect(text).toContain('Studierende:r');
    expect(fixture.nativeElement.querySelector('.semester-form')).toBeTruthy();
  });

  it('sollte E-Mail und Rolle für Lehrende anzeigen, aber kein Startsemester-Formular', () => {
    authService.aktuelleRolle.set('PROFESSOR_IN');
    authService.email.set('prof@htw-berlin.de');
    authService.startSemester.set(null);

    fixture = TestBed.createComponent(ProfileComponent);
    fixture.detectChanges();
    profilLaden();

    const text = (fixture.nativeElement as HTMLElement).textContent;
    expect(text).toContain('prof@htw-berlin.de');
    expect(text).toContain('Lehrende:r');
    expect(fixture.nativeElement.querySelector('.semester-form')).toBeNull();
  });

  it('sollte das gewählte Startsemester über PUT /api/me speichern und das Signal in AuthService aktualisieren', async () => {
    authService.aktuelleRolle.set('STUDIERENDE');
    authService.email.set('s12345@student.htw-berlin.de');
    authService.startSemester.set('WS 2024');

    fixture = TestBed.createComponent(ProfileComponent);
    fixture.detectChanges();
    profilLaden();
    await fixture.whenStable();

    fixture.componentInstance['gewaehlteSemester'] = 'WS 2025';
    fixture.detectChanges();

    const submitBtn = fixture.nativeElement.querySelector('.speichern-btn') as HTMLButtonElement;
    submitBtn.click();
    fixture.detectChanges();

    const req = httpMock.expectOne('/api/me');
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({ startSemester: 'WS 2025' });

    req.flush({
      id: 1,
      email: 's12345@student.htw-berlin.de',
      role: 'STUDIERENDE',
      startSemester: 'WS 2025',
      maxLpPerSemester: 30,
      maxLpPerSemesterCustom: false,
    });
    fixture.detectChanges();

    expect(authService.startSemester()).toBe('WS 2025');
  });

  it('sollte Backend-Fehlermeldung (body.message) am Feld anzeigen', async () => {
    authService.aktuelleRolle.set('STUDIERENDE');
    authService.email.set('s12345@student.htw-berlin.de');
    authService.startSemester.set('WS 2024');

    fixture = TestBed.createComponent(ProfileComponent);
    fixture.detectChanges();
    profilLaden();
    await fixture.whenStable();

    const submitBtn = fixture.nativeElement.querySelector('.speichern-btn') as HTMLButtonElement;
    submitBtn.click();

    const req = httpMock.expectOne('/api/me');
    req.flush(
      {
        message: 'Startsemester kann nicht geändert werden, da bereits Leistungen vorliegen.',
      },
      { status: 400, statusText: 'Bad Request' },
    );
    fixture.detectChanges();

    const fehlerEl = fixture.nativeElement.querySelector('.field-error');
    expect(fehlerEl).toBeTruthy();
    expect(fehlerEl.textContent).toContain('Startsemester kann nicht geändert werden, da bereits Leistungen vorliegen.');
  });

  it("sollte Feldfehler aus errors[] (400) am Feld statt der allgemeinen message anzeigen", async () => {
    authService.aktuelleRolle.set("STUDIERENDE");
    authService.email.set("s12345@student.htw-berlin.de");
    authService.startSemester.set("WS 2024");

    fixture = TestBed.createComponent(ProfileComponent);
    fixture.detectChanges();
    profilLaden();
    await fixture.whenStable();

    const submitBtn = fixture.nativeElement.querySelector(".speichern-btn") as HTMLButtonElement;
    submitBtn.click();

    const req = httpMock.expectOne("/api/me");
    req.flush(
      {
        message: "Die Eingabe ist ungültig. Bitte prüfe die markierten Felder.",
        errors: [{ field: "startSemester", message: "Ungültiges Startsemester" }],
      },
      { status: 400, statusText: "Bad Request" },
    );
    fixture.detectChanges();

    const fehlerEl = fixture.nativeElement.querySelector(".field-error");
    expect(fehlerEl).toBeTruthy();
    expect(fehlerEl.textContent).toContain("Ungültiges Startsemester");
    expect(fehlerEl.textContent).not.toContain("Die Eingabe ist ungültig");
  });

  it("sollte bei Status 0 (Server nicht erreichbar) die allgemeine Fehlermeldung anzeigen", async () => {
    authService.aktuelleRolle.set("STUDIERENDE");
    authService.email.set("s12345@student.htw-berlin.de");
    authService.startSemester.set("WS 2024");

    fixture = TestBed.createComponent(ProfileComponent);
    fixture.detectChanges();
    profilLaden();
    await fixture.whenStable();

    const submitBtn = fixture.nativeElement.querySelector(".speichern-btn") as HTMLButtonElement;
    submitBtn.click();

    const req = httpMock.expectOne("/api/me");
    req.error(new ProgressEvent("error"), { status: 0, statusText: "Unknown Error" });
    fixture.detectChanges();

    const text = fixture.nativeElement.textContent;
    expect(text).toContain("Der Server ist gerade nicht erreichbar");
  });

  it('lädt eine eigene LP-Grenze aus GET /api/me und zeigt sie an', async () => {
    authService.aktuelleRolle.set('STUDIERENDE');
    authService.email.set('s12345@student.htw-berlin.de');
    authService.startSemester.set('WS 2024');

    fixture = TestBed.createComponent(ProfileComponent);
    fixture.detectChanges();
    profilLaden(22, true);
    await fixture.whenStable();
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Deine eigene Grenze: 22 LP.');
    expect((fixture.nativeElement.querySelector('[name="maxLpPerSemester"]') as HTMLInputElement).value)
      .toBe('22');
    expect(authService.maxLpPerSemester()).toBe(22);
  });

  it('zeigt den Standardwert aus GET /api/me an, wenn 30 LP nicht individuell gesetzt sind', async () => {
    authService.aktuelleRolle.set('STUDIERENDE');

    fixture = TestBed.createComponent(ProfileComponent);
    fixture.detectChanges();
    profilLaden(30, false);
    await fixture.whenStable();
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Es gilt der Standard von 30 LP.');
    expect((fixture.nativeElement.querySelector('[name="maxLpPerSemester"]') as HTMLInputElement).value)
      .toBe('30');
  });

  it('zeigt beim Fehlschlag von GET /api/me keinen unbestätigten Standardwert an', () => {
    authService.aktuelleRolle.set('STUDIERENDE');

    fixture = TestBed.createComponent(ProfileComponent);
    fixture.detectChanges();
    httpMock.expectOne({ method: 'GET', url: '/api/me' }).flush(
      { message: 'Nicht erreichbar.' },
      { status: 500, statusText: 'Internal Server Error' },
    );
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain(
      'Deine Profileinstellungen konnten nicht geladen werden.',
    );
    expect(fixture.nativeElement.querySelector('[name="maxLpPerSemester"]')).toBeNull();
    expect(fixture.nativeElement.textContent).not.toContain('Standard von 30 LP');
  });

  it('beschränkt die LP-Grenze auf ganze Zahlen zwischen 15 und 35', () => {
    authService.aktuelleRolle.set('STUDIERENDE');

    fixture = TestBed.createComponent(ProfileComponent);
    fixture.detectChanges();
    profilLaden();

    const input = fixture.nativeElement.querySelector(
      '[name="maxLpPerSemester"]',
    ) as HTMLInputElement;
    expect(input.min).toBe('15');
    expect(input.max).toBe('35');
    expect(input.step).toBe('1');
    expect(input.getAttribute('inputmode')).toBe('numeric');

    fixture.componentInstance['gewaehlteLpGrenze'] = 14;
    fixture.componentInstance['lpGrenzeSpeichern']();

    expect(fixture.componentInstance['lpGrenzeFehler']()).toContain('zwischen 15 und 35');
    httpMock.expectNone({ method: 'PUT', url: '/api/me' });
  });

  it('speichert eine LP-Grenze und setzt sie mit null auf den Standard zurück', () => {
    authService.aktuelleRolle.set('STUDIERENDE');
    authService.email.set('s12345@student.htw-berlin.de');

    fixture = TestBed.createComponent(ProfileComponent);
    fixture.detectChanges();
    profilLaden(20);

    fixture.componentInstance['gewaehlteLpGrenze'] = 24;
    fixture.componentInstance['lpGrenzeSpeichern']();
    const saveReq = httpMock.expectOne({ method: 'PUT', url: '/api/me' });
    expect(saveReq.request.body).toEqual({ maxLpPerSemester: 24 });
    saveReq.flush({
      id: 1,
      email: 's12345@student.htw-berlin.de',
      role: 'STUDIERENDE',
      startSemester: 'WS 2024',
      maxLpPerSemester: 24,
      maxLpPerSemesterCustom: true,
    });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Deine eigene Grenze: 24 LP.');

    fixture.componentInstance['standardGrenzeVerwenden']();
    const resetReq = httpMock.expectOne({ method: 'PUT', url: '/api/me' });
    expect(resetReq.request.body).toEqual({ maxLpPerSemester: null });
    resetReq.flush({
      id: 1,
      email: 's12345@student.htw-berlin.de',
      role: 'STUDIERENDE',
      startSemester: 'WS 2024',
      maxLpPerSemester: 30,
      maxLpPerSemesterCustom: false,
    });
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Es gilt der Standard von 30 LP.');
    expect(authService.maxLpPerSemester()).toBeNull();
  });

  it('zeigt einen 400-Fehler für die LP-Grenze am Feld an', () => {
    authService.aktuelleRolle.set('STUDIERENDE');

    fixture = TestBed.createComponent(ProfileComponent);
    fixture.detectChanges();
    profilLaden();
    fixture.componentInstance['lpGrenzeSpeichern']();

    httpMock.expectOne({ method: 'PUT', url: '/api/me' }).flush(
      {
        message: 'Eingabe ungültig.',
        errors: [{ field: 'maxLpPerSemester', message: 'Grenze muss zwischen 15 und 35 liegen.' }],
      },
      { status: 400, statusText: 'Bad Request' },
    );
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.lp-grenze-section .field-error')?.textContent)
      .toContain('Grenze muss zwischen 15 und 35 liegen.');
  });
});
