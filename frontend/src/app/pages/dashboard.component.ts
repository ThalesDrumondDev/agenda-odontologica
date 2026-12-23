import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { ApiService } from '../services';
import { DashboardData } from '../models';

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [CommonModule, RouterLink],
  template: `
    <div class="page-header">
      <div>
        <h1>Painel inicial</h1>
        <p class="muted" *ngIf="data">Hoje: {{ data.today }} · Semana: {{ data.week_start }} a {{ data.week_end }}</p>
      </div>
      <a class="btn btn-primary" routerLink="/agenda">+ Novo agendamento</a>
    </div>

    <div *ngIf="error" class="alert alert-error">{{ error }}</div>

    <div *ngIf="data" class="grid-cards" style="margin-bottom: 1rem;">
      <div class="card">
        <div class="muted">Atendimentos hoje (ativos)</div>
        <p class="kpi-value">{{ data.today_total }}</p>
      </div>
      <div class="card">
        <div class="muted">Faltas na semana</div>
        <p class="kpi-value" [style.color]="data.week_no_shows > 0 ? 'var(--warning)' : 'var(--primary)'">
          {{ data.week_no_shows }}
        </p>
      </div>
      <div class="card">
        <div class="muted">Próximos horários livres</div>
        <p class="kpi-value">{{ data.next_free_slots.length }}</p>
      </div>
    </div>

    <div *ngIf="data" class="grid-2">
      <section class="card">
        <h2 style="margin-top: 0; font-size: 1.1rem;">Atendimentos de hoje</h2>
        <div *ngIf="data.today_appointments.length === 0" class="muted">
          Nenhum atendimento registrado para hoje.
        </div>
        <div *ngIf="data.today_appointments.length > 0" class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Horário</th>
                <th>Paciente</th>
                <th>Profissional</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              <tr *ngFor="let a of data.today_appointments">
                <td><strong>{{ a.start_time }}</strong> – {{ a.end_time }}</td>
                <td>
                  {{ a.patient_name }}
                  <div class="muted" style="font-size: 0.8rem;">{{ a.procedure_name }}</div>
                </td>
                <td>{{ a.professional_name }}</td>
                <td><span class="badge badge-{{ a.status }}">{{ a.status }}</span></td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section class="card">
        <h2 style="margin-top: 0; font-size: 1.1rem;">Próximos horários livres</h2>
        <div *ngIf="data.next_free_slots.length === 0" class="muted">
          Nenhum horário livre encontrado nos próximos dias.
        </div>
        <div *ngIf="data.next_free_slots.length > 0" class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Data</th>
                <th>Horário</th>
                <th>Profissional</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              <tr *ngFor="let s of data.next_free_slots">
                <td>{{ s.date }}</td>
                <td><strong>{{ s.start_time }}</strong> – {{ s.end_time }}</td>
                <td>{{ s.professional_name }}</td>
                <td>
                  <a
                    class="btn btn-outline btn-sm"
                    routerLink="/agenda"
                    [queryParams]="{ date: s.date, start_time: s.start_time, professional_id: s.professional_id }"
                  >
                    Agendar
                  </a>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </div>
  `,
})
export class DashboardComponent implements OnInit {
  data: DashboardData | null = null;
  error = '';

  constructor(private readonly api: ApiService) {}

  ngOnInit(): void {
    this.api.getDashboard().subscribe({
      next: (d) => (this.data = d),
      error: (err) => (this.error = err?.error?.error ?? 'Erro ao carregar painel.'),
    });
  }
}
