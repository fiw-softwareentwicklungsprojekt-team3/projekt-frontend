import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ModuleStatisticsDto } from '../../core/services/statistics.service';
import {
  CURRICULUM_HEATMAP_THRESHOLDS,
  CurriculumHeatmapComponent,
  HeatmapMetric,
  heatmapKategorie,
  wiederholerquote,
} from './curriculum-heatmap.component';

describe('CurriculumHeatmapComponent', () => {
  let fixture: ComponentFixture<CurriculumHeatmapComponent>;
  let component: CurriculumHeatmapComponent;

  const modul = (code: string, werte: Partial<ModuleStatisticsDto> = {}): ModuleStatisticsDto => ({
    code,
    name: `Modul ${code}`,
    semester: 1,
    passedCount: 85,
    enrolledCount: 10,
    failedCount: 15,
    repeatCount: 10,
    criticalAttemptCount: 0,
    averageGrade: 2.4,
    ...werte,
  });

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CurriculumHeatmapComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(CurriculumHeatmapComponent);
    component = fixture.componentInstance;
  });

  it('ordnet Wiederholerquoten an den Grenzwerten ein und fängt Division durch null ab', () => {
    const { warning, critical } = CURRICULUM_HEATMAP_THRESHOLDS.repeat;
    expect(
      wiederholerquote(modul('B11', { repeatCount: 14, passedCount: 86, failedCount: 14 })),
    ).toBe(14);
    expect(
      heatmapKategorie(
        modul('B12', { repeatCount: warning, passedCount: 85, failedCount: 15 }),
        'repeat',
      ),
    ).toBe('yellow');
    expect(
      heatmapKategorie(
        modul('B13', { repeatCount: critical, passedCount: 70, failedCount: 30 }),
        'repeat',
      ),
    ).toBe('yellow');
    expect(
      heatmapKategorie(
        modul('B14', { repeatCount: 31, passedCount: 69, failedCount: 31 }),
        'repeat',
      ),
    ).toBe('red');
    expect(
      wiederholerquote(modul('B15', { repeatCount: 0, passedCount: 0, failedCount: 0 })),
    ).toBeNull();
    expect(
      heatmapKategorie(modul('B15', { repeatCount: 0, passedCount: 0, failedCount: 0 }), 'repeat'),
    ).toBe('neutral');
    expect(heatmapKategorie(modul('B16', { criticalAttemptCount: null }), 'repeat')).toBe(
      'neutral',
    );
  });

  it('ordnet Noten an den Grenzwerten ein und zeigt unbenotete Module neutral', () => {
    const { good, warning } = CURRICULUM_HEATMAP_THRESHOLDS.grade;
    expect(heatmapKategorie(modul('B11', { averageGrade: good }), 'grade')).toBe('green');
    expect(heatmapKategorie(modul('B12', { averageGrade: 2.6 }), 'grade')).toBe('yellow');
    expect(heatmapKategorie(modul('B13', { averageGrade: warning }), 'grade')).toBe('yellow');
    expect(heatmapKategorie(modul('B14', { averageGrade: 3.4 }), 'grade')).toBe('red');
    expect(heatmapKategorie(modul('B15', { averageGrade: null }), 'grade')).toBe('neutral');
    expect(
      heatmapKategorie(modul('B16', { averageGrade: null, criticalAttemptCount: null }), 'grade'),
    ).toBe('neutral');
  });

  it('ordnet kritische Versuche an den Grenzwerten ein und zeigt null neutral', () => {
    const { warning, critical } = CURRICULUM_HEATMAP_THRESHOLDS.critical;
    expect(heatmapKategorie(modul('B11', { criticalAttemptCount: 0 }), 'critical')).toBe('green');
    expect(heatmapKategorie(modul('B12', { criticalAttemptCount: warning }), 'critical')).toBe(
      'yellow',
    );
    expect(heatmapKategorie(modul('B13', { criticalAttemptCount: critical - 1 }), 'critical')).toBe(
      'yellow',
    );
    expect(heatmapKategorie(modul('B14', { criticalAttemptCount: critical }), 'critical')).toBe(
      'red',
    );
    expect(heatmapKategorie(modul('B15', { criticalAttemptCount: null }), 'critical')).toBe(
      'neutral',
    );
  });

  it('gruppiert Module nach Fachsemester und zeigt den Null-/Unbenotet-Hinweis', () => {
    fixture.componentRef.setInput('modules', [
      modul('B31', { semester: 3, criticalAttemptCount: null }),
      modul('B11', { semester: 1, averageGrade: null }),
    ]);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    expect(
      Array.from(root.querySelectorAll<HTMLElement>('.semester-row h4')).map((element) =>
        element.textContent?.trim(),
      ),
    ).toEqual(['1. FS', '3. FS']);
    expect(root.textContent).toContain('Zu wenige Daten');

    fixture.componentRef.setInput('metric', 'grade' satisfies HeatmapMetric);
    fixture.detectChanges();
    expect(root.textContent).toContain('Unbenotet');
  });

  it('ändert per Umschalter Kennzahl und Kachelfarbe', () => {
    fixture.componentRef.setInput('modules', [
      modul('B11', { repeatCount: 10, averageGrade: 3.5, criticalAttemptCount: 0 }),
    ]);
    const metricChanges: HeatmapMetric[] = [];
    component.metricChange.subscribe((metric) => metricChanges.push(metric));
    fixture.detectChanges();

    const tile = () => fixture.nativeElement.querySelector('.tile') as HTMLElement;
    expect(tile().classList).toContain('tile-green');
    const root = fixture.nativeElement as HTMLElement;
    expect(root.textContent).toContain('Ø-Note');
    component.metricGeaendert('grade');
    fixture.detectChanges();

    expect(metricChanges).toEqual(['grade']);
    fixture.componentRef.setInput('metric', metricChanges[0]);
    fixture.detectChanges();
    expect(tile().classList).toContain('tile-red');
    expect(tile().textContent).toContain('3,5');
  });

  it('öffnet Details per Klick und zeigt alle Modulzahlen', async () => {
    fixture.componentRef.setInput('modules', [
      modul('B11', { name: 'Programmierung 1', criticalAttemptCount: 2 }),
    ]);
    fixture.detectChanges();

    (fixture.nativeElement.querySelector('.tile') as HTMLElement).click();
    fixture.detectChanges();
    await fixture.whenStable();

    const details = document.querySelector('.mat-mdc-menu-panel') as HTMLElement;
    expect(details.textContent).toContain('B11 · Programmierung 1');
    expect(details.textContent).toContain('Bestanden: 85');
    expect(details.textContent).toContain('Belegt: 10');
    expect(details.textContent).toContain('Nicht bestanden: 15');
    expect(details.textContent).toContain('Wiederholungen: 10');
    expect(details.textContent).toContain('Kritische Versuche: 2');
    expect(details.textContent).toContain('Ø-Note: 2,4');
  });
});
