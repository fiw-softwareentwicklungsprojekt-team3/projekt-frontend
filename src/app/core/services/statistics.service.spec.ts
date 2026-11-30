import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { CohortStatisticsDto, StatisticsService } from './statistics.service';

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
});