export type AppointmentStatus =
  | 'agendado'
  | 'confirmado'
  | 'concluido'
  | 'faltou'
  | 'cancelado';

export interface User {
  id: number;
  name: string;
  email: string;
  role: string;
}

export interface Patient {
  id: number;
  name: string;
  phone: string;
  notes: string;
  created_at: string;
}

export interface Professional {
  id: number;
  name: string;
  specialty: string;
  cro: string;
  active: number;
}

export interface Procedure {
  id: number;
  name: string;
  duration_minutes: number;
  price_cents: number;
}

export interface Appointment {
  id: number;
  patient_id: number;
  professional_id: number;
  procedure_id: number;
  date: string;
  start_time: string;
  end_time: string;
  status: AppointmentStatus;
  notes: string;
  patient_name: string;
  patient_phone: string;
  professional_name: string;
  professional_specialty: string;
  procedure_name: string;
  duration_minutes: number;
}

export interface FreeSlot {
  professional_id: number;
  professional_name: string;
  date: string;
  start_time: string;
  end_time: string;
}

export interface DashboardData {
  today: string;
  week_start: string;
  week_end: string;
  today_appointments: Appointment[];
  today_total: number;
  week_no_shows: number;
  next_free_slots: FreeSlot[];
}

export interface ClinicSettings {
  open_hour: string;
  close_hour: string;
  open_days: string;
}
