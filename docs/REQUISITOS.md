# Requisitos: agenddd, sistema de agendamento multi-tenant

Versão 2, atualizada em 15 nov 2026 · Marcos Costa

## O que mudou na v2

A v1 modelava só o agendamento por horário (consulta, corte, quadra). A v2 faz o mesmo núcleo servir também a negócios de encomenda, como uma doceria, e torna as notificações configuráveis.

- **Horário de funcionamento padrão** do estabelecimento. Cada recurso herda o padrão ou tem horário próprio.
- **Confirmações** de agendamento enviadas ao cliente e ao estabelecimento, com destinos e canais configuráveis.
- **Lembretes** configuráveis pelo estabelecimento, de 1 hora a 7 dias antes.
- **Categorias de serviço** opcionais.
- **Serviço sob orçamento**, com tempo de produção, e fluxo de pedido, orçamento e aceite.
- **Dois modos de atendimento** por serviço: horário marcado e encomenda por data.
- **Stack** atualizada com as decisões já tomadas na construção da base (TypeORM, Zod, Vitest, Twilio, Gemini).

Os IDs RF01 a RF14 foram mantidos para não quebrar a rastreabilidade com o `SETUP.md`. Requisitos novos começam em RF15.

## Visão geral

agenddd é um sistema online para negócios de serviço, com suporte a múltiplos tenants. Cada tenant tem seus recursos (profissionais, salas, quadras), serviços e regras de agenda. Um serviço pode ser **agendado por horário** (clínica, barbearia, quadra) ou **encomendado por data** (doceria, ateliê, marcenaria).

Objetivos:

- Permitir que cada estabelecimento configure horários, recursos, serviços, preços e mensagens sem alterar código.
- Atender com o mesmo modelo uma clínica agendando consultas e uma doceira recebendo encomendas.
- Garantir isolamento total de dados entre tenants.
- Manter o motor de disponibilidade isolado e coberto por testes unitários.
- Nascer internacionalizado: idioma, fuso horário e moeda configuráveis.

Público: donos de negócios de serviço e de produção sob encomenda, suas equipes e seus clientes finais. O projeto também serve como peça de portfólio e como estudo prático de NestJS.

## Dois modos de atendimento

O modo é uma propriedade do **serviço**, não do tenant. Um mesmo tenant pode ter os dois.

| Aspecto | Horário marcado (`slot`) | Encomenda (`order`) |
| --- | --- | --- |
| Exemplo | Consulta, corte, aluguel de quadra | Bolo decorado, cento de brigadeiro |
| O cliente escolhe | Recurso, dia e horário | Dia e horário de retirada ou entrega |
| O que é reservado | Intervalo do recurso, sem sobreposição (constraint no banco) | Nenhum horário. A encomenda conta na capacidade diária |
| Tempo do serviço | Duração em minutos, obrigatória | Tempo de produção, que define a antecedência mínima |
| Recurso | Obrigatório | Opcional |
| Preço | Fixo ou sob orçamento | Fixo ou sob orçamento |

Como cada negócio configura o sistema:

| Configuração | Clínica | Doceria |
| --- | --- | --- |
| Horário padrão | Seg a sex, 8h às 18h | Ter a sáb, 9h às 17h |
| Recursos | Dra. Ana, Dr. Paulo, Sala 2 | Nenhum |
| Categorias | Consultas, Exames | Bolos, Docinhos (ou nenhuma) |
| Serviço A | Consulta, 30 min, R$ 250, modo horário | Cento de brigadeiro, R$ 150, modo encomenda, produção de 48 h |
| Serviço B | Retorno, 20 min, R$ 0, modo horário | Bolo decorado, sob orçamento, modo encomenda, produção de 72 h |
| Capacidade diária | Não se aplica | 6 encomendas |
| Lembretes | 24 h e 2 h antes | 48 h antes da retirada |
| Confirmação | E-mail ao paciente e à recepção | SMS à cliente e e-mail à confeiteira |

## Requisitos funcionais

Prioridade no padrão MoSCoW: M (obrigatório), S (desejável), C (opcional). A coluna Mudança compara com a v1.

| ID | Requisito | Módulo | Prioridade | Mudança |
| --- | --- | --- | --- | --- |
| RF01 | Cadastrar tenant com fuso horário, moeda e idioma padrão | Tenants | M | Igual |
| RF02 | Gerenciar recursos (profissional, sala, quadra) com nomes configuráveis. Recursos são opcionais para serviços por encomenda | Recursos | M | Alterado |
| RF03 | Gerenciar serviços com modo (horário ou encomenda), duração, preço fixo ou sob orçamento, tempo de produção, categoria opcional e recursos elegíveis | Serviços | M | Alterado |
| RF04 | Definir horários e exceções por recurso, herdando o padrão do estabelecimento ou substituindo por horário próprio | Agenda | M | Alterado |
| RF05 | Calcular slots disponíveis sem conflito de horário (modo horário) | Disponibilidade | M | Igual |
| RF06 | Criar, remarcar e cancelar agendamentos e encomendas respeitando antecedência, tempo de produção e capacidade diária | Agendamentos | M | Alterado |
| RF07 | Autenticação com papéis: owner, staff e cliente | Auth | M | Igual |
| RF08 | Enviar confirmação de agendamento ao cliente e ao estabelecimento, por e-mail ou SMS, também em remarcação e cancelamento | Notificações | M | Alterado |
| RF09 | Política de cancelamento com prazo mínimo configurável por tenant | Agendamentos | S | Igual |
| RF10 | Cobrança online via Stripe, com adaptador para outros provedores | Pagamentos | S | Igual |
| RF11 | Painel com agenda do dia, indicadores de ocupação, encomendas do dia e orçamentos pendentes | Dashboard | S | Alterado |
| RF12 | Página pública de agendamento por tenant, com tema configurável | Vitrine | S | Igual |
| RF13 | Notificações por WhatsApp atrás da interface comum de canais | Notificações | S | Alterado (era C) |
| RF14 | Exportar agenda em formato iCalendar (.ics) | Agenda | C | Igual |
| RF15 | Organizar serviços em categorias opcionais. Um serviço pode ficar sem categoria | Serviços | M | Novo |
| RF16 | Definir o horário de funcionamento padrão do estabelecimento e suas exceções (feriados, recesso, abertura extra) | Agenda | M | Novo |
| RF17 | Configurar lembretes: até 3 regras de antecedência por tenant, de 1 hora a 7 dias antes do horário ou da data do atendimento | Notificações | M | Novo |
| RF18 | Configurar os destinos que recebem os avisos do estabelecimento (e-mail ou telefone) e a ordem de canais usada com o cliente | Notificações | M | Novo |
| RF19 | Listar datas e horários disponíveis para encomenda, respeitando tempo de produção, horário de funcionamento e capacidade diária | Disponibilidade | M | Novo |
| RF20 | Fluxo de orçamento: o cliente pede, a equipe informa preço e validade, o cliente aceita ou recusa | Orçamentos | M | Novo |
| RF21 | Modelos iniciais por tipo de negócio (clínica, doceria, barbearia) que preenchem modo, lembretes e textos | Onboarding | C | Novo |
| RF22 | Vocabulário configurável por tenant (paciente ou cliente, consulta ou encomenda) | Tenants | C | Novo |

Regra de negócio central, mantida: dois agendamentos não podem ocupar o mesmo recurso em intervalos sobrepostos, garantido pelo banco e não só pela aplicação.

## Regras de negócio

### Horário efetivo de um recurso em um dia

1. Se `resource.uses_business_hours` for verdadeiro, a base é o horário padrão do estabelecimento. Se for falso, a base é o horário próprio do recurso. O horário próprio **substitui** o padrão, não é cruzado com ele.
2. Remove os bloqueios do estabelecimento. Valem para todos os recursos.
3. Se o recurso herda o padrão, soma as aberturas extras do estabelecimento.
4. Remove os bloqueios do recurso.
5. Soma as aberturas extras do recurso.

Em seguida o motor remove os agendamentos confirmados e aplica antecedência mínima e horizonte máximo. Serviços por encomenda sem recurso usam só os passos 1 a 3 com o horário do estabelecimento.

### Preço e orçamento

- `pricing_type = fixed`: o preço é obrigatório. O agendamento nasce `confirmed` com o preço copiado do serviço.
- `pricing_type = quote`: o preço do serviço é opcional e funciona como referência ("a partir de"). O pedido nasce `quote_requested`.
- O preço fica **copiado no agendamento** (`booking.price_cents` e `booking.currency`), para que mudanças futuras no serviço não alterem o histórico.
- Um orçamento não reserva horário nem capacidade. A reserva acontece no aceite, e é nele que o conflito de horário e a capacidade são verificados. Se não houver mais vaga, o aceite falha com erro claro e a equipe reenvia o orçamento com nova data.

### Estados do agendamento

| Status | Significado | Reserva horário ou capacidade |
| --- | --- | --- |
| `quote_requested` | Cliente pediu orçamento | Não |
| `quote_sent` | Equipe enviou preço e validade | Não |
| `confirmed` | Agendamento ou encomenda firme | Sim |
| `cancelled` | Cancelado por cliente ou equipe | Não |
| `declined` | Orçamento recusado pela equipe ou pelo cliente | Não |
| `expired` | Orçamento venceu sem resposta | Não |

Transições:

| De | Para | Quem | Efeito |
| --- | --- | --- | --- |
| (novo) | `confirmed` | Cliente ou equipe | Serviço de preço fixo |
| (novo) | `quote_requested` | Cliente ou equipe | Serviço sob orçamento |
| `quote_requested` | `quote_sent` | Equipe | Informa preço (obrigatório), mensagem, data final e validade (padrão em `tenant.quote_validity_days`) |
| `quote_sent` | `quote_sent` | Equipe | Reenvio com novo preço ou nova data, substitui o anterior |
| `quote_requested` | `declined` | Equipe | Recusa com mensagem opcional |
| `quote_sent` | `confirmed` | Cliente | Aceite. Revalida tempo de produção, capacidade e conflito de horário na mesma transação |
| `quote_sent` | `declined` | Cliente | Recusa |
| `quote_sent` | `expired` | Sistema | Tarefa agendada, após `quote_expires_at` |
| `quote_requested`, `quote_sent` | `cancelled` | Cliente | Desistência |
| `confirmed` | `cancelled` | Cliente ou equipe | Regra de antecedência vigente |

### Encomendas (modo `order`)

- O cliente escolhe uma data e um horário de retirada ou entrega dentro do horário de funcionamento. O horário não bloqueia ninguém. Ele fica em `booking.starts_at`, e `ends_at` fica nulo.
- A data mais cedo possível é `agora + production_time_minutes`, em tempo corrido. Isso vale para clientes. Owner e staff podem ignorar a regra, como já ocorre com a antecedência mínima.
- A capacidade diária é `tenant.order_daily_capacity` (nula significa sem limite). Conta as encomendas `confirmed` com `starts_at` no dia local do tenant. A verificação acontece sob trava (`pg_advisory_xact_lock` por tenant e dia), para que duas encomendas simultâneas não passem do limite.
- Dias fechados, feriados e bloqueios do estabelecimento não oferecem datas.

### Notificações

Eventos e destinatários:

| Evento | Cliente | Estabelecimento |
| --- | --- | --- |
| Agendamento ou encomenda confirmado | Sim | Sim |
| Remarcado | Sim | Sim |
| Cancelado | Sim | Sim |
| Lembrete | Sim | Não |
| Orçamento pedido | Sim (pedido recebido) | Sim (novo pedido) |
| Orçamento enviado | Sim | Não |
| Orçamento recusado | Sim, se a equipe recusou | Sim, se o cliente recusou |
| Orçamento vencido | Sim | Sim |

- **Estabelecimento:** os avisos vão para os **destinos** cadastrados (`notification_destination`), por e-mail ou SMS. Isso substitui o envio para toda a equipe, que gerava ruído. Novos tenants nascem com o e-mail do owner como destino.
- **Cliente:** o canal é escolhido pela ordem `tenant.client_channel_priority` (padrão `email, sms`), usando o primeiro canal habilitado para o qual o cliente tem contato. Cliente que entrou só por telefone recebe SMS. Sem nenhum contato, a notificação fica `skipped` com o motivo `no_contact`.
- **Lembretes:** o estabelecimento cadastra até 3 regras (`reminder_rule`) em minutos antes de `starts_at`. A tarefa agendada procura agendamentos `confirmed` cuja hora de lembrete já chegou e que ainda não receberam aquele lembrete. Não há linhas pré-geradas, então editar uma regra vale para agendamentos futuros sem regeração.
- **Sem lembrete atrasado:** se o momento do lembrete já tinha passado quando o agendamento foi criado ou remarcado, aquele lembrete não é enviado.
- **Sem duplicidade:** a chave de deduplicação do lembrete é `reminder:{booking_id}:{offset_minutes}:{starts_at_epoch}`. Remarcar muda o `starts_at`, então o lembrete do novo horário é enviado, e o do horário antigo nunca é.
- **Textos:** o cliente pode receber o template do tenant (tom de voz, geração por IA e edição manual, como já existe). O estabelecimento recebe sempre o texto padrão.
- **Canais:** `email` e `sms` (Twilio) entram nesta remodelagem. `whatsapp` fica previsto na interface, mas o adaptador só entra depois, porque depende de modelos aprovados pela Meta.

## Requisitos não funcionais

| ID | Categoria | Requisito |
| --- | --- | --- |
| RNF01 | Desempenho | Consulta de disponibilidade de um dia em até 300 ms no percentil 95, com 1.000 agendamentos por recurso. A consulta de datas de encomenda segue o mesmo limite |
| RNF02 | Isolamento | Nenhuma consulta retorna dados de outro tenant, verificado por testes automatizados que cobrem também as tabelas novas |
| RNF03 | Segurança | Senhas com hash, tokens de sessão com expiração e proteção contra CSRF nas rotas de escrita |
| RNF04 | Segurança | Segredos fora do código, carregados por variáveis de ambiente |
| RNF05 | Internacionalização | Textos em arquivos de tradução para pt-BR e en, com teste que falha se faltar alguma chave |
| RNF06 | Internacionalização | Datas em UTC e exibidas no fuso do tenant ou do usuário. "Dia" de capacidade e de horário padrão sempre no fuso do tenant |
| RNF07 | Internacionalização | Valores monetários com `Intl.NumberFormat` e código ISO da moeda |
| RNF08 | Acessibilidade | Navegação por teclado e contraste mínimo WCAG AA nas telas públicas |
| RNF09 | Qualidade | Cobertura de testes unitários no motor de disponibilidade acima de 90%, incluindo herança de horário e datas de encomenda |
| RNF10 | Operação | Deploy em contêineres Docker, CI no GitHub Actions e logs estruturados |
| RNF11 | Documentação | API documentada via OpenAPI gerado pelo NestJS Swagger |
| RNF12 | Confiabilidade | Cada lembrete é enviado no máximo uma vez por agendamento, regra e horário. Falha em um canal tenta o próximo da ordem do cliente |
| RNF13 | Concorrência | Conflito de horário e capacidade diária garantidos sob requisições simultâneas, com teste de concorrência |
| RNF14 | Compatibilidade | As migrations preservam dados e comportamento dos tenants existentes, e têm reversão testada |
| RNF15 | Privacidade | Nenhum dado de contato do cliente em logs, exceto mascarado. Nada de contato ou preço do cliente vai ao provedor de IA |

## Modelo de dados

PostgreSQL, com `tenant_id` em todas as tabelas de negócio e chaves estrangeiras compostas com `tenant_id`. Colunas em inglês, como na base atual. A coluna Mudança compara com a v1.

| Entidade | Campos principais | Mudança |
| --- | --- | --- |
| `tenant` | Campos atuais, mais `order_daily_capacity` (inteiro, nulo), `quote_validity_days` (inteiro, padrão 7) e `client_channel_priority` (lista de canais, padrão `{email,sms}`) | Alterado |
| `user` | Sem mudança. `phone` já existe e serve ao SMS | Igual |
| `membership` | Sem mudança | Igual |
| `resource` | Campos atuais, mais `uses_business_hours` (booleano, padrão verdadeiro) | Alterado |
| `service_category` | `id`, `tenant_id`, `name`, `position`, `active`. Único por (`tenant_id`, `id`) e por (`tenant_id`, nome sem diferenciar caixa) | Novo |
| `service` | Campos atuais, mais `category_id` (nulo), `scheduling_mode` (`slot` ou `order`), `pricing_type` (`fixed` ou `quote`) e `production_time_minutes` (padrão 0). `price_cents` e `duration_minutes` passam a aceitar nulo, sob as checagens abaixo | Alterado |
| `resource_service` | Sem mudança | Igual |
| `working_hours` | `resource_id` aceita nulo. Nulo significa horário padrão do estabelecimento | Alterado |
| `availability_exception` | `resource_id` aceita nulo. Nulo significa exceção do estabelecimento | Alterado |
| `booking` | Campos atuais, mais `mode` (`slot` ou `order`, copiado do serviço), `price_cents` e `currency` (copiados no momento do pedido ou do orçamento), `client_notes`, `internal_notes`, `quote_message`, `quoted_at` e `quote_expires_at`. `resource_id` e `ends_at` aceitam nulo, sob as checagens abaixo. `status` ganha os valores da tabela de estados | Alterado |
| `notification_destination` | `id`, `tenant_id`, `channel` (`email`, `sms`, `whatsapp`), `address`, `label`, `active`. Único por (`tenant_id`, `channel`, `address`) | Novo |
| `reminder_rule` | `id`, `tenant_id`, `offset_minutes` (60 a 10.080), `active`. Único por (`tenant_id`, `offset_minutes`). No máximo 3 ativas por tenant, validado na aplicação | Novo |
| `notification_template` | Os tipos (`kind`) passam a incluir os eventos de orçamento e o lembrete | Alterado |
| `notification` | Campos atuais, mais `audience` (`client` ou `establishment`), `recipient_address` (cópia do destino no envio), `reminder_rule_id` (nulo). `recipient_id` passa a aceitar nulo. `channel` ganha `sms` e `whatsapp`. `status` ganha `skipped` | Alterado |
| `refresh_token` | Sem mudança | Igual |

### Restrições

- Constraint de exclusão em `booking`, recriada para cobrir só o modo horário: `EXCLUDE USING gist (resource_id WITH =, period WITH &&) WHERE (status = 'confirmed' AND mode = 'slot')`.
- `booking.period` passa a ser gerada só quando `ends_at` existe: `CASE WHEN ends_at IS NOT NULL THEN tstzrange(starts_at, ends_at, '[)') END`.
- `booking`: `mode = 'slot'` exige `resource_id` e `ends_at` preenchidos e `ends_at > starts_at`. `mode = 'order'` exige `ends_at` nulo.
- `booking`: `status = 'confirmed'` exige `price_cents` preenchido. Preço zero é válido.
- `service`: `pricing_type = 'fixed'` exige `price_cents`. `scheduling_mode = 'slot'` exige `duration_minutes` maior que zero. `production_time_minutes >= 0`.
- Chaves estrangeiras compostas com `tenant_id` para `service_category`, `resource` e `service`. Como `category_id` e `resource_id` aceitam nulo, o `MATCH SIMPLE` do PostgreSQL não cobra a referência quando eles estão vazios.
- Índice em (`tenant_id`, `starts_at`) em `booking` para a tarefa de lembretes e a contagem de capacidade. Índice parcial em `availability_exception` para exceções com `resource_id` nulo.

### Migração dos dados existentes

As migrations são novas, escritas à mão em SQL, e não editam as anteriores. Todas têm `down` testado.

- Recursos que já têm linhas em `working_hours` ficam com `uses_business_hours = false`, preservando o comportamento. Os demais herdam o padrão, que começa vazio, então continuam sem disponibilidade até o dono configurar.
- Serviços existentes viram `scheduling_mode = 'slot'`, `pricing_type = 'fixed'`, `production_time_minutes = 0`, sem categoria.
- Agendamentos existentes viram `mode = 'slot'`, com `price_cents` e `currency` copiados do serviço.
- Cada tenant recebe uma `reminder_rule` com o mesmo intervalo que os lembretes usam hoje, para o comportamento não mudar.
- Cada tenant recebe `notification_destination` de e-mail para cada owner e staff atuais, replicando o envio "para toda a equipe" até o dono ajustar.
- Notificações existentes recebem `audience` e `recipient_address` a partir do destinatário original.

## Estrutura da API (mudanças)

Mantém o padrão `/tenants/:slug/...`.

| Área | Rotas novas ou alteradas |
| --- | --- |
| Horário do estabelecimento | `GET` e `PUT /tenants/:slug/business-hours`. `GET`, `POST` e `DELETE /tenants/:slug/business-hours/exceptions` |
| Recursos | `PATCH /resources/:id` aceita `usesBusinessHours`. As rotas de horário próprio continuam |
| Categorias | CRUD em `/tenants/:slug/service-categories`, com reordenação |
| Serviços | Corpo ganha `categoryId`, `schedulingMode`, `pricingType`, `productionTimeMinutes`. `priceCents` e `durationMinutes` ficam opcionais conforme as regras |
| Disponibilidade | `GET /availability` segue para o modo horário. Novo `GET /tenants/:slug/order-dates?serviceId&from&to` |
| Agendamentos | `POST /bookings` decide o fluxo pelo serviço. Novas: `POST /bookings/:id/quote`, `/quote/accept`, `/quote/decline` e `/decline` |
| Notificações | CRUD em `/notification-destinations` e `/reminder-rules`. `GET` e `PUT /notification-settings` para a ordem de canais |
| Painel | O resumo ganha `ordersDue` e `pendingQuotes` e passa a tolerar agendamentos sem recurso |

## Telas do web (mudanças)

- **Configurações, horário de funcionamento:** grade por dia da semana com mais de um intervalo, e lista de exceções.
- **Recurso:** escolha entre "usar o horário do estabelecimento" e "horário próprio".
- **Categorias:** lista com ordenação. Serviços sem categoria aparecem num grupo próprio.
- **Formulário de serviço:** modo, categoria opcional, preço fixo ou sob orçamento, duração ou tempo de produção (em horas ou dias), recursos opcionais para encomenda.
- **Configurações, notificações:** destinos do estabelecimento, ordem de canais do cliente e lista de lembretes em "horas antes".
- **Fluxo do cliente:** o serviço define a tela. Modo horário usa o `SlotPicker`. Encomenda usa um seletor de data e horário de retirada com observações. Sob orçamento mostra "Pedir orçamento".
- **Equipe:** caixa de orçamentos pendentes, com formulário de preço, mensagem e validade. Agendamento manual rápido para os dois modos.
- **Cliente, orçamento recebido:** preço, validade e mensagem, com "Aceitar" e "Recusar".

## Stack técnica

Decisão mantida: TypeScript em todo o projeto, com NestJS no backend. A tabela reflete as decisões já tomadas na base (detalhes e versões em `SETUP.md`).

| Camada | Tecnologia | Observação |
| --- | --- | --- |
| Backend | NestJS | Módulos, guards e pipes |
| ORM e migrações | TypeORM, migrations em SQL escrito à mão | Decidido na fase 1. A migration é a fonte da verdade |
| Banco | PostgreSQL | Constraint de exclusão, tipos de intervalo e trava consultiva |
| Validação | Zod | Schemas compartilhados com o web como tipos |
| Autenticação | JWT com refresh token rotativo. Login por telefone com Twilio Verify, e e-mail e senha | Papéis por tenant |
| Frontend | Next.js (App Router) com TypeScript | Estilo ainda por definir |
| i18n | `@nestjs/i18n` na API e `next-intl` no web | pt-BR e en |
| Estilo | React Aria Components e Tailwind CSS | Ainda não instalados |
| Notificações | E-mail (Resend, SendGrid ou SMTP) e SMS (Twilio), atrás de `NotificationChannel` | WhatsApp previsto na interface |
| IA | Gemini atrás de `AiTextProvider` | Só texto. Nunca decide disponibilidade nem preço |
| Pagamentos | Stripe | Fase 3 |
| Testes | Vitest e Supertest. Playwright nas telas críticas | |
| Infra | Docker Compose, Nginx em VPS ou AWS Lightsail, GitHub Actions | |

## Fora de escopo

- App mobile nativo na primeira versão.
- Videochamada integrada.
- Marketplace com busca pública entre tenants.
- Programa de fidelidade e cupons.
- Endereço e logística de entrega. O cliente descreve a entrega nas observações.
- Anexos no pedido de orçamento, como fotos de referência.
- Vários serviços no mesmo agendamento (combos).
- Capacidade diária por serviço. A v2 tem só a capacidade do tenant.

## Fases de entrega

1. **Fase 1, núcleo:** RF01 a RF08, motor de disponibilidade, isolamento por tenant e testes. Base construída, ver `SETUP.md`.
2. **Fase 1b, remodelagem (esta versão):** RF15 a RF20 e as alterações de RF02, RF03, RF04, RF06 e RF08, na ordem:
   1. Migrations e entidades.
   2. Horário padrão e motor de disponibilidade.
   3. Categorias e serviços.
   4. Agendamentos por encomenda e fluxo de orçamento.
   5. Notificações, destinos e lembretes.
   6. Telas do web.
   7. Seeds, testes e atualização do `SETUP.md`.
3. **Fase 2, experiência:** RF09, RF11, RF12, e também RF21 e RF22 se couberem.
4. **Fase 3, integrações:** RF10, RF13 (adaptador de WhatsApp) e RF14.

Critério de saída da fase 1b:

- Um tenant de **clínica** configura horário padrão, dois profissionais (um herdando o horário e outro com horário próprio) e serviços por categoria. Um cliente agenda, recebe a confirmação e o lembrete, e o estabelecimento recebe a confirmação. O mesmo horário nunca é vendido duas vezes.
- Um tenant de **doceria** cadastra serviços sem categoria, um de preço fixo e um sob orçamento, sem nenhum recurso. Um cliente encomenda o de preço fixo respeitando o tempo de produção. Pede orçamento do outro, recebe o preço, aceita e recebe o lembrete na antecedência configurada. A capacidade diária nunca é ultrapassada, nem com pedidos simultâneos.
- Os tenants existentes continuam funcionando sem ação do dono depois das migrations.

## Decisões desta remodelagem

| Tema | Decisão | Motivo |
| --- | --- | --- |
| Uma tabela ou duas | `booking` única, com `mode` e checagens | Notificações, lembretes, status e painel servem aos dois modos. Duas tabelas duplicariam tudo |
| Horário próprio do recurso | Substitui o padrão, não cruza | Permite o profissional atender fora do horário da loja. Fechamentos do estabelecimento ainda valem para todos |
| Lembretes | Tarefa que procura quem precisa, sem linhas pré-geradas | Editar a regra vale para o futuro sem regerar nada. A chave de deduplicação garante envio único |
| Destinos do estabelecimento | Tabela própria, no lugar de "toda a equipe" | Controle do dono e menos ruído. Aceita telefone, não só e-mail |
| Canal do cliente | Ordem configurável, padrão e-mail e depois SMS | SMS tem custo por mensagem, então não vem na frente por padrão |
| Orçamento e reserva | Não reserva até o aceite | Orçamentos que ninguém aceita não podem bloquear a agenda. O conflito é verificado no aceite |
| Capacidade de encomendas | Limite diário por tenant, com trava no banco | Reflete o limite real de uma cozinha. Por serviço fica para depois |
| Tempo de produção | Tempo corrido, não dias úteis | Simples e previsível. Dias fechados já não oferecem data de entrega |
| Preço no agendamento | Copiado no pedido ou no orçamento | O histórico não muda quando o serviço muda |
| WhatsApp | Sobe de C para S, mas o adaptador fica fora desta fase | A pesquisa de UX aponta o canal preferido, mas exige modelos aprovados pela Meta |

## Decisões em aberto

- **Agendamento como convidado** (sem conta, com link para gerenciar), recomendado na pesquisa de UX. Não entra aqui, mas a regra "cliente sem e-mail" do SMS já ajuda. Decidir antes da fase 2.
- **Cancelamento de encomenda:** a regra atual usa a antecedência mínima do tenant. O correto é considerar o início da produção, ou seja, `starts_at` menos o tempo de produção. Entra junto com RF09.
- **Aprovação manual de encomendas de preço fixo:** hoje elas confirmam na hora. Uma opção `requires_approval` no serviço resolveria para quem não quer isso.
- **Sinal via Pix** para encomendas, ligado ao RF10.
- **Capacidade por serviço**, se a capacidade única do tenant não bastar.
