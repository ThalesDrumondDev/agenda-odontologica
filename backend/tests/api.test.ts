import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import request from 'supertest';
import { DatabaseSync } from 'node:sqlite';
import { createDatabase } from '../src/db/database';
import { seedDatabase } from '../src/db/seed';
import { createApp } from '../src/app';
import { AppConfig } from '../src/config';

// Data fixa de referência: terça-feira 2026-06-09 às 08:00 (seg=08, ter=09, ..., sáb=13, dom=14)
const FIXED_NOW = new Date(2026, 5, 9, 8, 0, 0, 0);

function makeConfig(overrides: Partial<AppConfig> = {}): AppConfig {
  return {
    port: 0,
    nodeEnv: 'test',
    jwtSecret: 'test-only-secret-key-for-vitest',
    corsOrigin: 'http://localhost:4200',
    dbPath: ':memory:',
    clinicOpenHour: '08:00',
    clinicCloseHour: '18:00',
    demoUserEmail: 'recepcao@clinica-demo.local',
    demoUserPassword: 'TestPassword@123',
    demoUserName: 'Recepção Teste',
    loginRateLimitMax: 5,
    loginRateLimitWindowMs: 60_000,
    ...overrides,
  };
}

describe('API agenda-odontologica — regras de negócio e segurança', () => {
  let db: DatabaseSync;
  let app: ReturnType<typeof createApp>;
  let config: AppConfig;
  let token: string;

  beforeEach(async () => {
    config = makeConfig();
    db = createDatabase(':memory:');
    seedDatabase(db, config, FIXED_NOW);
    app = createApp({ db, config, nowProvider: () => FIXED_NOW });

    const loginRes = await request(app)
      .post('/api/auth/login')
      .send({ email: config.demoUserEmail, password: config.demoUserPassword });
    expect(loginRes.status).toBe(200);
    token = loginRes.body.token;
  });

  afterEach(() => {
    db.close();
  });

  it('deve responder ok no healthcheck', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok' });
  });

  it('deve armazenar a senha como hash bcrypt (nunca em texto puro)', () => {
    const user = db
      .prepare('SELECT password_hash FROM users WHERE email = ?')
      .get(config.demoUserEmail) as { password_hash: string };
    expect(user.password_hash).not.toBe(config.demoUserPassword);
    expect(user.password_hash.startsWith('$2')).toBe(true);
  });

  it('deve bloquear rotas protegidas sem token (401)', async () => {
    const res = await request(app).get('/api/patients');
    expect(res.status).toBe(401);
  });

  it('deve recusar login com senha incorreta (401) e aplicar rate limit (429)', async () => {
    const limitedApp = createApp({
      db,
      config: makeConfig({ loginRateLimitMax: 2 }),
      nowProvider: () => FIXED_NOW,
    });

    const r1 = await request(limitedApp)
      .post('/api/auth/login')
      .send({ email: config.demoUserEmail, password: 'wrong' });
    const r2 = await request(limitedApp)
      .post('/api/auth/login')
      .send({ email: config.demoUserEmail, password: 'wrong' });
    const r3 = await request(limitedApp)
      .post('/api/auth/login')
      .send({ email: config.demoUserEmail, password: 'wrong' });

    expect(r1.status).toBe(401);
    expect(r2.status).toBe(401);
    expect(r3.status).toBe(429);
  });

  it('deve cadastrar e buscar paciente por nome', async () => {
    const createRes = await request(app)
      .post('/api/patients')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Carla Zanon Demo', phone: '(11) 90000-9999', notes: 'Paciente teste' });

    expect(createRes.status).toBe(201);
    expect(createRes.body.name).toBe('Carla Zanon Demo');

    const searchRes = await request(app)
      .get('/api/patients?search=Zanon')
      .set('Authorization', `Bearer ${token}`);

    expect(searchRes.status).toBe(200);
    expect(searchRes.body).toHaveLength(1);
    expect(searchRes.body[0].name).toBe('Carla Zanon Demo');
  });

  it('deve permitir horário encostado no término do agendamento anterior', async () => {
    // Dia livre futuro: quarta-feira 2026-06-10 (prof 3 está livre neste horário)
    const first = await request(app)
      .post('/api/appointments')
      .set('Authorization', `Bearer ${token}`)
      .send({
        patient_id: 1,
        professional_id: 3,
        procedure_id: 1, // 30 min -> 11:00 às 11:30
        date: '2026-06-10',
        start_time: '11:00',
      });
    expect(first.status).toBe(201);
    expect(first.body.end_time).toBe('11:30');

    const adjacent = await request(app)
      .post('/api/appointments')
      .set('Authorization', `Bearer ${token}`)
      .send({
        patient_id: 2,
        professional_id: 3,
        procedure_id: 2, // 45 min -> 11:30 às 12:15
        date: '2026-06-10',
        start_time: '11:30',
      });
    expect(adjacent.status).toBe(201);
    expect(adjacent.body.end_time).toBe('12:15');
  });

  it('deve bloquear sobreposição parcial para o mesmo profissional (409)', async () => {
    const first = await request(app)
      .post('/api/appointments')
      .set('Authorization', `Bearer ${token}`)
      .send({
        patient_id: 1,
        professional_id: 3,
        procedure_id: 3, // 60 min -> 13:00 às 14:00
        date: '2026-06-11',
        start_time: '13:00',
      });
    expect(first.status).toBe(201);

    const overlap = await request(app)
      .post('/api/appointments')
      .set('Authorization', `Bearer ${token}`)
      .send({
        patient_id: 2,
        professional_id: 3,
        procedure_id: 1, // 30 min -> 13:30 às 14:00 (conflito)
        date: '2026-06-11',
        start_time: '13:30',
      });
    expect(overlap.status).toBe(409);
    expect(overlap.body.error).toMatch(/Conflito de horário/i);
  });

  it('deve permitir mesmo horário para profissionais diferentes', async () => {
    const r1 = await request(app)
      .post('/api/appointments')
      .set('Authorization', `Bearer ${token}`)
      .send({
        patient_id: 1,
        professional_id: 1,
        procedure_id: 1,
        date: '2026-06-12',
        start_time: '10:00',
      });
    const r2 = await request(app)
      .post('/api/appointments')
      .set('Authorization', `Bearer ${token}`)
      .send({
        patient_id: 2,
        professional_id: 2,
        procedure_id: 1,
        date: '2026-06-12',
        start_time: '10:00',
      });

    expect(r1.status).toBe(201);
    expect(r2.status).toBe(201);
  });

  it('deve liberar o horário quando o agendamento é cancelado', async () => {
    const first = await request(app)
      .post('/api/appointments')
      .set('Authorization', `Bearer ${token}`)
      .send({
        patient_id: 1,
        professional_id: 3,
        procedure_id: 3, // 14:00 às 15:00
        date: '2026-06-12',
        start_time: '14:00',
      });
    expect(first.status).toBe(201);

    const cancelRes = await request(app)
      .post(`/api/appointments/${first.body.id}/cancel`)
      .set('Authorization', `Bearer ${token}`);
    expect(cancelRes.status).toBe(200);
    expect(cancelRes.body.status).toBe('cancelado');

    const reuse = await request(app)
      .post('/api/appointments')
      .set('Authorization', `Bearer ${token}`)
      .send({
        patient_id: 2,
        professional_id: 3,
        procedure_id: 3,
        date: '2026-06-12',
        start_time: '14:00',
      });
    expect(reuse.status).toBe(201);
  });

  it('deve liberar o horário quando o agendamento é marcado como faltou', async () => {
    const first = await request(app)
      .post('/api/appointments')
      .set('Authorization', `Bearer ${token}`)
      .send({
        patient_id: 1,
        professional_id: 2,
        procedure_id: 1,
        date: '2026-06-12',
        start_time: '16:00',
      });
    expect(first.status).toBe(201);

    const statusRes = await request(app)
      .patch(`/api/appointments/${first.body.id}/status`)
      .set('Authorization', `Bearer ${token}`)
      .send({ status: 'faltou' });
    expect(statusRes.status).toBe(200);
    expect(statusRes.body.status).toBe('faltou');

    const reuse = await request(app)
      .post('/api/appointments')
      .set('Authorization', `Bearer ${token}`)
      .send({
        patient_id: 3,
        professional_id: 2,
        procedure_id: 1,
        date: '2026-06-12',
        start_time: '16:00',
      });
    expect(reuse.status).toBe(201);
  });

  it('deve bloquear agendamento no passado (400)', async () => {
    const res = await request(app)
      .post('/api/appointments')
      .set('Authorization', `Bearer ${token}`)
      .send({
        patient_id: 1,
        professional_id: 1,
        procedure_id: 1,
        date: '2026-06-08', // segunda anterior a FIXED_NOW (terça 2026-06-09)
        start_time: '10:00',
      });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/passado/i);
  });

  it('deve bloquear agendamento aos domingos (400)', async () => {
    const res = await request(app)
      .post('/api/appointments')
      .set('Authorization', `Bearer ${token}`)
      .send({
        patient_id: 1,
        professional_id: 1,
        procedure_id: 1,
        date: '2026-06-14', // domingo
        start_time: '09:00',
      });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/domingo/i);
  });

  it('deve bloquear agendamento fora do horário de funcionamento (400)', async () => {
    const beforeOpen = await request(app)
      .post('/api/appointments')
      .set('Authorization', `Bearer ${token}`)
      .send({
        patient_id: 1,
        professional_id: 1,
        procedure_id: 1,
        date: '2026-06-13', // sábado
        start_time: '07:30',
      });
    expect(beforeOpen.status).toBe(400);

    const afterClose = await request(app)
      .post('/api/appointments')
      .set('Authorization', `Bearer ${token}`)
      .send({
        patient_id: 1,
        professional_id: 1,
        procedure_id: 3, // 60 min -> 17:30 às 18:30 ultrapassa 18:00
        date: '2026-06-13',
        start_time: '17:30',
      });
    expect(afterClose.status).toBe(400);
  });

  it('deve validar remarcação para horário ocupado (409) e permitir horário livre (200)', async () => {
    const a1 = await request(app)
      .post('/api/appointments')
      .set('Authorization', `Bearer ${token}`)
      .send({
        patient_id: 1,
        professional_id: 3,
        procedure_id: 3, // 09:00 às 10:00
        date: '2026-06-13',
        start_time: '09:00',
      });
    const a2 = await request(app)
      .post('/api/appointments')
      .set('Authorization', `Bearer ${token}`)
      .send({
        patient_id: 2,
        professional_id: 3,
        procedure_id: 3, // 11:00 às 12:00
        date: '2026-06-13',
        start_time: '11:00',
      });
    expect(a1.status).toBe(201);
    expect(a2.status).toBe(201);

    // Tenta remarcar a2 para conflitar com a1
    const conflictRes = await request(app)
      .put(`/api/appointments/${a2.body.id}/reschedule`)
      .set('Authorization', `Bearer ${token}`)
      .send({ date: '2026-06-13', start_time: '09:30' });
    expect(conflictRes.status).toBe(409);

    // Remarca a2 para horário livre
    const okRes = await request(app)
      .put(`/api/appointments/${a2.body.id}/reschedule`)
      .set('Authorization', `Bearer ${token}`)
      .send({ date: '2026-06-13', start_time: '14:00' });
    expect(okRes.status).toBe(200);
    expect(okRes.body.start_time).toBe('14:00');
    expect(okRes.body.end_time).toBe('15:00');
  });

  it('deve retornar resumo consistente no dashboard', async () => {
    const res = await request(app)
      .get('/api/dashboard')
      .set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.today).toBe('2026-06-09');
    expect(res.body.today_appointments.length).toBeGreaterThan(0);
    expect(res.body.week_no_shows).toBe(1);
    expect(res.body.next_free_slots.length).toBeGreaterThan(0);
  });
});
