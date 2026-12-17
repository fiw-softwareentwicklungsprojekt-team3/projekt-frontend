import { HttpClient } from '@angular/common/http';
import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ProfileService } from './profile.service';

describe('ProfileService', () => {
  let service: ProfileService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [HttpClientTestingModule],
      providers: [ProfileService],
    });
    service = TestBed.inject(ProfileService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  it('lädt GET /api/me für die aktuellen Profileinstellungen', () => {
    service.getMe().subscribe((antwort) => {
      expect(antwort.maxLpPerSemester).toBe(21);
    });

    const req = httpMock.expectOne('/api/me');
    expect(req.request.method).toBe('GET');
    req.flush({
      id: 1,
      email: 'test@student.htw-berlin.de',
      role: 'STUDIERENDE',
      startSemester: 'WS 2025',
      maxLpPerSemester: 21,
    });
  });

  it('sendet PUT /api/me mit dem neuen Startsemester', () => {
    service.updateMe({ startSemester: 'WS 2025' }).subscribe();

    const req = httpMock.expectOne('/api/me');
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({ startSemester: 'WS 2025' });
    req.flush({
      id: 1,
      email: 'test@student.htw-berlin.de',
      role: 'STUDIERENDE',
      startSemester: 'WS 2025',
      maxLpPerSemester: null,
    });
  });

  it('sendet eine persönliche LP-Grenze oder null allein im PUT-Body', () => {
    service.updateMe({ maxLpPerSemester: 24 }).subscribe();

    const req = httpMock.expectOne('/api/me');
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({ maxLpPerSemester: 24 });
    req.flush({
      id: 1,
      email: 'test@student.htw-berlin.de',
      role: 'STUDIERENDE',
      startSemester: 'WS 2025',
      maxLpPerSemester: 24,
    });

    service.updateMe({ maxLpPerSemester: null }).subscribe();
    const resetReq = httpMock.expectOne('/api/me');
    expect(resetReq.request.body).toEqual({ maxLpPerSemester: null });
    resetReq.flush({
      id: 1,
      email: 'test@student.htw-berlin.de',
      role: 'STUDIERENDE',
      startSemester: 'WS 2025',
      maxLpPerSemester: null,
    });
  });
});
