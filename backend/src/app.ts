import express, { Request, Response, NextFunction } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { DatabaseSync } from 'node:sqlite';
import { AppConfig } from './config';
import { AppError } from './errors';
import { createAuthMiddleware } from './middleware/auth';
import {
  APPOINTMENT_STATUSES,
  AppointmentDetailed,
  AppointmentRecord,
  AppointmentStatus,
  PatientRecord,
  ProcedureRecord,
  ProfessionalRecord,
  UserRecord,
} from './types';
import {
  findNextFreeSlots,
  formatLocalDate,
  getWeekBounds,
  validateAppointmentSlot,
} from './services/scheduling';

export interface CreateAppOptions {
  db: DatabaseSync;
  config: AppConfig;
  nowProvider?: () => Date;
}

const loginSchema = z.object({
  email: z.string().trim().email('E-mail inválido.'),
  password: z.string().min(1, 'Senha é obrigatória.'),
});

const patientSchema = z.object({
  name: z.string().trim().min(2, 'Nome deve ter pelo menos 2 caracteres.').max(120),
  phone: z.string().trim().min(8, 'Telefone inválido.').max(30),
  notes: z.string().trim().max(500).optional().default(''),
});

const professionalSchema = z.object({
  name: z.string().trim().min(2, 'Nome deve ter pelo menos 2 caracteres.').max(120),
  specialty: z.string().trim().min(2, 'Especialidade obrigatória.').max(80),
  cro: z.string().trim().min(3, 'Registro profissional obrigatório.').max(30),
});

const procedureSchema = z.object({
  name: z.string().trim().min(2, 'Nome do procedimento obrigatório.').max(100),
  duration_minutes: z
    .number()
    .int('Duração deve ser um número inteiro de minutos.')
    .min(10, 'Duração mínima de 10 minutos.')
    .max(360, 'Duração máxima de 360 minutos.'),
  price_cents: z.number().int().min(0).optional().default(0),
});

const createAppointmentSchema = z.object({
  patient_id: z.number().int().positive(),
  professional_id: z.number().int().positive(),
  procedure_id: z.number().int().positive(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Data deve estar no formato YYYY-MM-DD.'),
  start_time: z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/, 'Horário deve estar no formato HH:MM.'),
  notes: z.string().trim().max(500).optional().default(''),
});

const rescheduleSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Data deve estar no formato YYYY-MM-DD.'),
  start_time: z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/, 'Horário deve estar no formato HH:MM.'),
  professional_id: z.number().int().positive().optional(),
  procedure_id: z.number().int().positive().optional(),
  notes: z.string().trim().max(500).optional(),
});

const statusSchema = z.object({
  status: z.enum(APPOINTMENT_STATUSES as [AppointmentStatus, ...AppointmentStatus[]]),
});

function parseId(raw: string | string[] | undefined): number {
  const value = Array.isArray(raw) ? raw[0] : raw;
  const id = Number(value);
  if (!Number.isInteger(id) || id <= 0) {
    throw new AppError(400, 'ID inválido.');
  }
  return id;
}

const APPOINTMENT_SELECT = `
  SELECT
    a.id, a.patient_id, a.professional_id, a.procedure_id,
    a.date, a.start_time, a.end_time, a.status, a.notes,
    a.created_at, a.updated_at,
    p.name AS patient_name, p.phone AS patient_phone,
    pr.name AS professional_name, pr.specialty AS professional_specialty,
    proc.name AS procedure_name, proc.duration_minutes
  FROM appointments a
  JOIN patients p ON p.id = a.patient_id
  JOIN professionals pr ON pr.id = a.professional_id
  JOIN procedures proc ON proc.id = a.procedure_id
`;

export function createApp({ db, config, nowProvider = () => new Date() }: CreateAppOptions) {
  const app = express();
  const requireAuth = createAuthMiddleware(config.jwtSecret);

  const allowedOrigins = config.corsOrigin
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  app.use(helmet());
  app.use(
    cors({
      origin: (origin, callback) => {
        // Permite requisições sem Origin (curl, healthcheck, same-origin via proxy)
        if (!origin || allowedOrigins.includes(origin)) {
          callback(null, true);
          return;
        }
        callback(new AppError(403, 'Origem não permitida pela política de CORS.'));
      },
      credentials: false,
    })
  );
  app.use(express.json({ limit: '100kb' }));

  const loginLimiter = rateLimit({
    windowMs: config.loginRateLimitWindowMs,
    max: config.loginRateLimitMax,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Muitas tentativas de login. Tente novamente em alguns minutos.' },
  });

  // Healthcheck (público para Docker/orquestrador)
  app.get('/api/health', (_req: Request, res: Response) => {
    db.prepare('SELECT 1').get();
    res.json({ status: 'ok' });
  });

  // --- Autenticação ---
  app.post('/api/auth/login', loginLimiter, (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = loginSchema.safeParse(req.body);
      if (!parsed.success) {
        throw new AppError(400, parsed.error.issues[0]?.message ?? 'Dados de login inválidos.');
      }

      const user = db
        .prepare('SELECT id, name, email, password_hash, role, created_at FROM users WHERE email = ?')
        .get(parsed.data.email.toLowerCase()) as UserRecord | undefined;

      if (!user || !bcrypt.compareSync(parsed.data.password, user.password_hash)) {
        throw new AppError(401, 'E-mail ou senha incorretos.');
      }

      const token = jwt.sign(
        { sub: user.id, email: user.email, name: user.name, role: user.role },
        config.jwtSecret,
        { expiresIn: '8h' }
      );

      res.json({
        token,
        user: { id: user.id, name: user.name, email: user.email, role: user.role },
      });
    } catch (err) {
      next(err);
    }
  });

  // Todas as rotas abaixo exigem autenticação
  app.use('/api', requireAuth);

  app.get('/api/auth/me', (req: Request, res: Response) => {
    res.json({ user: req.user });
  });

  app.get('/api/clinic-settings', (_req: Request, res: Response) => {
    res.json({
      open_hour: config.clinicOpenHour,
      close_hour: config.clinicCloseHour,
      open_days: 'Segunda a sábado (fechada aos domingos)',
    });
  });

  // --- Painel Inicial ---
  app.get('/api/dashboard', (_req: Request, res: Response) => {
    const now = nowProvider();
    const today = formatLocalDate(now);
    const week = getWeekBounds(today);

    const todayAppointments = db
      .prepare(`${APPOINTMENT_SELECT} WHERE a.date = ? ORDER BY a.start_time ASC`)
      .all(today) as unknown as AppointmentDetailed[];

    const weekNoShowsRow = db
      .prepare(
        `SELECT COUNT(*) AS count FROM appointments
         WHERE date BETWEEN ? AND ? AND status = 'faltou'`
      )
      .get(week.start, week.end) as { count: number };

    const nextFreeSlots = findNextFreeSlots(db, config, now, 30, 6);

    res.json({
      today,
      week_start: week.start,
      week_end: week.end,
      today_appointments: todayAppointments,
      today_total: todayAppointments.filter((a) => a.status !== 'cancelado').length,
      week_no_shows: weekNoShowsRow.count,
      next_free_slots: nextFreeSlots,
    });
  });

  // --- Pacientes ---
  app.get('/api/patients', (req: Request, res: Response) => {
    const q = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const rows = q
      ? (db
          .prepare('SELECT id, name, phone, notes, created_at FROM patients WHERE name LIKE ? ORDER BY name ASC')
          .all(`%${q}%`) as unknown as PatientRecord[])
      : (db
          .prepare('SELECT id, name, phone, notes, created_at FROM patients ORDER BY name ASC')
          .all() as unknown as PatientRecord[]);
    res.json(rows);
  });

  app.post('/api/patients', (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = patientSchema.safeParse(req.body);
      if (!parsed.success) {
        throw new AppError(400, parsed.error.issues[0]?.message ?? 'Dados de paciente inválidos.');
      }
      const info = db
        .prepare('INSERT INTO patients (name, phone, notes) VALUES (?, ?, ?)')
        .run(parsed.data.name, parsed.data.phone, parsed.data.notes);
      const patient = db
        .prepare('SELECT id, name, phone, notes, created_at FROM patients WHERE id = ?')
        .get(Number(info.lastInsertRowid)) as unknown as PatientRecord;
      res.status(201).json(patient);
    } catch (err) {
      next(err);
    }
  });

  app.put('/api/patients/:id', (req: Request, res: Response, next: NextFunction) => {
    try {
      const id = parseId(req.params.id);
      const existing = db.prepare('SELECT id FROM patients WHERE id = ?').get(id);
      if (!existing) throw new AppError(404, 'Paciente não encontrado.');

      const parsed = patientSchema.safeParse(req.body);
      if (!parsed.success) {
        throw new AppError(400, parsed.error.issues[0]?.message ?? 'Dados de paciente inválidos.');
      }
      db.prepare('UPDATE patients SET name = ?, phone = ?, notes = ? WHERE id = ?').run(
        parsed.data.name,
        parsed.data.phone,
        parsed.data.notes,
        id
      );
      const patient = db
        .prepare('SELECT id, name, phone, notes, created_at FROM patients WHERE id = ?')
        .get(id) as unknown as PatientRecord;
      res.json(patient);
    } catch (err) {
      next(err);
    }
  });

  // --- Profissionais ---
  app.get('/api/professionals', (_req: Request, res: Response) => {
    const rows = db
      .prepare('SELECT id, name, specialty, cro, active, created_at FROM professionals ORDER BY name ASC')
      .all() as unknown as ProfessionalRecord[];
    res.json(rows);
  });

  app.post('/api/professionals', (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = professionalSchema.safeParse(req.body);
      if (!parsed.success) {
        throw new AppError(400, parsed.error.issues[0]?.message ?? 'Dados de profissional inválidos.');
      }
      const info = db
        .prepare('INSERT INTO professionals (name, specialty, cro) VALUES (?, ?, ?)')
        .run(parsed.data.name, parsed.data.specialty, parsed.data.cro);
      const professional = db
        .prepare('SELECT id, name, specialty, cro, active, created_at FROM professionals WHERE id = ?')
        .get(Number(info.lastInsertRowid)) as unknown as ProfessionalRecord;
      res.status(201).json(professional);
    } catch (err) {
      next(err);
    }
  });

  // --- Procedimentos ---
  app.get('/api/procedures', (_req: Request, res: Response) => {
    const rows = db
      .prepare('SELECT id, name, duration_minutes, price_cents, created_at FROM procedures ORDER BY name ASC')
      .all() as unknown as ProcedureRecord[];
    res.json(rows);
  });

  app.post('/api/procedures', (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = procedureSchema.safeParse(req.body);
      if (!parsed.success) {
        throw new AppError(400, parsed.error.issues[0]?.message ?? 'Dados de procedimento inválidos.');
      }
      const info = db
        .prepare('INSERT INTO procedures (name, duration_minutes, price_cents) VALUES (?, ?, ?)')
        .run(parsed.data.name, parsed.data.duration_minutes, parsed.data.price_cents);
      const procedure = db
        .prepare('SELECT id, name, duration_minutes, price_cents, created_at FROM procedures WHERE id = ?')
        .get(Number(info.lastInsertRowid)) as unknown as ProcedureRecord;
      res.status(201).json(procedure);
    } catch (err) {
      next(err);
    }
  });

  // --- Agendamentos ---
  app.get('/api/appointments', (req: Request, res: Response, next: NextFunction) => {
    try {
      const dateParam = typeof req.query.date === 'string' ? req.query.date.trim() : '';
      const view = req.query.view === 'week' ? 'week' : 'day';
      const profParam = typeof req.query.professional_id === 'string' ? req.query.professional_id.trim() : '';

      const baseDate = dateParam || formatLocalDate(nowProvider());
      let where = '';
      const params: Array<string | number> = [];

      if (view === 'week') {
        const bounds = getWeekBounds(baseDate);
        where = 'WHERE a.date BETWEEN ? AND ?';
        params.push(bounds.start, bounds.end);
      } else {
        where = 'WHERE a.date = ?';
        params.push(baseDate);
      }

      if (profParam) {
        const profId = parseId(profParam);
        where += ' AND a.professional_id = ?';
        params.push(profId);
      }

      const rows = db
        .prepare(`${APPOINTMENT_SELECT} ${where} ORDER BY a.date ASC, a.start_time ASC`)
        .all(...params) as unknown as AppointmentDetailed[];

      res.json(rows);
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/appointments', (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = createAppointmentSchema.safeParse(req.body);
      if (!parsed.success) {
        throw new AppError(400, parsed.error.issues[0]?.message ?? 'Dados de agendamento inválidos.');
      }

      const { patient_id, professional_id, procedure_id, date, start_time, notes } = parsed.data;

      const patient = db.prepare('SELECT id FROM patients WHERE id = ?').get(patient_id);
      if (!patient) throw new AppError(404, 'Paciente não encontrado.');

      const professional = db
        .prepare('SELECT id FROM professionals WHERE id = ? AND active = 1')
        .get(professional_id);
      if (!professional) throw new AppError(404, 'Profissional não encontrado.');

      const procedure = db
        .prepare('SELECT id, duration_minutes FROM procedures WHERE id = ?')
        .get(procedure_id) as { id: number; duration_minutes: number } | undefined;
      if (!procedure) throw new AppError(404, 'Procedimento não encontrado.');

      const { endTime } = validateAppointmentSlot({
        db,
        config,
        professionalId: professional_id,
        date,
        startTime: start_time,
        durationMinutes: procedure.duration_minutes,
        now: nowProvider(),
      });

      const info = db
        .prepare(
          `INSERT INTO appointments
            (patient_id, professional_id, procedure_id, date, start_time, end_time, status, notes)
           VALUES (?, ?, ?, ?, ?, ?, 'agendado', ?)`
        )
        .run(patient_id, professional_id, procedure_id, date, start_time, endTime, notes);

      const created = db
        .prepare(`${APPOINTMENT_SELECT} WHERE a.id = ?`)
        .get(Number(info.lastInsertRowid)) as unknown as AppointmentDetailed;

      res.status(201).json(created);
    } catch (err) {
      next(err);
    }
  });

  app.put('/api/appointments/:id/reschedule', (req: Request, res: Response, next: NextFunction) => {
    try {
      const id = parseId(req.params.id);
      const existing = db
        .prepare('SELECT * FROM appointments WHERE id = ?')
        .get(id) as unknown as AppointmentRecord | undefined;

      if (!existing) throw new AppError(404, 'Agendamento não encontrado.');

      const parsed = rescheduleSchema.safeParse(req.body);
      if (!parsed.success) {
        throw new AppError(400, parsed.error.issues[0]?.message ?? 'Dados de remarcação inválidos.');
      }

      const targetProfId = parsed.data.professional_id ?? existing.professional_id;
      const targetProcId = parsed.data.procedure_id ?? existing.procedure_id;
      const targetNotes = parsed.data.notes ?? existing.notes;

      const professional = db
        .prepare('SELECT id FROM professionals WHERE id = ? AND active = 1')
        .get(targetProfId);
      if (!professional) throw new AppError(404, 'Profissional não encontrado.');

      const procedure = db
        .prepare('SELECT id, duration_minutes FROM procedures WHERE id = ?')
        .get(targetProcId) as { id: number; duration_minutes: number } | undefined;
      if (!procedure) throw new AppError(404, 'Procedimento não encontrado.');

      const { endTime } = validateAppointmentSlot({
        db,
        config,
        professionalId: targetProfId,
        date: parsed.data.date,
        startTime: parsed.data.start_time,
        durationMinutes: procedure.duration_minutes,
        excludeAppointmentId: id,
        now: nowProvider(),
      });

      db.prepare(
        `UPDATE appointments
         SET professional_id = ?, procedure_id = ?, date = ?, start_time = ?, end_time = ?,
             status = 'agendado', notes = ?, updated_at = datetime('now')
         WHERE id = ?`
      ).run(targetProfId, targetProcId, parsed.data.date, parsed.data.start_time, endTime, targetNotes, id);

      const updated = db
        .prepare(`${APPOINTMENT_SELECT} WHERE a.id = ?`)
        .get(id) as unknown as AppointmentDetailed;

      res.json(updated);
    } catch (err) {
      next(err);
    }
  });

  app.patch('/api/appointments/:id/status', (req: Request, res: Response, next: NextFunction) => {
    try {
      const id = parseId(req.params.id);
      const existing = db.prepare('SELECT id FROM appointments WHERE id = ?').get(id);
      if (!existing) throw new AppError(404, 'Agendamento não encontrado.');

      const parsed = statusSchema.safeParse(req.body);
      if (!parsed.success) {
        throw new AppError(400, 'Status inválido.');
      }

      db.prepare(
        `UPDATE appointments SET status = ?, updated_at = datetime('now') WHERE id = ?`
      ).run(parsed.data.status, id);

      const updated = db
        .prepare(`${APPOINTMENT_SELECT} WHERE a.id = ?`)
        .get(id) as unknown as AppointmentDetailed;

      res.json(updated);
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/appointments/:id/cancel', (req: Request, res: Response, next: NextFunction) => {
    try {
      const id = parseId(req.params.id);
      const existing = db.prepare('SELECT id FROM appointments WHERE id = ?').get(id);
      if (!existing) throw new AppError(404, 'Agendamento não encontrado.');

      db.prepare(
        `UPDATE appointments SET status = 'cancelado', updated_at = datetime('now') WHERE id = ?`
      ).run(id);

      const updated = db
        .prepare(`${APPOINTMENT_SELECT} WHERE a.id = ?`)
        .get(id) as unknown as AppointmentDetailed;

      res.json(updated);
    } catch (err) {
      next(err);
    }
  });

  // Rota não encontrada
  app.use((_req: Request, _res: Response, next: NextFunction) => {
    next(new AppError(404, 'Recurso não encontrado.'));
  });

  // Handler global de erros
  app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof AppError) {
      res.status(err.statusCode).json({ error: err.message });
      return;
    }
    console.error('[API Error]', err);
    res.status(500).json({ error: 'Erro interno do servidor.' });
  });

  return app;
}
