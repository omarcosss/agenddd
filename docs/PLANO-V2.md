# Plano da remodelagem v2

Fonte da verdade: `docs/REQUISITOS.md` (Requisitos agenddd, versão 2, 15/11/2026).
Este arquivo registra o plano, o que foi feito em cada etapa e o que ficou para depois.

## Etapas

| Etapa | Escopo | Arquivos principais | Riscos |
| --- | --- | --- | --- |
| 1. Migrations e entidades | Quatro migrations novas (horário do estabelecimento, catálogo, modos de agendamento, notificações), entidades e o mínimo de código para tudo continuar compilando e passando | `src/database/migrations/179000000[3-6]000-*.ts`, entidades de `tenant`, `resource`, `agenda`, `service`, `booking`, `notification`, novas `service_category`, `notification_destination`, `reminder_rule` | Recriar a coluna gerada `period` e a constraint de exclusão sem perder dados; `down` com linhas que não cabem no esquema antigo |
| 2. Horário padrão e motor | Rotas de `business-hours`, `usesBusinessHours` no recurso, motor com as cinco regras de precedência, `computeOrderDates` e `GET order-dates` | `agenda/*`, `availability/availability.engine.ts`, `availability/order-dates.ts`, `availability.service.ts` | Fuso: o horário padrão é do tenant, o próprio é do recurso |
| 3. Categorias e serviços | CRUD de categorias com posição, novos campos de serviço, dicas sensíveis ao modo | `services/*`, novo `service-categories` | Serviços antigos têm de continuar válidos |
| 4. Encomendas e orçamento | `POST bookings` por modo e preço, capacidade com trava, transições de orçamento, tarefa de vencimento, resumo do dia | `bookings/*`, `dashboard/*` | Concorrência na capacidade e no aceite |
| 5. Notificações | Destinos, regras de lembrete, ordem de canais, `SmsChannel`, nova escolha de destinatário e de canal, lembretes sem linhas antecipadas, textos dos novos eventos | `notifications/*`, `messaging/*`, `i18n/*/mail.json` | Não duplicar nem atrasar lembretes; não quebrar o envio atual |
| 6. Web | Telas de horário, recurso, categorias, serviço, notificações, fluxo por modo, orçamentos e painel | `web/src/app/[locale]/...`, `web/src/messages/*` | Volume de textos novos em dois idiomas |
| 7. Seeds, testes e docs | Seeds `demo` (clínica) e `doceria`, testes de concorrência, orçamento, notificações, lembretes, migrations e isolamento, `SETUP.md` | `src/database/seeds/*`, `test/*`, `docs/*` | Tempo de execução dos e2e |

Ao fim de cada etapa: `pnpm check` e `pnpm test:e2e` verdes e um commit.

## Decisões tomadas onde o prompt e o código divergem

- **Nomes dos novos eventos.** Os atuais são `booking_confirmed`, `booking_rescheduled`,
  `booking_cancelled` e `booking_reminder` (o lembrete já existe). Os novos seguem o mesmo
  estilo: `booking_quote_requested`, `booking_quote_sent`, `booking_quote_declined` e
  `booking_quote_expired`.
- **Intervalo do lembrete atual.** Hoje ele vem da variável `REMINDER_LEAD_MINUTES`
  (padrão 1440), não de uma constante. A migration lê a variável, se existir, e a ajusta à
  faixa de 60 a 10.080 minutos exigida pela `reminder_rule`. Depois disso a variável deixa
  de ser usada pela aplicação.
- **Destinos de equipe sem e-mail.** Desde o login por telefone, owner e staff podem não ter
  e-mail. Hoje eles já não recebem nada (a notificação fica como falha). O backfill cria
  destino de e-mail só para quem tem e-mail, o que preserva esse comportamento.
- **Tenant novo sem e-mail do owner.** Quando o owner entrou só por telefone, o destino
  inicial é um SMS para o telefone verificado dele.
- **Canal da notificação do cliente.** A linha de `notification` do cliente é criada com o
  primeiro canal possível da ordem do tenant, e o canal é trocado se o envio cair para o
  próximo. `channel` guarda o canal efetivamente usado.
- **`working_hours` não tinha unicidade.** A sobreposição é checada na aplicação. O ajuste
  pedido vira um índice parcial para o horário do estabelecimento
  (`resource_id IS NULL`) e a manutenção do índice por recurso.
- **Seed `demo`.** Hoje é um salão ("Studio Demo"). Passa a ser a clínica pedida, e a seed
  deixa de parar quando o tenant já existe: cria o que falta, tenant por tenant.

## Andamento

- **Etapa 1, migrations e entidades:** quatro migrations novas
  (`BusinessHours`, `ServiceCatalog`, `BookingModes`, `NotificationRouting`) com `down`
  testado em banco vazio, com dados de teste e com a seed; entidades novas
  (`ServiceCategory`, `NotificationDestination`, `ReminderRule`) e campos novos nas
  existentes. O código só foi ajustado para os campos que passaram a aceitar nulo e para
  gravar preço, moeda e modo no agendamento. Os `down` que não cabem no esquema antigo:
  encomendas são apagadas, orçamentos viram cancelados, serviços sem preço ou duração
  ganham 0 e 60 minutos, e o horário do estabelecimento é copiado para os recursos que o
  herdavam.
- **Etapa 2, horário padrão e motor:** rotas `business-hours` e
  `business-hours/exceptions`, `usesBusinessHours` no recurso, motor com as cinco regras
  de precedência, `computeOrderDates` e `GET order-dates`. Cobertura de 100% no motor e
  nas datas de encomenda (limite de 90% também para `order-dates.ts`). Decisões: definir
  horário próprio (pelo menos um intervalo) passa o recurso para "horário próprio"; a
  data mais cedo de encomenda para clientes é o maior entre tempo de produção e
  antecedência mínima; encomendas usam sempre o horário do estabelecimento, mesmo com
  recurso; um dia lotado aparece com `remaining: 0` e sem horários. Mudança de
  comportamento: abertura extra do próprio recurso agora vence o bloqueio do próprio
  recurso (regra 5 dos requisitos).
- **Etapa 3, categorias e serviços:** CRUD de `service-categories` com
  `PUT service-categories/order` para reordenar (a lista inteira, cada categoria uma vez);
  excluir categoria deixa os serviços sem categoria (`ON DELETE SET NULL (category_id)`).
  Serviços ganham modo, tipo de preço, tempo de produção e categoria, com as regras de
  forma em `service-shape.ts` (erros por campo na criação, erro único na edição, já
  aplicada sobre o estado combinado). Encomenda grava duração nula e horário marcado grava
  tempo de produção 0. A listagem agrupa por categoria, na ordem delas, e deixa os sem
  categoria por último. As dicas ignoram preço de orçamento, duração de encomenda e não
  usam preços de referência na mediana.
- **Etapa 4, encomendas e orçamentos:** `POST bookings` decide pelo serviço (horário,
  encomenda, orçamento); encomendas validam o horário de retirada contra
  `computeOrderDates` e a capacidade diária sob `pg_advisory_xact_lock(hashtext(tenant),
  hashtext(dia))`; rotas `quote`, `quote/accept`, `quote/decline` e `decline`; tarefa de
  vencimento a cada minuto com `FOR UPDATE SKIP LOCKED` (roda só com
  `NOTIFICATIONS_WORKER_ENABLED`); resumo do dia com `ordersDue` e `pendingQuotes`.
  Capacidade e validade do orçamento entram nas configurações do tenant. Decisões: pedir
  orçamento para um horário já ocupado é recusado na hora (o pedido não reserva, mas
  precisa ser possível naquele momento); o aceite revalida com as regras de cliente,
  então uma data marcada pela equipe antes do tempo de produção exige reenvio; aceitar e
  recusar orçamento é só do cliente do agendamento, mesmo para a equipe; o motivo de uma
  recusa da equipe fica em `quote_message`. Os eventos de orçamento ainda vão para o
  cliente e para a equipe toda; a matriz de destinatários entra na etapa 5.
- **Etapa 5, notificações, destinos e lembretes:** CRUD de `notification-destinations` e
  `reminder-rules` (máximo de 3 ativas, com o tenant travado na checagem),
  `notification-settings` para a ordem de canais, e tenant novo nasce com o owner como
  destino e lembrete de 1440 minutos. A notificação do cliente segue a ordem do tenant e
  cai para o próximo canal em qualquer falha; sem contato vira `skipped` com
  `no_contact`; o estabelecimento recebe em cada destino ativo, sempre com o texto padrão
  e no idioma do tenant. `SmsChannel` com Twilio Programmable Messaging
  (`SMS_TRANSPORT=twilio` e `TWILIO_SMS_FROM`) ou log; `WhatsAppChannel` falha com
  `ChannelUnavailableError`. Lembretes procuram quem precisa, por tenant até o maior
  intervalo ativo, com a chave `reminder:{booking}:{offset}:{epoch}`. Decisões: nova
  migration `BookingScheduledAt` (`booking.scheduled_at`, o momento em que o horário
  ficou firme: criação, remarcação ou aceite), que é o que "não enviar atrasado" compara;
  a tarefa de lembretes passou de 5 minutos para 1 minuto; `REMINDER_LEAD_MINUTES` saiu
  da configuração (só a migration de backfill ainda a lê); as variáveis dos templates
  agora são por tipo, `{recurso}` virou opcional (encomenda pode não ter recurso) e
  `{preco}` e `{validade}` existem só no orçamento enviado; SMS leva o mesmo texto do
  e-mail em texto puro, até 450 caracteres, cortado por grafema; a chave de deduplicação
  dos eventos inclui o momento do evento, para que um orçamento reenviado notifique de
  novo.
- **Etapa 6, web:** configurações com páginas de horário de funcionamento (até três
  períodos por dia e exceções) e de notificações (destinos, ordem de canais, lembretes em
  horas); capacidade diária e validade do orçamento no formulário do estabelecimento;
  recurso escolhe entre horário do estabelecimento e próprio; página de categorias com
  subir e descer; serviços agrupados por categoria; formulário de serviço com modo, tipo
  de preço, duração ou tempo de produção (horas ou dias) e campos que aparecem conforme o
  modo (`ModeFields`, sem JavaScript tudo fica visível); novo agendamento escolhe
  `SlotPicker` ou `OrderPicker` pelo serviço, com observações e, para a equipe, o cliente;
  detalhe com aceitar e recusar para o cliente e formulário de orçamento para a equipe;
  caixa de orçamentos em `/t/:slug/quotes`; modo na tabela de agendamentos; encomendas do
  dia e orçamentos pendentes no resumo. O travessão entre horários virou o texto
  traduzido `common.range`. A dica de variáveis de cada tipo de mensagem espelha
  `KIND_VARIABLES` da API, porque o web só importa tipos dela.
- **Etapa 7, seeds, testes e documentação:** seed com a clínica `demo` (horário padrão de
  segunda a sexta das 8h às 18h, Dra. Ana herdando e Dr. Paulo com horário próprio, duas
  categorias e um serviço sem categoria, lembretes de 24 h e 2 h, destino de e-mail) e a
  doceria `doceria` (terça a sábado das 9h às 17h, sem recursos, capacidade 6, cento de
  brigadeiro e bolo decorado sob orçamento, lembrete de 48 h, destinos de SMS e e-mail);
  idempotente por tenant, e o cliente ganha telefone. Testes de isolamento das tabelas e
  rotas novas. `SETUP.md` atualizado. Números finais: 335 testes unitários da API, 8 do
  web, 151 e2e em 10 suítes, 100% de cobertura no motor e nas datas de encomenda.

## Para depois

- Adaptador de WhatsApp (RF13): o canal existe e falha com erro claro, caindo para o
  próximo da ordem.
- Envio real pela Twilio (SMS de aviso) não foi testado; precisa de `TWILIO_SMS_FROM` e de
  um número ou Messaging Service habilitado.
- Política de cancelamento própria (RF09), incluindo cancelar encomenda pelo início da
  produção, decisão em aberto nos requisitos.
- Aprovação manual de encomendas de preço fixo, sinal via Pix, capacidade por serviço,
  agendamento como convidado, endereço de entrega e anexos no orçamento: fora do escopo.
- Playwright nas telas críticas, que os requisitos preveem e o projeto ainda não tem.
- Um banco de desenvolvimento que já tinha o `demo` antigo continua com o salão; a clínica
  só aparece num banco novo.
