import path from 'node:path';
import dotenv from 'dotenv';

dotenv.config({ path: path.resolve(process.cwd(), '.env') });

export interface AppConfig {
  port: number;
  nodeEnv: string;
  jwtSecret: string;
  corsOrigin: string;
  dbPath: string;
  clinicOpenHour: string;
  clinicCloseHour: string;
  demoUserEmail: string;
  demoUserPassword: string;
  demoUserName: string;
  loginRateLimitMax: number;
  loginRateLimitWindowMs: number;
}

export function loadConfig(): AppConfig {
  const nodeEnv = process.env.NODE_ENV ?? 'development';
  const jwtSecret = process.env.JWT_SECRET ?? (nodeEnv === 'production' ? '' : 'dev-local-jwt-placeholder-only');

  if (nodeEnv === 'production' && !jwtSecret) {
    throw new Error('JWT_SECRET é obrigatório em ambiente de produção.');
  }

  const demoUserPassword = process.env.DEMO_USER_PASSWORD ?? (nodeEnv === 'production' ? '' : 'Demo@2026!');

  if (nodeEnv === 'production' && (!demoUserPassword || demoUserPassword === 'Demo@2026!')) {
    throw new Error('DEMO_USER_PASSWORD forte e diferente da senha de demonstração é obrigatória em ambiente de produção.');
  }

  return {
    port: Number(process.env.BACKEND_PORT ?? process.env.PORT ?? 3000),
    nodeEnv,
    jwtSecret,
    corsOrigin: process.env.CORS_ORIGIN ?? 'http://localhost:4200',
    dbPath: process.env.DB_PATH ?? path.resolve(process.cwd(), 'data', 'agenda.db'),
    clinicOpenHour: process.env.CLINIC_OPEN_HOUR ?? '08:00',
    clinicCloseHour: process.env.CLINIC_CLOSE_HOUR ?? '18:00',
    demoUserEmail: process.env.DEMO_USER_EMAIL ?? 'recepcao@clinica-demo.local',
    demoUserPassword,
    demoUserName: process.env.DEMO_USER_NAME ?? 'Recepção Demo',
    loginRateLimitMax: Number(process.env.LOGIN_RATE_LIMIT_MAX ?? 10),
    loginRateLimitWindowMs: Number(process.env.LOGIN_RATE_LIMIT_WINDOW_MS ?? 15 * 60 * 1000),
  };
}
