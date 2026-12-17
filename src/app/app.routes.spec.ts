import { routes } from './app.routes';
import { ResultsComponent } from './features/results/results.component';

/** Tests für die Routen (US-57). */
describe('Routen', () => {
  it('sollte /results für Studierende mit einem Guard schützen', () => {
    const route = routes.find((r) => r.path === 'results');

    // Die Route zeigt die Seite „Meine Leistungen“ und hat genau einen Guard (rolleGuard).
    expect(route?.component).toBe(ResultsComponent);
    expect(route?.canActivate).toHaveLength(1);
  });

  it('sollte /profile für angemeldete Personen schützen', () => {
    const route = routes.find((r) => r.path === 'profile');
    expect(route?.canActivate).toHaveLength(1);
  });
});
