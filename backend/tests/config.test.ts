import { afterEach, describe, expect, it } from 'vitest';
import { loadConfig } from '../src/config';

const ORIGINAL_ENV = { ...process.env };

afterEach(() => {
  process.env = { ...ORIGINAL_ENV };
});

describe('loadConfig em produção', () => {
  it('recusa iniciar sem DEMO_USER_PASSWORD', () => {
    process.env.NODE_ENV = 'production';
    process.env.JWT_SECRET = 'segredo-de-teste-forte';
    delete process.env.DEMO_USER_PASSWORD;

    expect(() => loadConfig()).toThrow(/DEMO_USER_PASSWORD/);
  });

  it('recusa a senha de demonstração pública em produção', () => {
    process.env.NODE_ENV = 'production';
    process.env.JWT_SECRET = 'segredo-de-teste-forte';
    process.env.DEMO_USER_PASSWORD = 'Demo@2026!';

    expect(() => loadConfig()).toThrow(/DEMO_USER_PASSWORD/);
  });

  it('aceita senha forte definida no ambiente', () => {
    process.env.NODE_ENV = 'production';
    process.env.JWT_SECRET = 'segredo-de-teste-forte';
    process.env.DEMO_USER_PASSWORD = 'senha-forte-de-teste-123';

    expect(loadConfig().demoUserPassword).toBe('senha-forte-de-teste-123');
  });
});
