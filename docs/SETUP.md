# agenddd: base técnica

Relatório da construção da base do projeto a partir do documento de requisitos
(`Requisitos: agenddd, sistema de agendamento multi-tenant`, 14/11/2026).

## 1. Resumo

Foi construída a fundação da fase 1: uma API NestJS com PostgreSQL e uma aplicação
web Next.js, as duas em TypeScript estrito e internacionalizadas (pt-BR e en).

- **API:** cadastro de tenants, recursos, serviços, horários de funcionamento e
  exceções, cálculo de disponibilidade, criação, remarcação e cancelamento de
  agendamentos, autenticação com papéis por tenant e notificações por e-mail com
  trilha de envio.
- **Banco:** schema completo do documento em uma migration, com `tenant_id` em todas
  as tabelas de negócio, chaves estrangeiras compostas e constraint de exclusão que
  impede dois agendamentos sobrepostos no mesmo recurso.
- **Web:** todas as telas da fase 1, sem estilo, com HTML semântico, formulários
  ligados à API por Server Actions e nenhum texto fixo no código.
- **Qualidade:** 58 testes unitários e 50 testes de ponta a ponta contra um
  PostgreSQL real, lint, formatação, CI e imagens Docker.

## 2. Stack e versões

| Camada | Tecnologia | Versão |
| --- | --- | --- |
| Runtime | Node.js | 24 (testado em 24.13.1) |
| Gerenciador de pacotes | pnpm (workspace) | 12.16.1 |
| Linguagem | TypeScript | 6.0 |
| Backend | NestJS (ESM, Express) | 12.5 |
| ORM e migrações | TypeORM com `@nestjs/typeorm` | 1.1.3 / 12.0.3 |
| Banco | PostgreSQL | 18 (imagem `postgres:18-alpine`) |
| Validação | Zod, via `StandardSchemaValidationPipe` do Nest | 4.6 |
| Autenticação | `@nestjs/authentication` (JWT de acesso e refresh token rotativo) | 0.1.6 |
| Autorização | `@nestjs/authorization` (policies) | 0.1.4 |
| i18n (API) | `@nestjs/i18n` | 0.0.3 |
| E-mail | `@nestjs/mail` (transportes Resend, SendGrid, SMTP, arquivo, log) | 0.0.2 |
| Agendamento de tarefas | `@nestjs/schedule` | 12.0.4 |
| Configuração | `@nestjs/config` com schema Zod | 12.1.1 |
| OpenAPI | `@nestjs/swagger` | 12.1.2 |
| Health check | `@nestjs/terminus` | 12.1.0 |
| Frontend | Next.js (App Router) e React | 16.4.6 / 19.3.1 |
| i18n (web) | next-intl | 4.15.1 |
| Testes | Vitest e Supertest | 4.1 / 7 |
| Lint e formatação | oxlint (com regras de tipo, React e jsx-a11y) e Prettier | 1.x / 3.x |
| Infra | Docker Compose e GitHub Actions | |

## 3. Estrutura de pastas

```text
.
├── src/                        API NestJS
│   ├── main.ts                 bootstrap: logger, Swagger, porta
│   ├── app.module.ts           composição dos módulos e providers globais
│   ├── app.setup.ts            CSRF, headers de segurança, CORS (usado também nos testes e2e)
│   ├── config/env.ts           schema Zod das variáveis de ambiente
│   ├── common/
│   │   ├── errors/             AppError, filtro global e formato único de erro
│   │   ├── tenancy/            TenantScope: acesso a dados sempre filtrado por tenant
│   │   ├── time/               conversão entre UTC e horário local (IANA)
│   │   └── validation/         schemas Zod reutilizados (timezone, moeda, datas, slug)
│   ├── database/
│   │   ├── data-source.ts      opções compartilhadas pela aplicação e pela CLI do TypeORM
│   │   ├── migrations/         migrations versionadas (SQL escrito à mão)
│   │   └── seeds/dev.seed.ts   dados mínimos de desenvolvimento
│   ├── i18n/{pt-BR,en}/        catálogos: errors, validation, mail
│   └── modules/
│       ├── auth/               cadastro, login, refresh, logout, store de refresh tokens
│       ├── users/              usuário global e rota /me
│       ├── tenants/            tenant, membership, policy de papéis, contexto do tenant
│       ├── resources/          recursos (RF02)
│       ├── services/           serviços e vínculo N:N com recursos (RF03)
│       ├── agenda/             horários de funcionamento e exceções (RF04)
│       ├── availability/       motor de disponibilidade puro e consulta (RF05)
│       ├── bookings/           agendamentos (RF06)
│       ├── notifications/      canal de notificação, e-mail, trilha e lembretes (RF08)
│       └── health/             GET /health
├── test/                       testes e2e (auth, isolamento, agendamentos) e suporte
├── web/                        aplicação Next.js
│   └── src/
│       ├── proxy.ts            locale (next-intl) e renovação da sessão
│       ├── i18n/               rotas, navegação e carregamento de mensagens
│       ├── messages/           pt-BR.json e en.json
│       ├── lib/api/            cliente tipado da API (somente servidor)
│       ├── lib/auth/           cookies de sessão
│       ├── lib/                estado de formulário, helpers de formulário e de tempo
│       ├── components/         componentes reutilizáveis sem estilo
│       └── app/[locale]/       rotas, layouts, páginas e Server Actions
├── docs/SETUP.md               este relatório
├── docker-compose.yml          PostgreSQL local (e API + web com o perfil `app`)
├── Dockerfile, web/Dockerfile  imagens de produção
└── .github/workflows/ci.yml    pipeline de CI
```

Cada módulo da API segue o mesmo desenho: `*.entity.ts` (tabela), `*.schemas.ts`
(schemas Zod de entrada e tipos de resposta), `*.service.ts` (regras), `*.controller.ts`
(rotas) e `*.module.ts`.

## 4. Requisitos cobertos

### Funcionais (fase 1)

| ID | Situação | Onde |
| --- | --- | --- |
| RF01 | Coberto | `POST /tenants` com fuso, moeda e idioma; `PATCH /tenants/:slug`. Tela `/tenants/new` e `/t/:slug/settings` |
| RF02 | Coberto | CRUD em `/tenants/:slug/resources`; `type` é texto livre do tenant. Telas `/t/:slug/resources` |
| RF03 | Coberto | CRUD em `/tenants/:slug/services` com duração, preço em centavos e recursos elegíveis |
| RF04 | Coberto | `PUT .../resources/:id/working-hours` e `.../exceptions` (bloqueio ou horário extra) |
| RF05 | Coberto | `GET /tenants/:slug/availability`; motor puro em `availability.engine.ts` |
| RF06 | Coberto | `POST /bookings`, `/bookings/:id/reschedule` e `/bookings/:id/cancel`, com antecedência mínima e horizonte máximo por tenant |
| RF07 | Coberto | Login com JWT e refresh token; papéis owner, staff e client por tenant (`membership`) |
| RF08 | Coberto | E-mail para cliente e equipe em confirmação, remarcação, cancelamento e lembrete, com trilha na tabela `notification` |

### Não funcionais

| ID | Situação | Como |
| --- | --- | --- |
| RNF01 | Coberto e medido | Consulta usa o índice GiST da constraint de exclusão. Teste e2e com 1.000 agendamentos no recurso exige p95 abaixo de 300 ms |
| RNF02 | Coberto | `TenantScope` na camada de dados, policy por tenant na requisição, FKs compostas no banco; 20 testes em `test/tenant-isolation.e2e-spec.ts` |
| RNF03 | Coberto | scrypt (parâmetros OWASP), JWT de 15 min, refresh token rotativo com detecção de reuso, `enableCsrfProtection()` e cookies HttpOnly/SameSite no web |
| RNF04 | Coberto | Segredos só em variáveis de ambiente, validadas na inicialização |
| RNF05 | Coberto | Catálogos pt-BR e en na API e no web; testes falham se faltar chave ou placeholder |
| RNF06 | Coberto | `timestamptz` em UTC; exibição no fuso do recurso ou do tenant |
| RNF07 | Coberto | `Intl.NumberFormat` com o código ISO da moeda (componente `Money` e e-mails) |
| RNF08 | Parcial | HTML semântico, labels, foco nativo, `aria-*` e lint jsx-a11y. Contraste depende da estilização; telas públicas são da fase 2 |
| RNF09 | Coberto | Motor de disponibilidade com limite de 90% imposto no `vitest.config.ts` |
| RNF10 | Parcial | Dockerfiles, Compose, CI no GitHub Actions e logs JSON (`LOG_FORMAT=json`). Falta o job de deploy |
| RNF11 | Parcial | Swagger em `/docs` e `/docs-json`, com corpos e parâmetros gerados dos schemas Zod. As respostas ainda não têm schema |

## 5. Requisitos pendentes

- **Fase 2:** RF09 (política de cancelamento própria; hoje o cancelamento usa a mesma
  antecedência mínima do agendamento), RF11 (painel e indicadores), RF12 (página pública
  e tema; a coluna `tenant.theme` já existe).
- **Fase 3:** RF10 (Stripe), RF13 (WhatsApp/SMS; a interface `NotificationChannel` já é
  o ponto de extensão), RF14 (iCalendar).
- **Desta fase, em aberto:** deploy automatizado (RNF10), schemas de resposta no OpenAPI
  (RNF11), testes Playwright nas telas críticas, verificação de e-mail e recuperação de
  senha (não constam no documento, mas são necessárias antes de produção).

## 6. Decisões técnicas

| Tema | Decisão | Motivo |
| --- | --- | --- |
| ORM | TypeORM | O documento deixava Prisma ou TypeORM em aberto. TypeORM tem pacote oficial do Nest e convive bem com SQL escrito à mão, necessário para a constraint de exclusão |
| Migrations | SQL manual, entidades só mapeiam colunas | `EXCLUDE USING gist`, colunas geradas e FKs compostas não são bem expressas por decorators. A migration é a fonte da verdade |
| Validação | Zod | O Nest 12 valida schemas Standard Schema nativamente, e os tipos inferidos são compartilhados com o frontend |
| Autenticação | JWT de acesso e refresh token rotativo, pelo `@nestjs/authentication` | É a primeira opção do documento, atendida pelo pacote oficial indicado no `AGENTS.md` |
| Sessão no web | O servidor Next guarda os tokens em cookies HttpOnly; o navegador nunca fala com a API | Evita token em `localStorage` e dispensa CORS com credenciais. A renovação fica no `proxy.ts` |
| Testes | Vitest no lugar de Jest | O projeto já foi inicializado com Vitest e o Nest 12 é somente ESM (`AGENTS.md`). Supertest foi mantido |
| UI | React Aria Components e Tailwind **não** foram instalados | A tarefa pede zero bibliotecas de UI e zero estilo agora. Os componentes foram desenhados para recebê-los depois |
| Nomes no banco | Tabelas como no documento; colunas em inglês | Consistência com o código. `intervalo` virou `period` |
| `booking.period` | `starts_at` e `ends_at` mais `period tstzrange` gerada com `[)` | O limite `[)` passa a ser garantido por construção, e a aplicação trabalha com datas simples |
| `working_hours` | Minutos desde a meia-noite local (`start_minute`, `end_minute`) | Mais simples que `time` e permite terminar às 24:00 |
| Campos além do documento | `user.name`, `service.active`, `tenant.slot_interval_minutes`, `min_booking_notice_minutes`, `max_booking_advance_days`, `booking.cancelled_at`, `notification.kind/recipient_id/dedupe_key/next_attempt_at/last_error` | Necessários para RF06 (regras de antecedência) e RF08 (reenvio e auditoria) |
| Regras de antecedência | Valem para clientes; owner e staff só não podem agendar no passado | Permite encaixes pela equipe sem abrir mão da regra para o público |
| Tenant na URL | `/tenants/:slug/...` na API e `/t/:slug/...` no web | Explícito, documentável e pronto para a página pública da fase 2 |
| Cliente do tenant | Quem agenda sem ser membro vira `client` automaticamente | `booking.client_id` referencia `membership`, o que mantém o cliente preso ao tenant |
| Notificações | Gravadas na mesma transação do agendamento e enviadas depois, com `FOR UPDATE SKIP LOCKED` | Não se perde e-mail em queda, e várias instâncias não enviam em dobro |
| Tipos compartilhados | O web importa só tipos de `../src` (alias `@api/*`), com regra de lint que proíbe importar valores | Um contrato único sem pacote extra nem etapa de build |
| Porta | API em 3001, web em 3000 | Evita conflito entre os dois em desenvolvimento |

## 7. Modelo de dados

| Tabela | Campos principais | Relações e restrições |
| --- | --- | --- |
| `tenant` | id, name, slug, timezone, currency, default_locale, theme, slot_interval_minutes, min_booking_notice_minutes, max_booking_advance_days | slug único e com formato validado |
| `user` | id, email, password_hash, name, locale, timezone | global; e-mail único e normalizado |
| `membership` | tenant_id, user_id, role | PK composta; role em (owner, staff, client) |
| `resource` | id, tenant_id, type, name, timezone, active | UNIQUE (tenant_id, id) |
| `service` | id, tenant_id, name, duration_minutes, price_cents, currency, active | UNIQUE (tenant_id, id); preço inteiro |
| `resource_service` | tenant_id, resource_id, service_id | FKs compostas para `resource` e `service` |
| `working_hours` | tenant_id, resource_id, weekday, start_minute, end_minute | FK composta para `resource` |
| `availability_exception` | tenant_id, resource_id, starts_at, ends_at, period, type, reason | FK composta; índice GiST em (resource_id, period) |
| `booking` | tenant_id, resource_id, service_id, client_id, starts_at, ends_at, period, status, cancelled_at | FKs compostas para `resource`, `service` e `membership`; `EXCLUDE USING gist (resource_id WITH =, period WITH &&) WHERE status = 'confirmed'` |
| `notification` | tenant_id, booking_id, recipient_id, channel, kind, status, attempts, sent_at, last_error, next_attempt_at, dedupe_key | FK composta para `booking` |
| `refresh_token` | id (hash), family_id, user_id, expires_at, used_at, revoked | tabela do pacote de autenticação |

Toda FK entre tabelas de negócio inclui `tenant_id`, então o próprio banco recusa uma
linha que aponte para dados de outro tenant.

## 8. Como rodar

Pré-requisitos: Node.js 24, pnpm 12 e Docker.

```bash
pnpm install
cp .env.example .env
cp web/.env.example web/.env.local
```

Edite o `.env`: gere `JWT_SECRET` com `openssl rand -base64 32` e defina
`SEED_USER_PASSWORD` (mínimo de 8 caracteres). Se a porta 5432 estiver ocupada, troque
`POSTGRES_PORT` e a porta em `DATABASE_URL` e `TEST_DATABASE_URL`.

```bash
pnpm db:up        # sobe o PostgreSQL
pnpm db:migrate   # aplica as migrations
pnpm db:seed      # cria o tenant "demo" e três usuários
pnpm dev          # API em http://localhost:3001 e web em http://localhost:3000
```

- Web: http://localhost:3000
- Swagger: http://localhost:3001/docs
- Usuários do seed: `owner@demo.test`, `staff@demo.test` e `client@demo.test`, todos com
  a senha de `SEED_USER_PASSWORD`. O estabelecimento fica em `/pt-BR/t/demo`.
- E-mails em desenvolvimento aparecem no log da API (`MAIL_TRANSPORT=log`).

Para rodar tudo em contêineres: `docker compose --profile app up -d --build`.

## 9. Scripts disponíveis

Na raiz:

| Script | O que faz |
| --- | --- |
| `pnpm dev` | API e web em modo de desenvolvimento, em paralelo |
| `pnpm dev:api` / `pnpm dev:web` | Só um dos dois |
| `pnpm build` / `pnpm start:prod` | Compila a API para `dist/` e a executa |
| `pnpm web:build` / `pnpm web:start` | Build e execução de produção do web |
| `pnpm lint` | oxlint com regras de tipo em `src/` e `test/` |
| `pnpm typecheck` | `tsc --noEmit` na API |
| `pnpm format` / `pnpm format:check` | Prettier |
| `pnpm test` / `pnpm test:watch` | Testes unitários da API |
| `pnpm test:cov` | Unitários com cobertura e limite de 90% no motor de disponibilidade |
| `pnpm test:e2e` | Testes de ponta a ponta (cria e migra o banco de teste sozinho) |
| `pnpm check` | Lint, tipos, formatação e testes unitários da API e do web |
| `pnpm db:up` / `pnpm db:down` | Sobe e derruba o PostgreSQL do Compose |
| `pnpm db:migrate` | Aplica as migrations pendentes |
| `pnpm db:migrate:revert` | Desfaz a última migration |
| `pnpm db:migrate:status` | Lista migrations aplicadas e pendentes |
| `pnpm db:migrate:prod` | Aplica as migrations a partir de `dist/` (usado na imagem) |
| `pnpm db:migration:create <caminho>` | Cria uma migration vazia |
| `pnpm db:seed` | Dados de desenvolvimento (idempotente) |

Em `web/` (ou `pnpm --filter web <script>`): `dev`, `build`, `start`, `lint`,
`typecheck`, `format`, `format:check`, `test` e `check`.

## 10. Verificação

Executado em 14/11/2026, macOS, Node 24.13.1, PostgreSQL 18 em Docker.

| Item | Resultado |
| --- | --- |
| `pnpm install` | OK |
| Build da API (`pnpm build`) e do web (`pnpm web:build`) | OK |
| Typecheck e lint da API e do web | OK, sem avisos |
| Testes unitários da API | 51 passaram |
| Testes unitários do web | 7 passaram |
| Testes e2e da API | 50 passaram (9 de auth, 20 de isolamento, 21 de agendamento) |
| Cobertura do motor de disponibilidade | Acima do limite de 90% (`pnpm test:cov` passa) |
| Migrations em banco limpo | OK, pela CLI e a cada execução dos testes e2e |
| Seed | OK, inclusive na segunda execução |
| API e web conversando | Verificado no navegador: cadastro, listagem de horários, agendamento, cancelamento, logout e erro de login |
| Troca de idioma | Verificada no navegador e por HTTP: `/pt-BR` e `/en`, datas e moeda no formato de cada idioma, erros da API traduzidos |
| Renovação de sessão | Verificada por HTTP: página renderiza autenticada só com o cookie de refresh |
| Imagens Docker | API e web compilam e respondem em contêiner |

Não verificado:

- o pipeline do GitHub Actions (não houve push);
- `docker compose --profile app up` completo (as imagens foram testadas uma a uma);
- envio real por Resend, SendGrid ou SMTP (só os transportes `log` e em memória);
- as telas de recursos, serviços e configurações foram verificadas por build, tipos e
  API, mas não clicadas uma a uma no navegador;
- o processo de lembretes rodando por tempo real (a lógica é coberta por teste e2e).

## 11. Pontos de atenção

- **Renovação de sessão no web:** refresh tokens são de uso único. O `proxy.ts`
  compartilha a renovação entre requisições simultâneas dentro de um processo. Com várias
  instâncias do web sem afinidade de sessão, duas renovações paralelas podem derrubar a
  sessão do usuário. Antes de escalar o web, mova essa coordenação para um armazenamento
  compartilhado.
- **Pacotes novos do Nest:** `@nestjs/authentication`, `authorization`, `i18n` e `mail`
  estão em versões 0.x. Fixe as versões e leia as notas antes de atualizar.
- **Sem limite de tentativas de login.** Adicione `@nestjs/throttler` antes de expor a API.
- **Sem verificação de e-mail nem recuperação de senha.**
- **OpenAPI sem schemas de resposta:** os tipos de resposta são interfaces TypeScript.
  Transformá-los em schemas Zod permite documentá-los.
- **Leitura de recursos e serviços** exige login, mas não exige ser membro do tenant, para
  que um novo cliente consiga agendar. A página pública da fase 2 deve rever isso.
- **Grade de horários:** os inícios são contados a partir do começo de cada janela aberta.
  Janelas que encostam na meia-noite com um intervalo que não divide a hora podem gerar
  grades diferentes entre consultas de um e de vários dias.
- **Lembretes** vão para o cliente e para toda a equipe, como pede o RF08. Em equipes
  grandes isso tende a virar ruído; vale uma preferência por usuário.
- **Mensagens do web** são todas enviadas ao navegador pelo `NextIntlClientProvider`.
  Dá para reduzir enviando só os namespaces usados por componentes de cliente.
- **Títulos de página:** só há o título geral do site. Falta um `generateMetadata` por página.
- **Isolamento:** a proteção está na aplicação e nas FKs. Row Level Security do
  PostgreSQL seria uma terceira camada.

Próximos passos sugeridos: estilização, Playwright nas telas de agendamento, job de
deploy, limite de tentativas de login e, então, a fase 2.

## 12. Guia para estilização

Não há nenhum CSS, classe, cor, fonte ou ícone no projeto. O ponto de partida é este:

- **Onde entra o CSS global:** importe a folha de estilos em
  `web/src/app/[locale]/layout.tsx`, que contém `<html>`, `<body>`, o link de pular para
  o conteúdo, o `SiteHeader` e o `<main id="main">`.
- **Componentes** (`web/src/components/`), todos com a prop `className`:
  - `form/ActionForm.tsx`: formulário ligado a uma Server Action, mensagem de erro ou
    sucesso e `SubmitButton` (com `disabled` e `aria-busy` durante o envio);
  - `form/Field.tsx`: `Field`, `SelectField`, `CheckboxField` e `ChoiceGroup` (rádios e
    checkboxes em `fieldset`), com label, dica e erro associados por `aria-describedby`;
  - `feedback/`: `EmptyState`, `LoadingState` e `ErrorState`;
  - `layout/`: `SiteHeader`, `TenantNav`, `LocaleSwitcher`, `PageHeader` e `Section`;
  - `DateTime.tsx` e `Money.tsx`: datas e valores já formatados.
- **Ganchos de estilo:** os componentes expõem atributos `data-*` estáveis:
  `data-field`, `data-invalid`, `data-status` (formulários e linhas de agendamento),
  `data-form-message`, `data-choice`, `data-empty-state`, `data-loading-state`,
  `data-error-state`, `data-page-header`, `data-page-actions`, `data-site-header`,
  `data-tenant-nav`, `data-locale-switcher` e `data-tenant-name`. O item ativo do seletor
  de idioma usa `aria-current`.
- **Estrutura das páginas:** cada página é `PageHeader` (um `<h1>`) seguido de blocos
  `Section` (`<section>` com `<h2>`). Listas são `<table>` com `<caption>` ou `scope`, e
  detalhes são `<dl>`.
- **Componentes de página** que valem um desenho próprio:
  `app/[locale]/t/[tenantSlug]/SlotPicker.tsx` (escolha de horário),
  `BookingsTable.tsx` e o formulário de horários em `resources/[resourceId]/page.tsx`.
- **React Aria Components e Tailwind** (previstos no documento) entram aqui. Os campos de
  `Field.tsx` são os candidatos naturais a virar componentes do React Aria, e o tema por
  tenant (RF12) pode ler `tenant.theme` e expor variáveis CSS no layout de
  `t/[tenantSlug]/layout.tsx`.
- **Por onde começar:** layout global e `SiteHeader`, depois `Field` e `ActionForm` (usados
  em todas as telas), depois o fluxo de agendamento (`bookings/new` e `SlotPicker`).
