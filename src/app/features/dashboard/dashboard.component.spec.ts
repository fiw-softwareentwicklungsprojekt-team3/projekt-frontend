import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { CohortStatisticsDto } from '../../core/services/statistics.service';
import { DashboardComponent, quote } from './dashboard.component';

describe('DashboardComponent', () => {
  let fixture: ComponentFixture<DashboardComponent>;
  let component: DashboardComponent;
  let httpMock: HttpTestingController;

  const kohorte = (
    cohort: string,
    werte: Partial<CohortStatisticsDto> = {},
  ): CohortStatisticsDto => ({
    cohort,
    studentCount: 45,
    averageLp: 62.4,
    averageProgressPercent: 34.7,
    completedSemesters1To3Count: 28,
    bachelorThesisEligibleCount: 0,
    bachelorThesisWithApprovalCount: 0,
    ...werte,
  });

  const text = () => (fixture.nativeElement as HTMLElement).textContent ?? '';
  const karten = () => (fixture.nativeElement as HTMLElement).querySelectorAll('mat-card.kohorte');

  /** Startet die Seite und beantwortet GET /api/statistics/cohorts. */
  function laden(kohorten: CohortStatisticsDto[]): void {
    fixture.detectChanges();
    httpMock.expectOne('/api/statistics/cohorts').flush(kohorten);
    fixture.detectChanges();
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [DashboardComponent],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();

    httpMock = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(DashboardComponent);
    component = fixture.componentInstance;
  });

  afterEach(() => httpMock.verify());

  it('zeigt während des Ladens einen Spinner', () => {
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('mat-spinner')).toBeTruthy();
    expect(text()).toContain('Statistiken werden geladen');

    httpMock.expectOne('/api/statistics/cohorts').flush([]);
  });

  it('zeigt pro Kohorte alle Kennzahlen mit Quote und Fortschrittsbalken', () => {
    laden([
      kohorte('WS 2023', {
        studentCount: 40,
        averageLp: 120.5,
        averageProgressPercent: 66.9,
        completedSemesters1To3Count: 30,
        bachelorThesisEligibleCount: 10,
      }),
    ]);

    expect(karten().length).toBe(1);
    expect(text()).toContain('WS 2023');
    expect(text()).toContain('40 Studierende');
    expect(text()).toContain('120.5 von 180 LP (66.9 %)');
    expect(text()).toContain('30 von 40 (75 %)');
    expect(text()).toContain('10 von 40 (25 %)');
    expect(fixture.nativeElement.querySelector('mat-progress-bar')).toBeTruthy();
    expect(fixture.nativeElement.querySelector('mat-spinner')).toBeNull();
  });

  it('zeigt Personen mit Zulassung durch den Prüfungsausschuss nur, wenn es welche gibt', () => {
    laden([kohorte('WS 2021', { bachelorThesisWithApprovalCount: 3 }), kohorte('WS 2024')]);

    expect(text()).toContain('+ 3 mit Zulassung durch den Prüfungsausschuss');
    expect(text().match(/mit Zulassung/g)?.length).toBe(1);
  });

  it('zeigt bei „Alle Kohorten“ alle und nach Auswahl nur die gewählte Kohorte', () => {
    laden([kohorte('WS 2022'), kohorte('WS 2023'), kohorte('WS 2024')]);
    expect(karten().length).toBe(3);

    component.filter.set('WS 2023');
    fixture.detectChanges();
    expect(karten().length).toBe(1);
    expect(karten()[0].textContent).toContain('WS 2023');

    component.filter.set(null);
    fixture.detectChanges();
    expect(karten().length).toBe(3);
  });

  it('bietet im Filter „Alle Kohorten“ und jede Kohorte an', () => {
    laden([kohorte('WS 2022'), kohorte('WS 2023')]);

    const trigger = fixture.nativeElement.querySelector('mat-select') as HTMLElement;
    trigger.click();
    fixture.detectChanges();

    const optionen = Array.from(document.querySelectorAll('mat-option')).map((o) =>
      o.textContent?.trim(),
    );
    expect(optionen).toEqual(['Alle Kohorten', 'WS 2022', 'WS 2023']);
  });

  it('zeigt bei leerer Liste einen Hinweis und keinen Filter', () => {
    laden([]);

    expect(text()).toContain('Noch keine Kohorten mit mindestens 5 Studierenden vorhanden.');
    expect(fixture.nativeElement.querySelector('mat-select')).toBeNull();
    expect(karten().length).toBe(0);
  });

  it('zeigt die Fehlermeldung des Backends', () => {
    fixture.detectChanges();
    httpMock
      .expectOne('/api/statistics/cohorts')
      .flush({ message: 'Zugriff verweigert' }, { status: 403, statusText: 'Forbidden' });
    fixture.detectChanges();

    const alert = fixture.nativeElement.querySelector('[role="alert"]') as HTMLElement;
    expect(alert.textContent).toContain('Zugriff verweigert');
    expect(fixture.nativeElement.querySelector('mat-spinner')).toBeNull();
  });

  it('zeigt bei Status 0 einen Verbindungshinweis', () => {
    fixture.detectChanges();
    httpMock
      .expectOne('/api/statistics/cohorts')
      .error(new ProgressEvent('error'), { status: 0, statusText: 'Unknown Error' });
    fixture.detectChanges();

    expect(text()).toContain('Der Server ist gerade nicht erreichbar');
  });

  it('rechnet die Quote in ganzen Prozent und fängt 0 Studierende ab', () => {
    expect(quote(28, 45)).toBe(62);
    expect(quote(0, 45)).toBe(0);
    expect(quote(3, 0)).toBe(0);
  });
});