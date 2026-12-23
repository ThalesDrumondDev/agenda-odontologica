export type AppointmentStatus =
  | 'agendado'
  | 'confirmado'
  | 'concluido'
  | 'faltou'
  | 'cancelado';

export const APPOINTMENT_STATUSES: readonly AppointmentStatus[] = [
  'agendado',
  'confirmado',
  'concluido',
  'faltou',
  'cancelado',
];

export const ACTIVE_BLOCKING_STATUSES: readonly AppointmentStatus[] = [
  'agendado',
  'confirmado',
  'concluido',
];

export interface UserRecord {
  id: number;
  name: string;
  email: string;
  password_hash: string;
  role: string;
  created_at: string;
}

export interface PatientRecord {
  id: number;
  name: string;
  phone: string;
  notes: string;
  created_at: string;
}

export interface ProfessionalRecord {
  id: number;
  name: string;
  specialty: string;
  cro: string;
  active: number;
  created_at: string;
}

export interface ProcedureRecord {
  id: number;
  name: string;
  duration_minutes: number;
  price_cents: number;
  created_at: string;
}

export interface AppointmentRecord {
  id: number;
  patient_id: number;
  professional_id: number;
  procedure_id: number;
  date: string; // YYYY-MM-DD
  start_time: string; // HH:MM
  end_time: string; // HH:MM
  status: AppointmentStatus;
  notes: string;
  created_at: string;
  updated_at: string;
}

export interface AppointmentDetailed extends AppointmentRecord {
  patient_name: string;
  patient_phone: string;
  professional_name: string;
  professional_specialty: string;
  procedure_name: string;
  duration_minutes: number;
}
