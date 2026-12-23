# Agenda Odontológica

Sistema de agendamento para clínica odontológica inspirado na rotina real de uma recepção, construído como projeto de estudos e portfólio com foco em **regras de negócio no backend**, **testes automatizados**, **containerização enxuta** e **privacidade**.

> **Aviso importante (dados fictícios e LGPD):** este é um projeto de estudos que utiliza **exclusivamente dados fictícios de demonstração**. Ele não deve ser usado em produção com dados reais de pacientes sem adequação completa à LGPD (consentimento, base legal, política de retenção, criptografia em repouso/trânsito, auditoria detalhada, controle de acesso granular e rotina formal de resposta a incidentes).

---

## O problema

Na rotina de uma recepção odontológica, erros simples de agenda geram transtornos reais: encaixar dois pacientes no mesmo horário do mesmo dentista, marcar um procedimento longo sem respeitar o fim do expediente, agendar em dia fechado ou perder horários vagos quando alguém falta ou cancela.

## A solução e arquitetura

Uma aplicação web responsiva (funciona bem no desktop e no celular) dividida em frontend Angular estático, API REST em Node.js/TypeScript e banco SQLite persistente. Em produção com Docker Compose, **apenas o frontend (Nginx)** é exposto em uma única porta configurável — o backend fica isolado na rede interna dos containers.

```mermaid
flowchart LR
    U["Recepção (Desktop / Celular)"] -->|"Rede privada Tailscale / Local"| N["Frontend: Angular estático + Nginx (APP_PORT)"]
    N -->|"Proxy reverso /api (rede interna)"| B["Backend: Node.js + Express + TypeScript"]
    B -->|"Validação de regras de negócio"| D[("SQLite (volume persistente)")]
```

## Tecnologias e por que foram escolhidas

| Tecnologia | Papel | Por quê |
|---|---|---|
| **Angular + TypeScript** | Frontend responsivo | Estrutura organizada para formulários, rotas protegidas e tipagem forte de ponta a ponta. |
| **Node.js + Express + TypeScript** | API REST | Leve, direto ao ponto e ótimo para concentrar e testar regras de negócio sem excesso de abstração. |
| **SQLite (`node:sqlite`)** | Banco de dados | Arquivo único, zero configuração, sem dependência de compilação nativa (`node-gyp`) e baixo consumo de RAM. |
| **Vitest + Supertest** | Testes do backend | Execução rápida das regras de negócio e contratos HTTP em banco em memória. |
| **Playwright** | Testes E2E | Valida os fluxos reais da recepção no navegador, incluindo exibição de erros da API. |
| **Docker Compose + Nginx** | Produção leve | Sobe tudo com um comando, serve frontend estático sem dev server e isola o backend na rede interna. |
| **GitHub Actions** | CI | Garante build e testes passando a cada commit e pull request. |

---

## Funcionalidades do MVP

1. **Login de demonstração** com usuário seedado, senha armazenada com hash `bcrypt` (nunca em texto puro) e JWT.
2. **Pacientes fictícios:** cadastro (nome, telefone e observações) e busca por nome.
3. **Profissionais e procedimentos:** cadastro de dentistas e procedimentos com duração em minutos.
4. **Agenda do dia e da semana** com filtro por profissional.
5. **Criar, remarcar e cancelar agendamento**, além de atualizar o status (`agendado`, `confirmado`, `concluido`, `faltou`, `cancelado`).
6. **Painel inicial:** atendimentos de hoje, próximos horários livres (com atalho para agendar) e contagem de faltas da semana.
7. **Seed automático e idempotente:** ao subir o sistema pela primeira vez, já existem dados fictícios prontos para teste.

---

## Regras de negócio (validadas no backend)

Toda regra é garantida pela API (não apenas pela interface), retornando mensagens claras e códigos HTTP semânticos:

- **Conflito de horário (`409 Conflict`):** não permite dois agendamentos sobrepostos para o mesmo profissional, considerando a duração do procedimento (`inícioA < fimB && fimA > inícioB`).
- **Horário encostado permitido (`201 Created`):** um atendimento pode começar exatamente no horário em que o anterior termina (ex.: `09:00–09:30` e `09:30–10:15`).
- **Liberação de vaga:** agendamentos marcados como `cancelado` ou `faltou` deixam de bloquear o horário imediatamente.
- **Horário de funcionamento (`400 Bad Request`):** início e término devem caber no expediente configurável (`CLINIC_OPEN_HOUR` e `CLINIC_CLOSE_HOUR`, padrão `08:00` às `18:00`).
- **Dias de atendimento (`400 Bad Request`):** segunda a sábado; **fechada aos domingos**.
- **Sem agendamentos no passado (`400 Bad Request`):** bloqueia datas e horários anteriores ao momento atual.
- **Remarcação com as mesmas regras:** `PUT /api/appointments/:id/reschedule` revalida domingo, passado, expediente e conflito (ignorando o próprio agendamento que está sendo movido).

---

## Segurança e privacidade

- Senhas gravadas exclusivamente com hash **bcrypt**.
- **Rate limit** no endpoint `/api/auth/login` (`429 Too Many Requests` após tentativas excessivas).
- **CORS restrito** às origens definidas em `CORS_ORIGIN`.
- **Validação de entrada** com `zod` em todas as rotas de escrita.
- **Cabeçalhos de segurança** com `helmet` no backend e no `nginx.conf`.
- Nenhum segredo ou dado real no repositório — apenas `.env.example` com placeholders.

---

## Como rodar

### Opção 1 — Com Docker Compose (recomendado)

```bash
cp .env.example .env
# Edite o .env definindo um JWT_SECRET forte e uma DEMO_USER_PASSWORD
docker compose up -d --build
```

Acesse em `http://localhost:8080` (ou na porta definida em `APP_PORT`).

### Opção 2 — Sem Docker (desenvolvimento local)

**Backend:**
```bash
cd backend
npm install
npm run dev
```

**Frontend (em outro terminal):**
```bash
cd frontend
npm install
npm start
```

Acesse em `http://localhost:4200`.

### Login de demonstração (ambiente local)

- **E-mail:** `recepcao@clinica-demo.local`
- **Senha:** definida em `DEMO_USER_PASSWORD` no `.env`. Somente no desenvolvimento local sem `.env` existe um fallback de demonstração (`Demo@2026!`); em produção (`NODE_ENV=production`) o sistema **recusa iniciar** sem uma senha forte e diferente dessa, assim como já faz com o `JWT_SECRET`.

---

## Testes automatizados

### Rodar localmente

```bash
# Backend (Vitest + Supertest)
cd backend && npm test

# E2E (Playwright, com backend e frontend rodando)
cd e2e && npm install && npx playwright install chromium
npm run test:e2e
```

### Tabela de casos de teste

| Camada | Caso de teste | Resultado esperado |
|---|---|---|
| Backend | `GET /api/health` | `200 OK` com `{ status: "ok" }` |
| Backend | Senha no banco SQLite | Armazenada como hash bcrypt (`$2...`), nunca texto puro |
| Backend | Rota protegida sem token | `401 Unauthorized` |
| Backend | Login incorreto e rate limit | `401` nas primeiras tentativas e `429` após exceder limite |
| Backend | Cadastro e busca de paciente por nome | `201` e listagem filtrada corretamente |
| Backend | Horário encostado (`11:00–11:30` e `11:30–12:15`) | `201 Created` (permitido) |
| Backend | Sobreposição parcial no mesmo profissional | `409 Conflict` com mensagem clara |
| Backend | Mesmo horário para profissionais diferentes | `201 Created` (permitido) |
| Backend | Cancelar agendamento e reutilizar a vaga | `200` no cancelamento e `201` no novo agendamento |
| Backend | Marcar como `faltou` e reutilizar a vaga | `200` na atualização e `201` no novo agendamento |
| Backend | Agendar no passado | `400 Bad Request` |
| Backend | Agendar no domingo | `400 Bad Request` |
| Backend | Antes da abertura ou passando do fechamento | `400 Bad Request` |
| Backend | Remarcar para horário ocupado / livre | `409 Conflict` / `200 OK` |
| Backend | Resumo do painel inicial | Retorna atendimentos de hoje, faltas da semana e próximos horários livres |
| Backend | Produção sem `DEMO_USER_PASSWORD` ou com a senha demo pública | Recusa iniciar com erro claro |
| E2E | Login → cadastrar paciente → agendar → conflito → cancelar | Fluxo completo validado no navegador com alerta de conflito visível |

---

## Deploy no servidor caseiro (Ubuntu + Tailscale)

Pensado para rodar leve em um notebook antigo (8 GB RAM, HD mecânico), acessível **somente pela sua rede privada Tailscale**:

### 1. Instalar e subir

```bash
git clone https://github.com/ThalesDrumondDev/agenda-odontologica.git
cd agenda-odontologica
cp .env.example .env
# No .env:
#   APP_PORT=8080
#   BIND_HOST=IP_TAILSCALE   (ou 127.0.0.1 se usar proxy/tailscale serve)
#   CORS_ORIGIN=http://SEU_SERVIDOR:8080
#   JWT_SECRET=<segredo_aleatorio_forte>
#   DEMO_USER_PASSWORD=<senha_forte>
docker compose up -d --build
```

### 2. Atualizar

```bash
cd agenda-odontologica
git pull
docker compose up -d --build
```

### 3. Backup do banco SQLite

O banco fica no volume persistente `sqlite_data` (`/app/data/agenda.db`):

```bash
docker cp agenda-odonto-backend:/app/data/agenda.db ./backup-agenda-$(date +%F).db
```

### 4. Card na Homepage (`config/services.yaml`)

Use apenas placeholders ou o domínio da sua rede privada — **nunca** fixe senhas nem exponha portas no roteador:

```yaml
- Estudos:
    - Agenda Odontológica:
        icon: mdi-calendar-clock
        href: http://SEU_SERVIDOR:APP_PORT
        target: _blank
        description: Sistema de agendamento odontológico (demo)
```

---

## Decisões técnicas, limitações honestas e melhorias futuras

**Decisões técnicas:**
- Monólito simples (1 API + 1 SPA estática) para priorizar clareza, manutenção e baixo uso de memória.
- `node:sqlite` nativo para eliminar compilação C++ no build Docker.
- Injeção de `nowProvider` no backend para testes de data/hora determinísticos.

**Limitações honestas:**
- Banco SQLite atende muito bem clínicas pequenas/homelab com escrita moderada, mas não é ideal para alta concorrência distribuída.
- Autenticação JWT guardada em `localStorage` no navegador (aceitável para projeto de estudos; em uso real, preferir cookies `HttpOnly`, `Secure` e `SameSite`).
- Não inclui HTTPS nativo dentro do container (em rede Tailscale, o tráfego já é criptografado pela VPN, ou pode-se usar `tailscale serve` para TLS).

**Melhorias futuras:**
- Cookies `HttpOnly` + refresh token e múltiplos perfis de acesso (`recepcao`, `dentista`, `admin`).
- Bloqueio de férias/feriados e pausas de almoço por profissional.
- Exportação de agenda e confirmação automática de consultas.
- Migração opcional para PostgreSQL via camada de repositório caso escale.

---

## Licença

Este projeto está licenciado sob a [licença MIT](LICENSE).
