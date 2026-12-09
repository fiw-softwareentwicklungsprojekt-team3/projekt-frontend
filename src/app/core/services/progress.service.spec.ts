import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ProgressResponse, ProgressService } from './progress.service';

describe('ProgressService', () => {
  let service: ProgressService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(ProgressService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  it('lädt den Fortschritt über GET /api/progress', () => {
    const fortschritt: ProgressResponse = {
      earnedLp: 20,
      totalLp: 180,
      progressPercent: 11.1,
      averageGrade: 2.3,
      finalGradeAverage: null,
      finalGrade: null,
      bachelorThesisEligible: false,
      bachelorThesisNeedsApproval: false,
      openModules: [
        {
          moduleCode: 'B34',
          moduleName: 'Softwareentwicklungsprojekt',
          recommendedSemester: 3,
          lp: 10,
          resultStatus: null,
          locked: true,
          lockReasons: ['Programmierung 1 fehlt noch'],
        },
      ],
    };
    let antwort: ProgressResponse | undefined;

    service.getProgress().subscribe((f) => (antwort = f));

    const req = httpMock.expectOne('/api/progress');
    expect(req.request.method).toBe('GET');
    req.flush(fortschritt);
    expect(antwort).toEqual(fortschritt);
  });

  it('gibt Fehler des Backends an den Aufrufer weiter', () => {
    let status: number | undefined;

    service.getProgress().subscribe({ error: (e) => (status = e.status) });

    httpMock
      .expectOne('/api/progress')
      .flush({ message: 'Nur für Studierende' }, { status: 403, statusText: 'Forbidden' });
    expect(status).toBe(403);
  });
});
