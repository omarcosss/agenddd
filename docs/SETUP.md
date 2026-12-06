# agenddd: base técnica

Relatório da construção da base do projeto a partir do documento de requisitos
(`docs/REQUISITOS.md`, versão 2 de 15/11/2026; a versão 1 é de 14/11/2026). O plano
e o andamento da remodelagem v2 estão em `docs/PLANO-V2.md`. As rotas da API estão
documentadas em `docs/API.md`.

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
- **IA invisível (Gemini):** mensagens de notificação no tom de voz do negócio, resumo
  do dia no painel e dicas no cadastro de serviço. A IA nunca decide disponibilidade e
  nunca bloqueia um fluxo: se falhar, o sistema usa o comportamento padrão.
- **Login por telefone (Twilio Verify):** método principal do cliente, com código por
  SMS, perfil pedido uma única vez e limite de tentativas. E-mail e senha continuam
  como método secundário.
- **Remodelagem v2 (fase 1b):** o mesmo núcleo serve a uma clínica agendando consultas e
  a uma doceria recebendo encomendas. Horário padrão do estabelecimento herdado pelos
  recursos, serviços por horário marcado ou por encomenda, preço fixo ou sob orçamento,
  categorias opcionais, capacidade diária de encomendas, fluxo de orçamento, destinos dos
  avisos do estabelecimento, ordem de canais do cliente com SMS e lembretes configuráveis.
- **Qualidade:** 335 testes unitários da API, 8 do web e 151 testes de ponta a ponta
  contra um PostgreSQL real, lint, formatação, CI e imagens Docker.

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
| Cache | `@nestjs/cache-manager` e `cache-manager` (em memória) | 12.0.5 / 7.2.9 |
| Limite de requisições | `@nestjs/throttler` | 6.7.1 |
| IA (texto) | `@google/genai` (Gemini), atrás da interface `AiTextProvider` | 3.3.0 |
| SMS | `twilio`: Verify para o login (`PhoneVerifier`) e Programmable Messaging para avisos (`SmsTransport`) | 6.3.0 |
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
│   │   ├── migrations/         migrations versionadas (SQL escrito à mão): schema inicial,
│   │   │                       tom de voz e templates, login por telefone, horário do
│   │   │                       estabelecimento, catálogo, modos de agendamento, roteamento
│   │   │                       de notificações, momento firme do agendamento
│   │   └── seeds/dev.seed.ts   seis estabelecimentos de exemplo, em cenários
│   ├── i18n/{pt-BR,en}/        catálogos: errors, validation, mail, hints
│   └── modules/
│       ├── ai/                 AiTextProvider, GeminiProvider e AiService (timeout, retry, validação)
│       ├── auth/               e-mail e senha, login por telefone (Twilio Verify), refresh, logout
│       ├── messaging/          tom de voz, templates de notificação e regras de linguagem inclusiva
│       ├── dashboard/          resumo do dia: números calculados e texto narrado (RF11)
│       ├── users/              usuário global e rota /me
│       ├── tenants/            tenant, membership, policy de papéis, contexto do tenant
│       ├── resources/          recursos (RF02)
│       ├── services/           serviços, categorias, modos e preço, vínculo com recursos (RF03, RF15)
│       ├── agenda/             horário do estabelecimento e dos recursos, exceções (RF04, RF16)
│       ├── availability/       motor puro, datas de encomenda e consultas (RF05, RF19)
│       ├── bookings/           agendamentos, encomendas e orçamentos (RF06, RF20)
│       ├── notifications/      canais (e-mail, SMS, WhatsApp previsto), destinos, lembretes (RF08, RF17, RF18)
│       └── health/             GET /health
├── test/                       testes e2e (auth, telefone, isolamento, agendamentos, IA, migrations,
│                               horário, catálogo, encomendas e orçamentos, notificações) e suporte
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
├── docs/                       SETUP.md (este relatório), REQUISITOS.md (v2) e PLANO-V2.md
├── docker-compose.yml          PostgreSQL local (e API + web com o perfil `app`)
├── Dockerfile, web/Dockerfile  imagens de produção
└── .github/workflows/ci.yml    pipeline de CI
```

Cada módulo da API segue o mesmo desenho: `*.entity.ts` (tabela), `*.schemas.ts`
(schemas Zod de entrada e tipos de resposta), `*.service.ts` (regras), `*.controller.ts`
(rotas) e `*.module.ts`.

## 4. Requisitos cobertos

### Funcionais (fases 1 e 1b)

| ID | Situação | Onde |
| --- | --- | --- |
| RF01 | Coberto | `POST /tenants` com fuso, moeda e idioma; `PATCH /tenants/:slug`. Tela `/tenants/new` e `/t/:slug/settings` |
| RF02 | Coberto (v2) | CRUD em `/tenants/:slug/resources`; `type` é texto livre do tenant; `usesBusinessHours` escolhe entre o horário do estabelecimento e o próprio. Recursos são opcionais para encomendas |
| RF03 | Coberto (v2) | CRUD em `/tenants/:slug/services` com modo (`slot` ou `order`), preço fixo ou sob orçamento, duração ou tempo de produção, categoria opcional e recursos elegíveis. `POST .../services/hints` devolve dicas que nunca bloqueiam o salvamento |
| RF04 | Coberto (v2) | `PUT .../resources/:id/working-hours` e `.../exceptions`; o horário próprio substitui o do estabelecimento |
| RF05 | Coberto | `GET /tenants/:slug/availability`; motor puro em `availability.engine.ts`, agora com as cinco regras de precedência entre estabelecimento e recurso |
| RF06 | Coberto (v2) | `POST /bookings` decide pelo serviço: horário, encomenda ou pedido de orçamento. Remarcação e cancelamento nos dois modos, com antecedência, tempo de produção e capacidade diária |
| RF07 | Coberto | Login por telefone com código SMS (`POST /auth/phone/start` e `/verify`) ou por e-mail e senha, com JWT e refresh token; papéis owner, staff e client por tenant (`membership`) |
| RF08 | Coberto (v2) | Confirmação, remarcação, cancelamento e eventos de orçamento para o cliente (e-mail ou SMS, pela ordem do tenant) e para os destinos do estabelecimento, com trilha na tabela `notification`. O cliente pode receber o template do tenant |
| RF11 | Parcial | `GET /tenants/:slug/dashboard/summary`: atendimentos, cancelamentos, encomendas do dia, orçamentos pendentes, ocupação e janelas livres por recurso, com texto narrado. Faltam indicadores além do dia e uma tela própria de painel |
| RF15 | Coberto | CRUD em `/tenants/:slug/service-categories` com `PUT .../order`; excluir categoria deixa os serviços sem categoria. Tela `/t/:slug/services/categories` |
| RF16 | Coberto | `GET`/`PUT /tenants/:slug/business-hours` e `.../business-hours/exceptions`. Tela `/t/:slug/settings/hours` |
| RF17 | Coberto | CRUD em `/tenants/:slug/reminder-rules` (60 a 10.080 minutos, até 3 ativas). Tarefa sem linhas pré-geradas, sem envio atrasado e sem duplicidade |
| RF18 | Coberto | CRUD em `/tenants/:slug/notification-destinations` e `GET`/`PUT .../notification-settings` para a ordem de canais. Tela `/t/:slug/settings/notifications` |
| RF19 | Coberto | `GET /tenants/:slug/order-dates?serviceId&from&to`, com `computeOrderDates` puro |
| RF20 | Coberto | `POST /bookings/:id/quote`, `/quote/accept`, `/quote/decline` e `/decline`; tarefa de vencimento. Telas de caixa de orçamentos (`/t/:slug/quotes`) e de resposta no detalhe |

### Não funcionais

| ID | Situação | Como |
| --- | --- | --- |
| RNF01 | Coberto e medido | Consulta usa o índice GiST da constraint de exclusão. Teste e2e com 1.000 agendamentos no recurso exige p95 abaixo de 300 ms |
| RNF02 | Coberto | `TenantScope` na camada de dados, policy por tenant na requisição, FKs compostas no banco; 24 testes em `test/tenant-isolation.e2e-spec.ts`, incluindo as tabelas e rotas da v2 |
| RNF03 | Coberto | scrypt (parâmetros OWASP), JWT de 15 min, refresh token rotativo com detecção de reuso, `enableCsrfProtection()` e cookies HttpOnly/SameSite no web |
| RNF04 | Coberto | Segredos só em variáveis de ambiente, validadas na inicialização |
| RNF05 | Coberto | Catálogos pt-BR e en na API e no web; testes falham se faltar chave ou placeholder |
| RNF06 | Coberto | `timestamptz` em UTC; exibição no fuso do recurso ou do tenant |
| RNF07 | Coberto | `Intl.NumberFormat` com o código ISO da moeda (componente `Money` e e-mails) |
| RNF08 | Parcial | HTML semântico, labels, foco nativo, `aria-*` e lint jsx-a11y. Contraste depende da estilização; telas públicas são da fase 2 |
| RNF09 | Coberto | Limite de 90% no `vitest.config.ts` para o motor, as datas de encomenda e as funções de fuso; hoje os três estão em 100% |
| RNF10 | Parcial | Dockerfiles, Compose, CI no GitHub Actions e logs JSON (`LOG_FORMAT=json`). Falta o job de deploy |
| RNF11 | Parcial | Swagger em `/docs` e `/docs-json`, com corpos e parâmetros gerados dos schemas Zod. As respostas ainda não têm schema |
| RNF12 | Coberto | Chave `reminder:{booking}:{offset}:{epoch}` e queda para o próximo canal, testadas com relógio controlado |
| RNF13 | Coberto | Testes de concorrência: 10 pedidos para a última vaga do dia e 10 para o mesmo horário, só 1 passa em cada |
| RNF14 | Coberto | Migrations v2 com `up`, `down` e `up` testados em banco vazio, com dados de teste e com a seed |
| RNF15 | Coberto | Telefones e e-mails mascarados nos logs de envio; nada de contato ou preço do cliente vai ao Gemini |

## 5. Requisitos pendentes

- **Fase 2:** RF09 (política de cancelamento própria; hoje o cancelamento usa a mesma
  antecedência mínima do agendamento), RF11 (restante do painel e indicadores; o resumo
  do dia já existe), RF12 (página pública e tema; a coluna `tenant.theme` já existe), RF21
  (modelos por tipo de negócio) e RF22 (vocabulário por tenant).
- **Fase 3:** RF10 (Stripe), RF13 (adaptador de WhatsApp; o canal já está na interface e
  na ordem de canais, mas falha e cai para o próximo), RF14 (iCalendar).
- **Decisões em aberto da v2** (seção do documento de requisitos): agendamento como
  convidado, cancelamento de encomenda pelo início da produção, aprovação manual de
  encomendas de preço fixo, sinal via Pix e capacidade por serviço.
- **Desta fase, em aberto:** deploy automatizado (RNF10), schemas de resposta no OpenAPI
  (RNF11), testes Playwright nas telas críticas, verificação de e-mail e recuperação de
  senha (não constam no documento, mas são necessárias antes de produção), testes
  Playwright das telas novas (login por telefone, mensagens, resumo e dicas).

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
| IA | Interface `AiTextProvider` com `GeminiProvider`; `AiService` aplica 5 s de timeout, 1 retry, JSON com schema e validação Zod | Provedor trocável como `NotificationChannel`. Qualquer falha vira `AiError` e o chamador usa o padrão; nada do Gemini chega ao cliente HTTP |
| IA e privacidade | Nenhum nome, e-mail ou telefone de cliente vai ao Gemini; textos do dono vão delimitados como dados, com instrução de ignorar ordens dentro deles | LGPD e proteção contra injeção de prompt. No resumo, nomes de recursos escritos pelo dono vão ao modelo |
| IA desligada | Sem `GEMINI_API_KEY` a IA fica desligada e todas as telas seguem o comportamento padrão. `GEMINI_MODEL` é obrigatório com a chave | Ambiente de desenvolvimento e testes nunca chamam o modelo |
| Templates de mensagem | Gerados ao salvar as configurações, ao ligar o interruptor ou em "Regenerar", nunca no envio. Troca de tom ou descrição apaga os gerados. Os editados à mão (`source = manual`) são mantidos | O envio só lê o que está gravado. Sem template, vale o texto padrão |
| Validação dos templates | Lista de termos bloqueados (vocativos, particípios que concordam com o cliente e variantes em inglês) e as cinco variáveis obrigatórias; reprovado, o template é descartado | A regra inclusiva é verificada de forma determinística, não só pedida no prompt. O termo é aceito se o dono o escreveu na descrição do negócio |
| Quem recebe o template | Só o cliente da reserva; owner e staff recebem o texto padrão | O texto do dono é dirigido ao cliente |
| Interruptor "mensagens personalizadas" | Desligado por padrão, inclusive nos tenants existentes | Preserva o comportamento atual até o dono escolher |
| Resumo do dia | Números calculados pelo motor de disponibilidade; o modelo só narra. Todo número e horário do texto precisa existir nos dados enviados, senão o texto é descartado e o card mostra só as estatísticas | O modelo não calcula nem inventa. Cache de 30 min por tenant, dia e idioma, invalidado por criação, remarcação e cancelamento |
| Dicas de serviço | Regras sem IA (preço acima de 10 vezes a mediana dos outros serviços; duração menor que 5 ou maior que 480 min) mais faixa típica de duração pelo Gemini | O Gemini recebe o nome do serviço e o tipo dos recursos, nunca preços |
| Telefone único | Global, não por tenant: `user.phone` é único em toda a aplicação | `user` já é global e o código prova a posse do número pela pessoa. Por tenant exigiria uma identidade por negócio |
| Código SMS | Criado, enviado e conferido pela Twilio Verify; a aplicação não gera nem guarda código | Menos superfície de ataque; a Twilio também limita 5 envios e 5 conferências por verificação |
| Limites do login por telefone | `@nestjs/throttler`: 3 envios por número e 10 por IP a cada 10 min, 1 envio por minuto por número, 5 conferências por número e 20 por IP a cada 10 min | Resposta idêntica para número novo ou conhecido; log só com o número mascarado |
| Contas por e-mail | Continuam entrando por e-mail e senha; depois do login são convidadas a verificar um telefone, sem perder a sessão | Nenhum token é emitido nem revogado ao vincular. Número de uma conta criada só por telefone e nunca usada é absorvido pela conta de e-mail |
| Perfil | Nome e data de nascimento (real, no passado, até 120 anos) pedidos uma vez; as páginas logadas do web redirecionam enquanto faltarem | A API não bloqueia agendamento de perfil incompleto; só o web exige |
| Uma tabela de agendamentos | `booking` única, com `mode` e checagens (`slot` exige recurso e fim; `order` não tem fim) | Notificações, lembretes, status e painel servem aos dois modos |
| Horário do estabelecimento | Linhas de `working_hours` e `availability_exception` com `resource_id` nulo, no fuso do tenant | Mesmo formato e mesmas telas do horário de um recurso |
| Precedência no motor | Base (estabelecimento ou próprio), menos bloqueios do estabelecimento, mais extras do estabelecimento (só para quem herda), menos bloqueios do recurso, mais extras do recurso | Regra dos requisitos. Mudança: abertura extra do recurso agora vence o bloqueio do próprio recurso |
| Herança ao definir horário | Salvar horário próprio com pelo menos um intervalo passa o recurso para "horário próprio" | Recursos novos nascem herdando; sem isso, quem define horário logo depois de criar o recurso ficaria sem disponibilidade |
| Capacidade diária | Contada sob `pg_advisory_xact_lock(hashtext(tenant), hashtext(dia))` na mesma transação da escrita | Duas encomendas simultâneas não passam do limite (testado) |
| Data mínima de encomenda | Maior entre tempo de produção e antecedência mínima, para clientes; a equipe só não agenda no passado | Mantém a regra de antecedência que já valia para horários |
| Orçamento | Não reserva nada até o aceite; o aceite revalida produção, capacidade e horário na mesma transação, e a constraint decide conflitos de horário | Orçamentos sem resposta não bloqueiam a agenda. Um pedido para horário já ocupado é recusado na hora |
| Quem responde ao orçamento | Aceitar e recusar só pelo cliente do agendamento; a equipe recusa pedidos e envia ou reenvia preços | O aceite é do cliente; a equipe pode recusar antes de cotar |
| Destinos do estabelecimento | Substituem o envio para toda a equipe; tenant novo nasce com o e-mail do owner (ou SMS, se ele só tiver telefone) | Controle do dono e menos ruído |
| Canal do cliente | Primeiro canal da ordem do tenant para o qual há contato; qualquer falha tenta o próximo; sem contato, `skipped` com `no_contact` | Cliente só com telefone recebe SMS; WhatsApp falha com erro claro até ter adaptador |
| SMS | Twilio Programmable Messaging (`SMS_TRANSPORT=twilio`, `TWILIO_SMS_FROM`), mesmo texto do e-mail em texto puro, até 450 caracteres cortados por grafema | Em desenvolvimento e testes o transporte é simulado |
| Lembretes | Procurados a cada minuto por regra ativa, por tenant até o maior intervalo, sem linhas antecipadas. Não enviados se o momento já tinha passado quando o horário ficou firme (`booking.scheduled_at`: criação, remarcação ou aceite) | Mudar a regra vale para o futuro; remarcar envia o lembrete do horário novo e nunca o do antigo |
| Variáveis dos templates | Por tipo de mensagem; `{recurso}` opcional; `{preco}` e `{validade}` só no orçamento enviado | Encomenda pode não ter recurso; preço e validade só existem depois do orçamento |
| Seed | `demo` vira clínica e `doceria` é criada; cada tenant só é criado se não existir | Um banco que já tinha o `demo` antigo (salão) fica como está |

## 7. Modelo de dados

| Tabela | Campos principais | Relações e restrições |
| --- | --- | --- |
| `tenant` | id, name, slug, timezone, currency, default_locale, theme, slot_interval_minutes, min_booking_notice_minutes, max_booking_advance_days, tone_of_voice, business_description, custom_messages_enabled, order_daily_capacity, quote_validity_days, client_channel_priority | slug único e com formato validado; tom em (formal, neutro, descontraido_direto, descontraido_acolhedor); capacidade nula ou maior que 0; validade de 1 a 90 dias; canais em (email, sms, whatsapp), padrão `{email,sms}` |
| `user` | id, email, password_hash, phone, phone_verified_at, name, birth_date, locale, timezone | global; e-mail e telefone (E.164) únicos e opcionais, mas pelo menos um é obrigatório; quem entra só por telefone não tem e-mail nem senha |
| `notification_template` | id, tenant_id, kind, locale, body, source, generated_at | único por (tenant_id, kind, locale); source em (ai, manual); corpo de 1 a 600 caracteres |
| `membership` | tenant_id, user_id, role | PK composta; role em (owner, staff, client) |
| `resource` | id, tenant_id, type, name, timezone, active, uses_business_hours | UNIQUE (tenant_id, id) |
| `service_category` | id, tenant_id, name, position, active | UNIQUE (tenant_id, id) e (tenant_id, lower(name)) |
| `service` | id, tenant_id, name, duration_minutes, price_cents, currency, active, category_id, scheduling_mode, pricing_type, production_time_minutes | UNIQUE (tenant_id, id); FK composta para `service_category` com `ON DELETE SET NULL (category_id)`; `fixed` exige preço; `slot` exige duração maior que 0 |
| `resource_service` | tenant_id, resource_id, service_id | FKs compostas para `resource` e `service` |
| `working_hours` | tenant_id, resource_id, weekday, start_minute, end_minute | `resource_id` nulo é o horário do estabelecimento; FK composta para `resource` e FK para `tenant`; índice parcial para o estabelecimento |
| `availability_exception` | tenant_id, resource_id, starts_at, ends_at, period, type, reason | `resource_id` nulo é do estabelecimento; índices GiST em (resource_id, period) e parcial em (tenant_id, period) |
| `booking` | tenant_id, resource_id, service_id, client_id, mode, starts_at, ends_at, period, status, price_cents, currency, client_notes, internal_notes, quote_message, quoted_at, quote_expires_at, scheduled_at, cancelled_at | `period` gerada só com `ends_at`; `slot` exige recurso e fim; `order` não tem fim; `confirmed` exige preço; status em (quote_requested, quote_sent, confirmed, cancelled, declined, expired); `EXCLUDE USING gist (resource_id WITH =, period WITH &&) WHERE (status = 'confirmed' AND mode = 'slot')` |
| `notification_destination` | id, tenant_id, channel, address, label, active | UNIQUE (tenant_id, channel, address); endereço validado conforme o canal |
| `reminder_rule` | id, tenant_id, offset_minutes, active | UNIQUE (tenant_id, offset_minutes); 60 a 10.080 minutos; até 3 ativas, na aplicação |
| `notification` | tenant_id, booking_id, audience, recipient_id, recipient_address, channel, kind, status, reminder_rule_id, attempts, sent_at, last_error, next_attempt_at, dedupe_key | FK composta para `booking` e `reminder_rule`; status em (pending, sent, failed, skipped); 8 tipos de evento |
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
`SEED_USER_PASSWORD` (mínimo de 8 caracteres). As variáveis `GEMINI_API_KEY` e
`GEMINI_MODEL` (IA) e `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN` e
`TWILIO_VERIFY_SERVICE_SID` (login por telefone) são opcionais: sem elas a IA fica
desligada e as rotas de telefone respondem "indisponível"; use o login por e-mail. Defina
as três da Twilio juntas ou nenhuma. Os avisos por SMS usam `SMS_TRANSPORT=log` por
padrão (escritos no log da API, com o número mascarado); para enviar de verdade, use
`SMS_TRANSPORT=twilio` com `TWILIO_SMS_FROM` (número ou Messaging Service). Em produção, atrás de proxy, defina também
`TRUST_PROXY` para que os limites por IP vejam o cliente real. Se a porta 5432 estiver ocupada, troque
`POSTGRES_PORT` e a porta em `DATABASE_URL` e `TEST_DATABASE_URL`.

```bash
pnpm db:up        # sobe o PostgreSQL
pnpm db:migrate   # aplica as migrations
pnpm db:seed      # cria seis estabelecimentos de exemplo e os usuários
pnpm dev          # API em http://localhost:3001 e web em http://localhost:3000
```

- Web: http://localhost:3000
- Swagger: http://localhost:3001/docs
- Usuários do seed: `owner@demo.test`, `staff@demo.test` e `client@demo.test`, todos com
  a senha de `SEED_USER_PASSWORD`, em todos os estabelecimentos. Há também nove clientes
  com contatos diferentes: só e-mail, só telefone (entram por SMS), os dois, e um que lê
  inglês. Os telefones são inventados, então nenhum SMS real é endereçado a eles.
- Estabelecimentos do seed, cada um uma situação (as datas contam a partir de hoje):

| Endereço | O que mostra |
|----------|--------------|
| `demo` | Clínica: pausa de almoço, profissional com horário próprio, outra só às terças e quintas, uma afastada, feriado, sábado de vacinação, congresso, plantão, categorias, SMS que falhou |
| `barbearia` | Barbearia: horários de 15 minutos, um dia lotado, cancelamentos de última hora, SMS primeiro |
| `harbor-physio` | Clínica em Nova York: inglês, dólar, tom formal, sem página pública, cliente que nenhum canal alcança |
| `doceria` | Encomendas por data: dia com a capacidade esgotada, orçamentos em todos os estados, mensagens escritas pelo dono, WhatsApp que falhou |
| `atelie` | Aulas por horário e peças por encomenda no mesmo negócio |
| `espaco-novo` | Negócio recém-criado e vazio, para ver os estados vazios |

- `SEED_RESET=1 pnpm db:seed` apaga esses seis estabelecimentos, com todos os agendamentos
  deles, e os cria de novo com as datas de hoje. Sem isso, um estabelecimento que já
  existe fica como está.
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
| `pnpm test:cov` | Unitários com cobertura e limite de 90% no motor, nas datas de encomenda e nas funções de fuso |
| `pnpm test:e2e` | Testes de ponta a ponta (cria e migra o banco de teste sozinho) |
| `pnpm check` | Lint, tipos, formatação e testes unitários da API e do web |
| `pnpm db:up` / `pnpm db:down` | Sobe e derruba o PostgreSQL do Compose |
| `pnpm db:migrate` | Aplica as migrations pendentes |
| `pnpm db:migrate:revert` | Desfaz a última migration |
| `pnpm db:migrate:status` | Lista migrations aplicadas e pendentes |
| `pnpm db:migrate:prod` | Aplica as migrations a partir de `dist/` (usado na imagem) |
| `pnpm db:migration:create <caminho>` | Cria uma migration vazia |
| `pnpm db:seed` | Dados de desenvolvimento (idempotente; `SEED_RESET=1` recria) |

Em `web/` (ou `pnpm --filter web <script>`): `dev`, `build`, `start`, `lint`,
`typecheck`, `format`, `format:check`, `test` e `check`.

## 10. Verificação

Executado em 14/11/2026, macOS, Node 24.13.1, PostgreSQL 18 em Docker. Os itens das
funções de IA e do login por telefone (adicionados em 15/11/2026) estão na subseção
abaixo; os números desta tabela são da base original.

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

### Funções de IA e login por telefone (15/11/2026)

| Item | Resultado |
| --- | --- |
| Lint, tipos e formatação da API e do web | OK |
| Testes unitários da API | 307 passaram |
| Testes e2e da API | 83 passaram, incluindo IA com provedor simulado, fluxo do telefone com a Twilio simulada, vínculo de contas e limites de requisição |
| Migrations de tom de voz e de telefone | Aplicadas em banco limpo pelos e2e; teste confirma `neutro` para tenants existentes |
| Build do web | OK |
| Navegador (IA desligada) | Cadastro de negócio com tom e descrição, edição manual de template com erro de variável faltando, "Voltar ao padrão", dicas de preço e duração com "Ignorar", tela de telefone |

Não verificado nesta etapa:

- **chamadas reais ao Gemini e à Twilio**: tudo foi testado com os clientes simulados;
- as telas de código (reenvio e contagem), cadastro de nome e data de nascimento e
  vínculo de telefone no navegador;
- o card do resumo do dia com a página totalmente carregada: no painel oculto do
  navegador a página ficou em "Carregando…", embora o HTML chegasse completo;
- qualidade dos textos gerados pelo modelo real e a taxa de reprovação pela lista de
  termos bloqueados.

### Remodelagem v2 (15 e 16/11/2026)

| Item | Resultado |
| --- | --- |
| `pnpm check` (lint, tipos, formatação e unitários da API e do web) | OK, sem avisos |
| Testes unitários da API | 335 passaram |
| Testes unitários do web | 8 passaram |
| Testes e2e da API | 151 passaram em 10 suítes |
| Cobertura | 100% de linhas e ramos em `availability.engine.ts`, `order-dates.ts` e `zoned-time.ts` |
| Migrations | `up`, `down` e `up` em banco vazio, com dados de teste e com a seed nova; tenants antigos mantêm comportamento, ganham a regra de lembrete e os destinos de e-mail da equipe |
| Seed | Duas execuções seguidas: a segunda não cria nada |
| Concorrência | 10 encomendas simultâneas para a última vaga e 10 agendamentos simultâneos no mesmo horário: só 1 passa em cada |
| Navegador (pt-BR e en) | Cadastro com conta nova, completar perfil e convite para vincular telefone; configuração de horário do estabelecimento; criação de serviço de encomenda e sob orçamento com os campos trocando conforme o modo; encomenda pelo seletor de retirada com observação; pedido de orçamento, envio pela caixa de orçamentos, aceite; resumo com encomendas e orçamentos; destinos, ordem de canais e lembrete de 48 h; categorias com reordenação em inglês |

Não verificado nesta etapa:

- **Twilio real:** nenhum SMS de aviso nem código de login foi enviado de verdade; o
  transporte de SMS é simulado nos testes e `log` em desenvolvimento;
- **WhatsApp:** só existe como canal que falha e cai para o próximo;
- envio real de e-mail por provedor e os lembretes rodando em tempo real (cobertos por
  testes com relógio controlado);
- no navegador, a clínica com horário próprio de um profissional, a remarcação de
  encomenda e a recusa de orçamento (cobertas por e2e);
- templates gerados pelo Gemini para os novos tipos de evento.

## 11. Pontos de atenção

- **Renovação de sessão no web:** refresh tokens são de uso único. O `proxy.ts`
  compartilha a renovação entre requisições simultâneas dentro de um processo. Com várias
  instâncias do web sem afinidade de sessão, duas renovações paralelas podem derrubar a
  sessão do usuário. Antes de escalar o web, mova essa coordenação para um armazenamento
  compartilhado.
- **Pacotes novos do Nest:** `@nestjs/authentication`, `authorization`, `i18n` e `mail`
  estão em versões 0.x. Fixe as versões e leia as notas antes de atualizar.
- **Limite de tentativas só no login por telefone.** O login por e-mail e senha e o
  cadastro continuam sem limite; aplique o `ThrottlerGuard` a eles antes de expor a API.
  Os contadores ficam em memória, por instância, e o limite por IP só vale com
  `TRUST_PROXY` configurado e o web repassando `X-Forwarded-For`.
- **Avisos por SMS custam por mensagem.** A ordem padrão é e-mail e depois SMS; cliente só com
  telefone recebe SMS. Com `SMS_TRANSPORT=log`, nada sai da máquina.
- **`down` das migrations v2 perde o que a v1 não comporta:** encomendas são apagadas,
  orçamentos viram cancelados, notificações para destinos e eventos de orçamento são
  apagadas, regras e destinos somem, e o horário do estabelecimento é copiado para os
  recursos que o herdavam.
- **Tarefas agendadas** (envio, lembretes a cada minuto e vencimento de orçamentos) só rodam
  com `NOTIFICATIONS_WORKER_ENABLED=true`; com várias instâncias, `SKIP LOCKED` evita envio
  em dobro.
- **`REMINDER_LEAD_MINUTES` saiu da configuração.** Só a migration de backfill a lê; depois
  disso, os lembretes vêm das regras de cada tenant.
- **Seed num banco antigo:** se o tenant `demo` já existia (o salão da v1), ele continua
  salão; recrie o banco para ter a clínica.
- **Perfil incompleto vale para todos no web:** contas antigas, inclusive donos, são levadas
  uma vez ao formulário de data de nascimento. A API não aplica essa exigência.
- **Reverter a migration de telefone** falha de propósito enquanto existirem contas sem
  e-mail.
- **Detalhes de cancelamento:** publique a API antes do web para que os motivos
  enviados pelo formulário sejam gravados. A migration da API adiciona colunas
  opcionais e preserva as datas dos cancelamentos antigos. Em caso de rollback,
  use a versão anterior da aplicação com a migration aplicada para preservar
  os novos dados de cancelamento.
- **IA em memória e por instância:** o cache do resumo e das dicas se perde ao reiniciar e
  não é compartilhado. Salvar as configurações de mensagens espera a geração (até uns
  10 s no pior caso); o cadastro do negócio gera em segundo plano.
- **Texto escrito à mão** passa só pela checagem das variáveis, não pela lista de termos
  bloqueados.
- **Sem verificação de e-mail nem recuperação de senha.**
- **OpenAPI sem schemas de resposta:** os tipos de resposta são interfaces TypeScript.
  Transformá-los em schemas Zod permite documentá-los.
- **Leitura de recursos e serviços** exige login, mas não exige ser membro do tenant, para
  que um novo cliente consiga agendar. A página pública da fase 2 deve rever isso.
- **Grade de horários:** os inícios são contados a partir do começo de cada janela aberta.
  Janelas que encostam na meia-noite com um intervalo que não divide a hora podem gerar
  grades diferentes entre consultas de um e de vários dias.
- **Mensagens do web** são todas enviadas ao navegador pelo `NextIntlClientProvider`.
  Dá para reduzir enviando só os namespaces usados por componentes de cliente.
- **Títulos de página:** só há o título geral do site. Falta um `generateMetadata` por página.
- **Isolamento:** a proteção está na aplicação e nas FKs. Row Level Security do
  PostgreSQL seria uma terceira camada.

Próximos passos sugeridos: estilização, Playwright nas telas de agendamento, job de
deploy, limite de tentativas também no login por e-mail, teste com credenciais reais do
Gemini e da Twilio e, então, a fase 2.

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
  `app/[locale]/t/[tenantSlug]/SlotPicker.tsx` (escolha de horário), `OrderPicker.tsx`
  (datas de retirada), `QuoteForm.tsx`, `BookingsTable.tsx` (com `data-status` e
  `data-mode`), `components/schedule/WeeklyHoursFields.tsx` e `ExceptionsSection.tsx`, e
  os campos que aparecem conforme o modo em `services/ModeFields.tsx` (`data-show-when`).
- **React Aria Components e Tailwind** (previstos no documento) entram aqui. Os campos de
  `Field.tsx` são os candidatos naturais a virar componentes do React Aria, e o tema por
  tenant (RF12) pode ler `tenant.theme` e expor variáveis CSS no layout de
  `t/[tenantSlug]/layout.tsx`.
- **Por onde começar:** layout global e `SiteHeader`, depois `Field` e `ActionForm` (usados
  em todas as telas), depois o fluxo de agendamento (`bookings/new` e `SlotPicker`).
