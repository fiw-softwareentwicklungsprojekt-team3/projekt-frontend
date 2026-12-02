import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { CohortStatisticsDto, ModuleStatisticsDto, StatisticsService } from './statistics.service';

describe('StatisticsService', () => {
  let service: StatisticsService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(StatisticsService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  it('lädt die Kohorten über GET /api/statistics/cohorts', () => {
    const kohorten: CohortStatisticsDto[] = [
      {
        cohort: 'WS 2024',
        studentCount: 45,
        averageLp: 62.4,
        averageProgressPercent: 34.7,
        completedSemesters1To3Count: 28,
        bachelorThesisEligibleCount: 0,
        bachelorThesisWithApprovalCount: 0,
      },
    ];
    let antwort: CohortStatisticsDto[] | undefined;

    service.getCohortStatistics().subscribe((k) => (antwort = k));

    const req = httpMock.expectOne('/api/statistics/cohorts');
    expect(req.request.method).toBe('GET');
    req.flush(kohorten);
    expect(antwort).toEqual(kohorten);
  });

  describe('getModuleStatistics', () => {
    const module: ModuleStatisticsDto[] = [
      {
        code: 'B11',
        name: 'Programmierung 1',
        semester: 1,
        passedCount: 140,
        enrolledCount: 15,
        failedCount: 8,
        repeatCount: 22,
        criticalAttemptCount: 3,
        averageGrade: 2.3,
      },
    ];

    it('lädt ohne Kohorte GET /api/statistics/modules ohne Parameter', () => {
      let antwort: ModuleStatisticsDto[] | undefined;

      service.getModuleStatistics().subscribe((m) => (antwort = m));

      const req = httpMock.expectOne((r) => r.url === '/api/statistics/modules');
      expect(req.request.method).toBe('GET');
      expect(req.request.params.keys()).toEqual([]);
      req.flush(module);
      expect(antwort).toEqual(module);
    });

    it('lässt bei null den Parameter cohort weg', () => {
      service.getModuleStatistics(null).subscribe();

      const req = httpMock.expectOne((r) => r.url === '/api/statistics/modules');
      expect(req.request.params.has('cohort')).toBe(false);
      req.flush([]);
    });

    it('hängt die Kohorte als ?cohort=... an', () => {
      service.getModuleStatistics('WS 2023').subscribe();

      const req = httpMock.expectOne((r) => r.url === '/api/statistics/modules');
      expect(req.request.params.get('cohort')).toBe('WS 2023');
      expect(req.request.urlWithParams).toBe('/api/statistics/modules?cohort=WS%202023');
      req.flush([]);
    });
  });
});
