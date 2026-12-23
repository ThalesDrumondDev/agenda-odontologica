import { test, expect } from '@playwright/test';

const DEMO_EMAIL = process.env.DEMO_USER_EMAIL ?? 'recepcao@clinica-demo.local';
const DEMO_PASSWORD = process.env.DEMO_USER_PASSWORD ?? 'Demo@2026!';

function nextFutureBusinessDay(offsetDays = 10): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  if (d.getDay() === 0) d.setDate(d.getDate() + 1);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

test('fluxo principal: login, cadastrar paciente, agendar, conflito e cancelar', async ({ page }) => {
  const patientName = `Paciente E2E ${Date.now()}`;
  const date = nextFutureBusinessDay(14);
  const startTime = '10:00';

  // 1. Login
  await page.goto('/login');
  await page.getByLabel('E-mail').fill(DEMO_EMAIL);
  await page.getByLabel('Senha').fill(DEMO_PASSWORD);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page.getByRole('heading', { name: 'Painel inicial' })).toBeVisible();

  // 2. Cadastrar paciente
  await page.getByRole('link', { name: 'Pacientes' }).click();
  await expect(page.getByRole('heading', { name: 'Pacientes' })).toBeVisible();
  await page.getByRole('button', { name: '+ Novo paciente' }).click();
  await page.getByLabel('Nome completo').fill(patientName);
  await page.getByLabel('Telefone').fill('(11) 90000-7777');
  await page.getByLabel('Observações').fill('Criado pelo teste E2E');
  await page.getByRole('button', { name: 'Salvar paciente' }).click();
  await expect(page.getByText('Paciente cadastrado com sucesso.')).toBeVisible();
  await expect(page.getByText(patientName)).toBeVisible();

  // 3. Criar agendamento
  await page.getByRole('link', { name: 'Agenda', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Agenda' })).toBeVisible();
  await page.getByRole('button', { name: '+ Novo agendamento' }).click();
  const modal = page.locator('.modal-card');
  await modal.getByLabel('Paciente').selectOption({ label: patientName });
  await modal.getByLabel('Data', { exact: true }).fill(date);
  await modal.getByLabel('Horário', { exact: true }).fill(startTime);
  await modal.getByRole('button', { name: 'Confirmar agendamento' }).click();
  await expect(page.getByText(/Agendado:/i)).toBeVisible();
  await expect(page.getByRole('row', { name: new RegExp(patientName) })).toBeVisible();

  // 4. Tentar agendar no mesmo horário e profissional -> ver erro de conflito
  await page.getByRole('button', { name: '+ Novo agendamento' }).click();
  await modal.getByLabel('Paciente').selectOption({ label: patientName });
  await modal.getByLabel('Data', { exact: true }).fill(date);
  await modal.getByLabel('Horário', { exact: true }).fill(startTime);
  await modal.getByRole('button', { name: 'Confirmar agendamento' }).click();
  await expect(modal.getByRole('alert')).toContainText(/Conflito de horário/i);
  await modal.getByRole('button', { name: 'Fechar' }).click();

  // 5. Cancelar agendamento e confirmar status atualizado
  const row = page.getByRole('row', { name: new RegExp(patientName) });
  await row.getByRole('button', { name: 'Cancelar' }).click();
  await expect(page.getByText(/cancelado\. Horário liberado/i)).toBeVisible();
});
