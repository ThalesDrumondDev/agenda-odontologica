import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../services';
import { Procedure, Professional } from '../models';

@Component({
  selector: 'app-team',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="page-header">
      <h1>Profissionais e Procedimentos</h1>
    </div>

    <div *ngIf="error" class="alert alert-error">{{ error }}</div>
    <div *ngIf="success" class="alert alert-success">{{ success }}</div>

    <div class="grid-2">
      <section class="card">
        <h2 style="margin-top: 0; font-size: 1.1rem;">Profissionais</h2>
        <form (ngSubmit)="addProfessional()" style="margin-bottom: 1rem;">
          <div class="field">
            <label for="prof-name">Nome</label>
            <input id="prof-name" name="profName" [(ngModel)]="profForm.name" required placeholder="Dr(a). Nome Fictício" />
          </div>
          <div class="grid-2">
            <div class="field">
              <label for="prof-spec">Especialidade</label>
              <input id="prof-spec" name="profSpec" [(ngModel)]="profForm.specialty" required placeholder="Clínica Geral" />
            </div>
            <div class="field">
              <label for="prof-cro">Registro (CRO)</label>
              <input id="prof-cro" name="profCro" [(ngModel)]="profForm.cro" required placeholder="CRO-SP 00000" />
            </div>
          </div>
          <button class="btn btn-primary btn-sm" type="submit">Adicionar profissional</button>
        </form>

        <div class="table-wrap">
          <table>
            <thead>
              <tr><th>Nome</th><th>Especialidade</th><th>CRO</th></tr>
            </thead>
            <tbody>
              <tr *ngFor="let p of professionals">
                <td><strong>{{ p.name }}</strong></td>
                <td>{{ p.specialty }}</td>
                <td class="muted">{{ p.cro }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section class="card">
        <h2 style="margin-top: 0; font-size: 1.1rem;">Procedimentos</h2>
        <form (ngSubmit)="addProcedure()" style="margin-bottom: 1rem;">
          <div class="field">
            <label for="proc-name">Procedimento</label>
            <input id="proc-name" name="procName" [(ngModel)]="procForm.name" required placeholder="Ex.: Manutenção" />
          </div>
          <div class="grid-2">
            <div class="field">
              <label for="proc-dur">Duração (minutos)</label>
              <input id="proc-dur" name="procDur" type="number" min="10" max="360" [(ngModel)]="procForm.duration_minutes" required />
            </div>
            <div class="field">
              <label for="proc-price">Valor (R$)</label>
              <input id="proc-price" name="procPrice" type="number" min="0" step="1" [(ngModel)]="procPriceReais" />
            </div>
          </div>
          <button class="btn btn-primary btn-sm" type="submit">Adicionar procedimento</button>
        </form>

        <div class="table-wrap">
          <table>
            <thead>
              <tr><th>Procedimento</th><th>Duração</th><th>Valor</th></tr>
            </thead>
            <tbody>
              <tr *ngFor="let proc of procedures">
                <td><strong>{{ proc.name }}</strong></td>
                <td>{{ proc.duration_minutes }} min</td>
                <td class="muted">R$ {{ (proc.price_cents / 100).toFixed(2) }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </div>
  `,
})
export class TeamComponent implements OnInit {
  professionals: Professional[] = [];
  procedures: Procedure[] = [];
  error = '';
  success = '';

  profForm = { name: '', specialty: '', cro: '' };
  procForm = { name: '', duration_minutes: 30 };
  procPriceReais = 0;

  constructor(private readonly api: ApiService) {}

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.api.getProfessionals().subscribe({ next: (r) => (this.professionals = r) });
    this.api.getProcedures().subscribe({ next: (r) => (this.procedures = r) });
  }

  addProfessional(): void {
    this.error = '';
    this.success = '';
    this.api.createProfessional(this.profForm).subscribe({
      next: () => {
        this.success = 'Profissional adicionado.';
        this.profForm = { name: '', specialty: '', cro: '' };
        this.load();
      },
      error: (err) => (this.error = err?.error?.error ?? 'Erro ao adicionar profissional.'),
    });
  }

  addProcedure(): void {
    this.error = '';
    this.success = '';
    this.api
      .createProcedure({
        name: this.procForm.name,
        duration_minutes: Number(this.procForm.duration_minutes),
        price_cents: Math.round(Number(this.procPriceReais || 0) * 100),
      })
      .subscribe({
        next: () => {
          this.success = 'Procedimento adicionado.';
          this.procForm = { name: '', duration_minutes: 30 };
          this.procPriceReais = 0;
          this.load();
        },
        error: (err) => (this.error = err?.error?.error ?? 'Erro ao adicionar procedimento.'),
      });
  }
}
