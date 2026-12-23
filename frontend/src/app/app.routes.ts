import { Routes } from '@angular/router';
import { authGuard } from './auth.guard';
import { LoginComponent } from './pages/login.component';
import { DashboardComponent } from './pages/dashboard.component';
import { AgendaComponent } from './pages/agenda.component';
import { PatientsComponent } from './pages/patients.component';
import { TeamComponent } from './pages/team.component';

export const routes: Routes = [
  { path: 'login', component: LoginComponent },
  { path: '', component: DashboardComponent, canActivate: [authGuard] },
  { path: 'agenda', component: AgendaComponent, canActivate: [authGuard] },
  { path: 'pacientes', component: PatientsComponent, canActivate: [authGuard] },
  { path: 'equipe', component: TeamComponent, canActivate: [authGuard] },
  { path: '**', redirectTo: '' },
];
