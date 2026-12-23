import { DatabaseSync } from 'node:sqlite';
import bcrypt from 'bcryptjs';
import { AppConfig } from '../config';

function formatDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function nextBusinessDay(base: Date, offsetDays: number): string {
  const d = new Date(base.getFullYear(), base.getMonth(), base.getDate() + offsetDays);
  if (d.getDay() === 0) {
    d.setDate(d.getDate() + 1); // Pula domingo
  }
  return formatDate(d);
}

export function seedDatabase(db: DatabaseSync, config: AppConfig, now: Date = new Date()): void {
  // Usuário de demonstração (senha sempre salva com hash bcrypt)
  const existingUser = db
    .prepare('SELECT id FROM users WHERE email = ?')
    .get(config.demoUserEmail) as { id: number } | undefined;

  if (!existingUser) {
    const hash = bcrypt.hashSync(config.demoUserPassword, 10);
    db.prepare('INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)').run(
      config.demoUserName,
      config.demoUserEmail,
      hash,
      'recepcao'
    );
  }

  // Seed idempotente: só popula tabelas de domínio se estiverem vazias
  const profCount = (db.prepare('SELECT COUNT(*) as c FROM professionals').get() as { c: number }).c;
  if (profCount === 0) {
    const insertProf = db.prepare(
      'INSERT INTO professionals (name, specialty, cro) VALUES (?, ?, ?)'
    );
    insertProf.run('Dra. Camila Nogueira', 'Clínica Geral', 'CRO-SP 00001');
    insertProf.run('Dr. Rafael Mendonça', 'Ortodontia', 'CRO-SP 00002');
    insertProf.run('Dra. Beatriz Costa', 'Endodontia', 'CRO-SP 00003');
  }

  const procCount = (db.prepare('SELECT COUNT(*) as c FROM procedures').get() as { c: number }).c;
  if (procCount === 0) {
    const insertProc = db.prepare(
      'INSERT INTO procedures (name, duration_minutes, price_cents) VALUES (?, ?, ?)'
    );
    insertProc.run('Avaliação Inicial', 30, 12000);
    insertProc.run('Limpeza (Profilaxia)', 45, 22000);
    insertProc.run('Restauração', 60, 28000);
    insertProc.run('Extração Simples', 60, 35000);
    insertProc.run('Clareamento', 90, 65000);
  }

  const patientCount = (db.prepare('SELECT COUNT(*) as c FROM patients').get() as { c: number }).c;
  if (patientCount === 0) {
    const insertPatient = db.prepare(
      'INSERT INTO patients (name, phone, notes) VALUES (?, ?, ?)'
    );
    insertPatient.run('Ana Clara Ribeiro', '(11) 90000-0001', 'Preferência por horários pela manhã.');
    insertPatient.run('Lucas Ferreira Lima', '(11) 90000-0002', 'Paciente fictício de demonstração.');
    insertPatient.run('Mariana Souza Alves', '(11) 90000-0003', 'Retorno semestral de profilaxia.');
    insertPatient.run('Gabriel Oliveira Santos', '(11) 90000-0004', 'Sem alergias informadas.');
    insertPatient.run('Juliana Martins Rocha', '(11) 90000-0005', 'Confirmar por telefone na véspera.');
    insertPatient.run('Pedro Henrique Dias', '(11) 90000-0006', 'Paciente fictício de demonstração.');
  }

  const apptCount = (db.prepare('SELECT COUNT(*) as c FROM appointments').get() as { c: number }).c;
  if (apptCount === 0) {
    const insertAppt = db.prepare(`
      INSERT INTO appointments
        (patient_id, professional_id, procedure_id, date, start_time, end_time, status, notes)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const today = nextBusinessDay(now, 0);
    const tomorrow = nextBusinessDay(now, 1);
    const nextDay = nextBusinessDay(now, 2);

    insertAppt.run(1, 1, 1, today, '09:00', '09:30', 'confirmado', 'Avaliação de rotina.');
    insertAppt.run(2, 1, 2, today, '09:30', '10:15', 'agendado', 'Encostado no término anterior.');
    insertAppt.run(3, 2, 3, today, '10:00', '11:00', 'concluido', 'Restauração concluída.');
    insertAppt.run(4, 2, 1, today, '14:00', '14:30', 'faltou', 'Paciente não compareceu.');
    insertAppt.run(5, 3, 5, tomorrow, '08:30', '10:00', 'confirmado', 'Sessão de clareamento.');
    insertAppt.run(6, 1, 3, nextDay, '15:00', '16:00', 'agendado', 'Retorno fictício.');
  }
}
