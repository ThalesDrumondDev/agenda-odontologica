import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { ApiService } from '../services';
import {
  Appointment,
  AppointmentStatus,
  ClinicSettings,
  Patient,
  Procedure,
  Professional,
} from '../models';

@Component({
  selector: 'app-agenda',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="page-header">
      <div>
        <h1>Agenda</h1>
        <p class="muted" *ngIf="settings">
          Expediente: {{ settings.open_hour }} às {{ settings.close_hour }} · {{ settings.open_days }}
        </p>
      </div>
      <button class="btn btn-primary" (click)="openNewModal()">+ Novo agendamento</button>
    </div>

    <div *ngIf="error" class="alert alert-error" role="alert">{{ error }}</div>
    <div *ngIf="success" class="alert alert-success">{{ success }}</div>

    <section class="card" style="margin-bottom: 1rem;">
      <div class="filters">
        <div class="field" style="margin: 0;">
          <label for="f-date">Data de referência</label>
          <input id="f-date" type="date" [(ngModel)]="selectedDate" (change)="loadAppointments()" />
        </div>
        <div class="field" style="margin: 0;">
          <label for="f-view">Visualização</label>
          <select id="f-view" [(ngModel)]="view" (change)="loadAppointments()">
            <option value="day">Dia</option>
            <option value="week">Semana</option>
          </select>
        </div>
        <div class="field" style="margin: 0;">
          <label for="f-prof">Profissional</label>
          <select id="f-prof" [(ngModel)]="selectedProfId" (change)="loadAppointments()">
            <option [ngValue]="undefined">Todos</option>
            <option *ngFor="let p of professionals" [ngValue]="p.id">{{ p.name }}</option>
          </select>
        </div>
      </div>
    </section>

    <section class="card">
      <div *ngIf="appointments.length === 0" class="muted">
        Nenhum agendamento para o filtro selecionado.
      </div>

      <div *ngIf="appointments.length > 0" class="table-wrap">
        <table>
          <thead>
            <tr>
              <th *ngIf="view === 'week'">Data</th>
              <th>Horário</th>
              <th>Paciente</th>
              <th>Profissional</th>
              <th>Procedimento</th>
              <th>Status</th>
              <th>Ações</th>
            </tr>
          </thead>
          <tbody>
            <tr *ngFor="let a of appointments">
              <td *ngIf="view === 'week'">{{ a.date }}</td>
              <td><strong>{{ a.start_time }}</strong> – {{ a.end_time }}</td>
              <td>{{ a.patient_name }}</td>
              <td>{{ a.professional_name }}</td>
              <td>{{ a.procedure_name }} <span class="muted">({{ a.duration_minutes }} min)</span></td>
              <td>
                <select
                  class="status-select badge badge-{{ a.status }}"
                  [ngModel]="a.status"
                  (ngModelChange)="changeStatus(a, $event)"
                  [attr.aria-label]="'Status de ' + a.patient_name"
                >
                  <option *ngFor="let st of statuses" [value]="st">{{ st }}</option>
                </select>
              </td>
              <td>
                <div class="row-actions">
                  <button class="btn btn-outline btn-sm" (click)="openRescheduleModal(a)">Remarcar</button>
                  <button
                    *ngIf="a.status !== 'cancelado'"
                    class="btn btn-danger btn-sm"
                    (click)="cancel(a)"
                  >
                    Cancelar
                  </button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <!-- Modal Novo Agendamento -->
    <div *ngIf="showNewModal" class="modal-backdrop">
      <div class="modal-card">
        <div class="page-header" style="margin-bottom: 0.75rem;">
          <h2 style="margin: 0; font-size: 1.2rem;">Novo agendamento</h2>
          <button class="btn btn-outline btn-sm" (click)="showNewModal = false">Fechar</button>
        </div>

        <div *ngIf="modalError" class="alert alert-error" role="alert">{{ modalError }}</div>

        <form (ngSubmit)="createAppointment()">
          <div class="field">
            <label for="new-patient">Paciente</label>
            <select id="new-patient" name="patient" [(ngModel)]="newForm.patient_id" required>
              <option *ngFor="let p of patients" [ngValue]="p.id">{{ p.name }}</option>
            </select>
          </div>
          <div class="field">
            <label for="new-prof">Profissional</label>
            <select id="new-prof" name="prof" [(ngModel)]="newForm.professional_id" required>
              <option *ngFor="let p of professionals" [ngValue]="p.id">{{ p.name }}</option>
            </select>
          </div>
          <div class="field">
            <label for="new-proc">Procedimento</label>
            <select id="new-proc" name="proc" [(ngModel)]="newForm.procedure_id" required>
              <option *ngFor="let proc of procedures" [ngValue]="proc.id">
                {{ proc.name }} ({{ proc.duration_minutes }} min)
              </option>
            </select>
          </div>
          <div class="grid-2">
            <div class="field">
              <label for="new-date">Data</label>
              <input id="new-date" name="date" type="date" [(ngModel)]="newForm.date" required />
            </div>
            <div class="field">
              <label for="new-time">Horário</label>
              <input id="new-time" name="time" type="time" [(ngModel)]="newForm.start_time" required />
            </div>
          </div>
          <div class="field">
            <label for="new-notes">Observações</label>
            <textarea id="new-notes" name="notes" rows="2" [(ngModel)]="newForm.notes"></textarea>
          </div>
          <button class="btn btn-primary" type="submit" style="width: 100%;">Confirmar agendamento</button>
        </form>
      </div>
    </div>

    <!-- Modal Remarcar -->
    <div *ngIf="rescheduleTarget" class="modal-backdrop">
      <div class="modal-card">
        <div class="page-header" style="margin-bottom: 0.75rem;">
          <h2 style="margin: 0; font-size: 1.2rem;">Remarcar — {{ rescheduleTarget.patient_name }}</h2>
          <button class="btn btn-outline btn-sm" (click)="rescheduleTarget = null">Fechar</button>
        </div>

        <div *ngIf="modalError" class="alert alert-error" role="alert">{{ modalError }}</div>

        <form (ngSubmit)="confirmReschedule()">
          <div class="grid-2">
            <div class="field">
              <label for="res-date">Nova data</label>
              <input id="res-date" name="resDate" type="date" [(ngModel)]="rescheduleForm.date" required />
            </div>
            <div class="field">
              <label for="res-time">Novo horário</label>
              <input id="res-time" name="resTime" type="time" [(ngModel)]="rescheduleForm.start_time" required />
            </div>
          </div>
          <button class="btn btn-primary" type="submit" style="width: 100%;">Salvar remarcação</button>
        </form>
      </div>
    </div>
  `,
  styles: [`
    .filters {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
      gap: 0.75rem;
    }
    .status-select {
      border: 0;
      cursor: pointer;
    }
  `]
})
export class AgendaComponent implements OnInit {
  selectedDate = this.todayString();
  view: 'day' | 'week' = 'day';
  selectedProfId: number | undefined;

  settings: ClinicSettings | null = null;
  appointments: Appointment[] = [];
  patients: Patient[] = [];
  professionals: Professional[] = [];
  procedures: Procedure[] = [];
  statuses: AppointmentStatus[] = ['agendado', 'confirmado', 'concluido', 'faltou', 'cancelado'];

  error = '';
  success = '';
  modalError = '';
  showNewModal = false;
  rescheduleTarget: Appointment | null = null;

  newForm = {
    patient_id: 0,
    professional_id: 0,
    procedure_id: 0,
    date: this.todayString(),
    start_time: '09:00',
    notes: '',
  };

  rescheduleForm = { date: '', start_time: '' };

  constructor(
    private readonly api: ApiService,
    private readonly route: ActivatedRoute
  ) {}

  ngOnInit(): void {
    this.api.getClinicSettings().subscribe({ next: (s) => (this.settings = s) });
    this.api.getPatients().subscribe({
      next: (rows) => {
        this.patients = rows;
        if (!this.newForm.patient_id && rows[0]) this.newForm.patient_id = rows[0].id;
      },
    });
    this.api.getProfessionals().subscribe({
      next: (rows) => {
        this.professionals = rows;
        if (!this.newForm.professional_id && rows[0]) this.newForm.professional_id = rows[0].id;
      },
    });
    this.api.getProcedures().subscribe({
      next: (rows) => {
        this.procedures = rows;
        if (!this.newForm.procedure_id && rows[0]) this.newForm.procedure_id = rows[0].id;
      },
    });

    this.route.queryParams.subscribe((params) => {
      if (params['date']) this.selectedDate = params['date'];
      if (params['start_time']) {
        this.newForm.date = params['date'] ?? this.selectedDate;
        this.newForm.start_time = params['start_time'];
        if (params['professional_id']) this.newForm.professional_id = Number(params['professional_id']);
        this.openNewModal();
      }
      this.loadAppointments();
    });
  }

  private todayString(): string {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  loadAppointments(): void {
    this.api.getAppointments(this.selectedDate, this.view, this.selectedProfId).subscribe({
      next: (rows) => (this.appointments = rows),
      error: (err) => (this.error = err?.error?.error ?? 'Erro ao carregar agendamentos.'),
    });
  }

  openNewModal(): void {
    this.modalError = '';
    this.error = '';
    this.success = '';
    this.newForm.date = this.newForm.date || this.selectedDate;
    this.showNewModal = true;
  }

  createAppointment(): void {
    this.modalError = '';
    this.success = '';
    this.api
      .createAppointment({
        ...this.newForm,
        patient_id: Number(this.newForm.patient_id),
        professional_id: Number(this.newForm.professional_id),
        procedure_id: Number(this.newForm.procedure_id),
      })
      .subscribe({
        next: (created) => {
          this.showNewModal = false;
          this.selectedDate = created.date;
          this.success = `Agendado: ${created.patient_name} em ${created.date} das ${created.start_time} às ${created.end_time}.`;
          this.loadAppointments();
        },
        error: (err) => {
          this.modalError = err?.error?.error ?? 'Não foi possível criar o agendamento.';
        },
      });
  }

  openRescheduleModal(a: Appointment): void {
    this.modalError = '';
    this.rescheduleTarget = a;
    this.rescheduleForm = { date: a.date, start_time: a.start_time };
  }

  confirmReschedule(): void {
    if (!this.rescheduleTarget) return;
    this.modalError = '';
    this.api.rescheduleAppointment(this.rescheduleTarget.id, this.rescheduleForm).subscribe({
      next: () => {
        this.rescheduleTarget = null;
        this.success = 'Agendamento remarcado com sucesso.';
        this.loadAppointments();
      },
      error: (err) => {
        this.modalError = err?.error?.error ?? 'Não foi possível remarcar o agendamento.';
      },
    });
  }

  changeStatus(a: Appointment, status: AppointmentStatus): void {
    this.error = '';
    this.api.updateAppointmentStatus(a.id, status).subscribe({
      next: () => {
        this.success = `Status atualizado para "${status}".`;
        this.loadAppointments();
      },
      error: (err) => (this.error = err?.error?.error ?? 'Erro ao atualizar status.'),
    });
  }

  cancel(a: Appointment): void {
    this.error = '';
    this.api.cancelAppointment(a.id).subscribe({
      next: () => {
        this.success = `Agendamento de ${a.patient_name} cancelado. Horário liberado.`;
        this.loadAppointments();
      },
      error: (err) => (this.error = err?.error?.error ?? 'Erro ao cancelar agendamento.'),
    });
  }
}
