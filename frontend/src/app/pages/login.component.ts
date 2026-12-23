import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from '../services';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="login-wrap">
      <div class="card login-card">
        <div class="brand">
          <span class="brand-dot">🦷</span>
          <div>
            <h1>Agenda Odontológica</h1>
            <p class="muted">Painel de recepção — projeto de estudos com dados fictícios</p>
          </div>
        </div>

        <div *ngIf="error" class="alert alert-error" role="alert">{{ error }}</div>

        <form (ngSubmit)="submit()">
          <div class="field">
            <label for="email">E-mail</label>
            <input
              id="email"
              name="email"
              type="email"
              [(ngModel)]="email"
              required
              autocomplete="username"
              placeholder="recepcao@clinica-demo.local"
            />
          </div>

          <div class="field">
            <label for="password">Senha</label>
            <input
              id="password"
              name="password"
              type="password"
              [(ngModel)]="password"
              required
              autocomplete="current-password"
              placeholder="Digite sua senha"
            />
          </div>

          <button class="btn btn-primary" type="submit" style="width: 100%" [disabled]="loading">
            {{ loading ? 'Entrando...' : 'Entrar' }}
          </button>
        </form>

        <div class="demo-hint">
          <strong>Ambiente de demonstração:</strong> consulte as credenciais demo no README do projeto.
          Nenhum dado real de paciente é utilizado.
        </div>
      </div>
    </div>
  `,
  styles: [`
    .login-wrap {
      min-height: 100vh;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 1rem;
    }
    .login-card {
      width: 100%;
      max-width: 420px;
      padding: 1.75rem;
    }
    .brand {
      display: flex;
      align-items: center;
      gap: 0.75rem;
      margin-bottom: 1.25rem;
    }
    .brand-dot {
      font-size: 2rem;
    }
    .brand h1 {
      margin: 0;
      font-size: 1.35rem;
    }
    .brand p {
      margin: 0.15rem 0 0;
      font-size: 0.85rem;
    }
    .demo-hint {
      margin-top: 1.15rem;
      padding-top: 0.9rem;
      border-top: 1px solid var(--border);
      font-size: 0.82rem;
      color: var(--muted);
    }
  `]
})
export class LoginComponent {
  email = '';
  password = '';
  error = '';
  loading = false;

  constructor(
    private readonly auth: AuthService,
    private readonly router: Router
  ) {
    if (this.auth.isAuthenticated) {
      this.router.navigate(['/']);
    }
  }

  submit(): void {
    this.error = '';
    this.loading = true;
    this.auth.login(this.email, this.password).subscribe({
      next: (res) => {
        this.auth.saveSession(res.token, res.user);
        this.loading = false;
        this.router.navigate(['/']);
      },
      error: (err) => {
        this.loading = false;
        this.error = err?.error?.error ?? 'Não foi possível entrar. Verifique suas credenciais.';
      },
    });
  }
}
