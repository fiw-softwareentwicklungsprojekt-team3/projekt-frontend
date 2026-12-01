import { Routes } from '@angular/router';
import { HomeComponent } from './features/home/home.component';
import { ModulesComponent } from './features/modules/modules.component';
import { PlanComponent } from './features/plan/plan.component';
import { DashboardComponent } from './features/dashboard/dashboard.component';
import { ProfileComponent } from './features/profile/profile.component';
import { authGuard, rolleGuard, startseiteGuard } from './core/guards/auth.guard';
import { ResultsComponent } from './features/results/results.component';


export const routes: Routes = [
  // /, /login und /register zeigen dieselbe Seite. Angemeldete Lehrende werden ins Dashboard geleitet.
  { path: '', component: HomeComponent, canActivate: [startseiteGuard] },
  { path: 'register', component: HomeComponent, canActivate: [startseiteGuard] },
  { path: 'login', component: HomeComponent, canActivate: [startseiteGuard] },
  { path: 'modules', component: ModulesComponent, canActivate: [authGuard] },
  { path: 'plan', component: PlanComponent, canActivate: [rolleGuard('STUDIERENDE')] },
  { path: 'results', component: ResultsComponent, canActivate: [rolleGuard('STUDIERENDE')] },
  { path: 'dashboard', component: DashboardComponent, canActivate: [rolleGuard('PROFESSOR_IN')] },
  { path: 'profile', component: ProfileComponent, canActivate: [authGuard] },
  { path: '**', redirectTo: '' }
];
