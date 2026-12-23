import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import {
  Appointment,
  AppointmentStatus,
  ClinicSettings,
  DashboardData,
  Patient,
  Procedure,
  Professional,
  User,
} from './models';

const TOKEN_KEY = 'agenda_odonto_token';
const USER_KEY = 'agenda_odonto_user';

@Injectable({ providedIn: 'root' })
export class AuthService {
  constructor(private readonly http: HttpClient) {}

  get token(): string | null {
    return localStorage.getItem(TOKEN_KEY);
  }

  get user(): User | null {
    const raw = localStorage.getItem(USER_KEY);
    if (!raw) return null;
    try {
      return JSON.parse(raw) as User;
    } catch {
      return null;
    }
  }

  get isAuthenticated(): boolean {
    return Boolean(this.token);
  }

  saveSession(token: string, user: User): void {
    localStorage.setItem(TOKEN_KEY, token);
    localStorage.setItem(USER_KEY, JSON.stringify(user));
  }

  logout(): void {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
  }

  login(email: string, password: string): Observable<{ token: string; user: User }> {
    return this.http.post<{ token: string; user: User }>('/api/auth/login', { email, password });
  }
}

@Injectable({ providedIn: 'root' })
export class ApiService {
  constructor(
    private readonly http: HttpClient,
    private readonly auth: AuthService
  ) {}

  private headers(): HttpHeaders {
    const token = this.auth.token;
    return token ? new HttpHeaders({ Authorization: `Bearer ${token}` }) : new HttpHeaders();
  }

  getDashboard(): Observable<DashboardData> {
    return this.http.get<DashboardData>('/api/dashboard', { headers: this.headers() });
  }

  getClinicSettings(): Observable<ClinicSettings> {
    return this.http.get<ClinicSettings>('/api/clinic-settings', { headers: this.headers() });
  }

  getPatients(search = ''): Observable<Patient[]> {
    const params = search.trim() ? new HttpParams().set('search', search.trim()) : undefined;
    return this.http.get<Patient[]>('/api/patients', { headers: this.headers(), params });
  }

  createPatient(payload: { name: string; phone: string; notes: string }): Observable<Patient> {
    return this.http.post<Patient>('/api/patients', payload, { headers: this.headers() });
  }

  getProfessionals(): Observable<Professional[]> {
    return this.http.get<Professional[]>('/api/professionals', { headers: this.headers() });
  }

  createProfessional(payload: { name: string; specialty: string; cro: string }): Observable<Professional> {
    return this.http.post<Professional>('/api/professionals', payload, { headers: this.headers() });
  }

  getProcedures(): Observable<Procedure[]> {
    return this.http.get<Procedure[]>('/api/procedures', { headers: this.headers() });
  }

  createProcedure(payload: { name: string; duration_minutes: number; price_cents: number }): Observable<Procedure> {
    return this.http.post<Procedure>('/api/procedures', payload, { headers: this.headers() });
  }

  getAppointments(date: string, view: 'day' | 'week', professionalId?: number): Observable<Appointment[]> {
    let params = new HttpParams().set('date', date).set('view', view);
    if (professionalId) {
      params = params.set('professional_id', String(professionalId));
    }
    return this.http.get<Appointment[]>('/api/appointments', { headers: this.headers(), params });
  }

  createAppointment(payload: {
    patient_id: number;
    professional_id: number;
    procedure_id: number;
    date: string;
    start_time: string;
    notes: string;
  }): Observable<Appointment> {
    return this.http.post<Appointment>('/api/appointments', payload, { headers: this.headers() });
  }

  rescheduleAppointment(
    id: number,
    payload: { date: string; start_time: string; professional_id?: number; procedure_id?: number }
  ): Observable<Appointment> {
    return this.http.put<Appointment>(`/api/appointments/${id}/reschedule`, payload, {
      headers: this.headers(),
    });
  }

  updateAppointmentStatus(id: number, status: AppointmentStatus): Observable<Appointment> {
    return this.http.patch<Appointment>(
      `/api/appointments/${id}/status`,
      { status },
      { headers: this.headers() }
    );
  }

  cancelAppointment(id: number): Observable<Appointment> {
    return this.http.post<Appointment>(`/api/appointments/${id}/cancel`, {}, { headers: this.headers() });
  }
}
