import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from './services';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [CommonModule, RouterOutlet, RouterLink, RouterLinkActive],
  template: `
    <header *ngIf="auth.isAuthenticated" class="topbar">
      <div class="topbar-inner">
        <a routerLink="/" class="logo">🦷 Agenda Odonto</a>
        <nav class="nav-links">
          <a routerLink="/" routerLinkActive="active" [routerLinkActiveOptions]="{ exact: true }">Painel</a>
          <a routerLink="/agenda" routerLinkActive="active">Agenda</a>
          <a routerLink="/pacientes" routerLinkActive="active">Pacientes</a>
          <a routerLink="/equipe" routerLinkActive="active">Equipe</a>
        </nav>
        <button class="btn btn-outline btn-sm" (click)="logout()">Sair</button>
      </div>
    </header>
    <main [class.container]="auth.isAuthenticated">
      <router-outlet></router-outlet>
    </main>
  `,
  styles: [`
    .topbar {
      background: var(--surface);
      border-bottom: 1px solid var(--border);
      position: sticky;
      top: 0;
      z-index: 20;
    }
    .topbar-inner {
      max-width: 1120px;
      margin: 0 auto;
      padding: 0.7rem 1rem;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 0.65rem;
    }
    .logo {
      font-weight: 800;
      color: var(--primary);
      font-size: 1.05rem;
    }
    .nav-links {
      display: flex;
      flex-wrap: wrap;
      gap: 0.35rem;
    }
    .nav-links a {
      padding: 0.4rem 0.7rem;
      border-radius: 8px;
      font-weight: 600;
      font-size: 0.9rem;
      color: var(--muted);
    }
    .nav-links a.active,
    .nav-links a:hover {
      background: var(--primary-soft);
      color: var(--primary);
    }
  `]
})
export class AppComponent {
  constructor(
    public readonly auth: AuthService,
    private readonly router: Router
  ) {}

  logout(): void {
    this.auth.logout();
    this.router.navigate(['/login']);
  }
}
