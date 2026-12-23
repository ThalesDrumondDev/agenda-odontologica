import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../services';
import { Patient } from '../models';

@Component({
  selector: 'app-patients',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="page-header">
      <h1>Pacientes</h1>
      <button class="btn btn-primary" (click)="showForm = !showForm">
        {{ showForm ? 'Fechar' : '+ Novo paciente' }}
      </button>
    </div>

    <div *ngIf="error" class="alert alert-error" role="alert">{{ error }}</div>
    <div *ngIf="success" class="alert alert-success">{{ success }}</div>

    <section *ngIf="showForm" class="card" style="margin-bottom: 1rem;">
      <h2 style="margin-top: 0; font-size: 1.1rem;">Cadastrar paciente fictício</h2>
      <form (ngSubmit)="create()">
        <div class="grid-2">
          <div class="field">
            <label for="p-name">Nome completo</label>
            <input id="p-name" name="name" [(ngModel)]="form.name" required placeholder="Ex.: Maria Teste Demo" />
          </div>
          <div class="field">
            <label for="p-phone">Telefone</label>
            <input id="p-phone" name="phone" [(ngModel)]="form.phone" required placeholder="(11) 90000-0000" />
          </div>
        </div>
        <div class="field">
          <label for="p-notes">Observações</label>
          <textarea id="p-notes" name="notes" rows="2" [(ngModel)]="form.notes" placeholder="Opcional"></textarea>
        </div>
        <button class="btn btn-primary" type="submit">Salvar paciente</button>
      </form>
    </section>

    <section class="card">
      <div class="field" style="max-width: 340px;">
        <label for="search">Buscar por nome</label>
        <input
          id="search"
          type="search"
          [(ngModel)]="search"
          (ngModelChange)="load()"
          placeholder="Digite o nome do paciente..."
        />
      </div>

      <div *ngIf="patients.length === 0" class="muted">Nenhum paciente encontrado.</div>

      <div *ngIf="patients.length > 0" class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Nome</th>
              <th>Telefone</th>
              <th>Observações</th>
            </tr>
          </thead>
          <tbody>
            <tr *ngFor="let p of patients">
              <td><strong>{{ p.name }}</strong></td>
              <td>{{ p.phone }}</td>
              <td class="muted">{{ p.notes || '—' }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  `,
})
export class PatientsComponent implements OnInit {
  patients: Patient[] = [];
  search = '';
  showForm = false;
  error = '';
  success = '';
  form = { name: '', phone: '', notes: '' };

  constructor(private readonly api: ApiService) {}

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.api.getPatients(this.search).subscribe({
      next: (rows) => (this.patients = rows),
      error: (err) => (this.error = err?.error?.error ?? 'Erro ao carregar pacientes.'),
    });
  }

  create(): void {
    this.error = '';
    this.success = '';
    this.api.createPatient(this.form).subscribe({
      next: () => {
        this.success = 'Paciente cadastrado com sucesso.';
        this.form = { name: '', phone: '', notes: '' };
        this.showForm = false;
        this.load();
      },
      error: (err) => (this.error = err?.error?.error ?? 'Erro ao cadastrar paciente.'),
    });
  }
}
