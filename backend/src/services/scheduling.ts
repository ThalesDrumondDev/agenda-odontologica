import { DatabaseSync } from 'node:sqlite';
import { AppConfig } from '../config';
import { AppError } from '../errors';
import { ACTIVE_BLOCKING_STATUSES } from '../types';

export function timeToMinutes(hhmm: string): number {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(hhmm);
  if (!match) {
    throw new AppError(400, `Horário inválido: "${hhmm}". Use o formato HH:MM.`);
  }
  return Number(match[1]) * 60 + Number(match[2]);
}

export function minutesToTime(totalMinutes: number): string {
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function parseDateParts(dateStr: string): { year: number; month: number; day: number; dayOfWeek: number } {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
  if (!match) {
    throw new AppError(400, `Data inválida: "${dateStr}". Use o formato YYYY-MM-DD.`);
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const dt = new Date(year, month - 1, day);
  if (dt.getFullYear() !== year || dt.getMonth() !== month - 1 || dt.getDate() !== day) {
    throw new AppError(400, `Data inexistente: "${dateStr}".`);
  }
  return { year, month, day, dayOfWeek: dt.getDay() };
}

export function formatLocalDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function getWeekBounds(dateStr: string): { start: string; end: string } {
  const { year, month, day, dayOfWeek } = parseDateParts(dateStr);
  // Segunda-feira como início da semana
  const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
  const monday = new Date(year, month - 1, day + diffToMonday);
  const saturday = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 5);
  return { start: formatLocalDate(monday), end: formatLocalDate(saturday) };
}

export function intervalsOverlap(startA: number, endA: number, startB: number, endB: number): boolean {
  // Horário encostado (endA === startB ou startA === endB) NÃO gera conflito
  return startA < endB && endA > startB;
}

export interface ValidateSlotInput {
  db: DatabaseSync;
  config: AppConfig;
  professionalId: number;
  date: string;
  startTime: string;
  durationMinutes: number;
  excludeAppointmentId?: number;
  now?: Date;
}

export function validateAppointmentSlot(input: ValidateSlotInput): { endTime: string } {
  const {
    db,
    config,
    professionalId,
    date,
    startTime,
    durationMinutes,
    excludeAppointmentId,
    now = new Date(),
  } = input;

  const { year, month, day, dayOfWeek } = parseDateParts(date);

  // Regra 1: fechada aos domingos (segunda a sábado permitidos)
  if (dayOfWeek === 0) {
    throw new AppError(400, 'A clínica está fechada aos domingos. Escolha uma data de segunda a sábado.');
  }

  const startMin = timeToMinutes(startTime);
  const endMin = startMin + durationMinutes;
  const openMin = timeToMinutes(config.clinicOpenHour);
  const closeMin = timeToMinutes(config.clinicCloseHour);

  // Regra 2: dentro do horário de funcionamento (início e término)
  if (startMin < openMin || endMin > closeMin) {
    throw new AppError(
      400,
      `Horário fora do expediente da clínica (${config.clinicOpenHour} às ${config.clinicCloseHour}), considerando a duração de ${durationMinutes} min.`
    );
  }

  // Regra 3: não permitir agendar no passado
  const appointmentStartDate = new Date(year, month - 1, day, Math.floor(startMin / 60), startMin % 60, 0, 0);
  if (appointmentStartDate.getTime() < now.getTime()) {
    throw new AppError(400, 'Não é permitido agendar em data ou horário no passado.');
  }

  // Regra 4: sem sobreposição para o mesmo profissional (cancelado e faltou liberam o horário)
  const placeholders = ACTIVE_BLOCKING_STATUSES.map(() => '?').join(', ');
  const rows = db
    .prepare(
      excludeAppointmentId !== undefined
        ? `SELECT id, start_time, end_time FROM appointments
           WHERE professional_id = ? AND date = ? AND status IN (${placeholders}) AND id != ?`
        : `SELECT id, start_time, end_time FROM appointments
           WHERE professional_id = ? AND date = ? AND status IN (${placeholders})`
    )
    .all(
      ...(excludeAppointmentId !== undefined
        ? [professionalId, date, ...ACTIVE_BLOCKING_STATUSES, excludeAppointmentId]
        : [professionalId, date, ...ACTIVE_BLOCKING_STATUSES])
    ) as Array<{ id: number; start_time: string; end_time: string }>;

  for (const existing of rows) {
    const existingStart = timeToMinutes(existing.start_time);
    const existingEnd = timeToMinutes(existing.end_time);
    if (intervalsOverlap(startMin, endMin, existingStart, existingEnd)) {
      throw new AppError(
        409,
        `Conflito de horário: o profissional já possui agendamento das ${existing.start_time} às ${existing.end_time}.`
      );
    }
  }

  return { endTime: minutesToTime(endMin) };
}

export interface FreeSlot {
  professional_id: number;
  professional_name: string;
  date: string;
  start_time: string;
  end_time: string;
}

export function findNextFreeSlots(
  db: DatabaseSync,
  config: AppConfig,
  now: Date = new Date(),
  slotDurationMinutes = 30,
  limit = 6
): FreeSlot[] {
  const professionals = db
    .prepare('SELECT id, name FROM professionals WHERE active = 1 ORDER BY name ASC')
    .all() as Array<{ id: number; name: string }>;

  if (professionals.length === 0) return [];

  const openMin = timeToMinutes(config.clinicOpenHour);
  const closeMin = timeToMinutes(config.clinicCloseHour);
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  const placeholders = ACTIVE_BLOCKING_STATUSES.map(() => '?').join(', ');
  const results: FreeSlot[] = [];

  for (let dayOffset = 0; dayOffset < 7 && results.length < limit; dayOffset++) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + dayOffset);
    if (d.getDay() === 0) continue; // Domingo fechado

    const dateStr = formatLocalDate(d);
    const minStart = dayOffset === 0 ? Math.max(openMin, Math.ceil(nowMinutes / 30) * 30) : openMin;

    for (let t = minStart; t + slotDurationMinutes <= closeMin && results.length < limit; t += 30) {
      for (const prof of professionals) {
        if (results.length >= limit) break;
        const rows = db
          .prepare(
            `SELECT start_time, end_time FROM appointments
             WHERE professional_id = ? AND date = ? AND status IN (${placeholders})`
          )
          .all(prof.id, dateStr, ...ACTIVE_BLOCKING_STATUSES) as Array<{
          start_time: string;
          end_time: string;
        }>;

        const hasConflict = rows.some((r) =>
          intervalsOverlap(t, t + slotDurationMinutes, timeToMinutes(r.start_time), timeToMinutes(r.end_time))
        );

        if (!hasConflict) {
          results.push({
            professional_id: prof.id,
            professional_name: prof.name,
            date: dateStr,
            start_time: minutesToTime(t),
            end_time: minutesToTime(t + slotDurationMinutes),
          });
        }
      }
    }
  }

  return results;
}
