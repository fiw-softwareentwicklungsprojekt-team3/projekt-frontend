import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ResultRequest, ResultResponse, ResultService } from './result.service';

/**
 * Tests für den ResultService (US-57): prüfen, dass GET, PUT und DELETE
 * mit der richtigen Methode, URL und dem richtigen Body an das Backend gehen.
 */
describe('ResultService', () => {
  let service: ResultService;
  let httpMock: HttpTestingController;

  /** Beispielantwort des Backends, in allen Tests wiederverwendet. */
  const beispiel: ResultResponse = {
    moduleCode: 'B11',
    status: 'NICHT_BESTANDEN',
    semester: 'WS 2026',
    grade: 5.0,
    attempts: 1,
    offerCode: null,
    courseCode: null,
    courseTitle: null,
  };

  beforeEach(() => {
    // Der Testserver ersetzt das echte Netz; es gehen keine Anfragen an das Backend.
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(ResultService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  // Schlägt fehl, wenn eine Anfrage offen geblieben ist oder unerwartet gesendet wurde.
  afterEach(() => httpMock.verify());

  it('sollte die Leistungen über GET /api/results laden', () => {
    service.getResults().subscribe((liste) => expect(liste).toEqual([beispiel]));

    // Genau eine Anfrage an diese URL, mit der Methode GET.
    const req = httpMock.expectOne('/api/results');
    expect(req.request.method).toBe('GET');
    req.flush([beispiel]);
  });

  it('sollte eine Leistung über PUT /api/results/{moduleCode} speichern', () => {
    const anfrage: ResultRequest = {
      status: 'NICHT_BESTANDEN',
      semester: 'WS 2026',
      grade: 5.0,
      attempt: 1,
      offerCode: null,
      courseCode: null,
      courseTitle: null,
    };
    service.saveResult('B11', anfrage).subscribe((antwort) => expect(antwort).toEqual(beispiel));

    // Der Modulcode steht im Pfad, die Eingaben im Body.
    const req = httpMock.expectOne('/api/results/B11');
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual(anfrage);
    req.flush(beispiel);
  });

  it('sollte eine Leistung über DELETE /api/results/{moduleCode} löschen', () => {
    let fertig = false;
    service.deleteResult('B11').subscribe(() => (fertig = true));

    const req = httpMock.expectOne('/api/results/B11');
    expect(req.request.method).toBe('DELETE');
    // Das Backend antwortet bei DELETE mit 204 ohne Inhalt.
    req.flush(null, { status: 204, statusText: 'No Content' });
    expect(fertig).toBe(true);
  });
});
