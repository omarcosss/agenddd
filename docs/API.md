# agenddd: documentação da API

Guia da API HTTP do agenddd: convenções, autenticação, permissões e cada rota,
com corpo, resposta e erros. A referência gerada a partir do código fica no
Swagger, em `/docs` (documento OpenAPI em `/docs-json`), quando
`SWAGGER_ENABLED` está ligado. Este guia explica o que o Swagger não mostra: os
fluxos, as regras e o porquê de cada resposta.

Os tipos citados aqui são os do código (`src/modules/*/*.schemas.ts`), que a web
importa direto. Se este documento e o código divergirem, vale o código.

## Sumário

1. [Convenções](#1-convenções)
2. [Autenticação](#2-autenticação)
3. [Papéis e permissões](#3-papéis-e-permissões)
4. [Erros](#4-erros)
5. [Conta: `/auth` e `/me`](#5-conta-auth-e-me)
6. [Estabelecimentos e equipe](#6-estabelecimentos-e-equipe)
7. [Horário de funcionamento e exceções](#7-horário-de-funcionamento-e-exceções)
8. [Recursos](#8-recursos)
9. [Serviços e categorias](#9-serviços-e-categorias)
10. [Disponibilidade](#10-disponibilidade)
11. [Agendamentos, encomendas e orçamentos](#11-agendamentos-encomendas-e-orçamentos)
12. [Notificações](#12-notificações)
13. [Painel](#13-painel)
14. [Página pública](#14-página-pública)
15. [Saúde](#15-saúde)
16. [Fluxos de ponta a ponta](#16-fluxos-de-ponta-a-ponta)

## 1. Convenções

| Item | Regra |
| --- | --- |
| Endereço | `http://localhost:3001` em desenvolvimento (variável `PORT`). Sem prefixo de versão. |
| Formato | JSON nos dois sentidos (`Content-Type: application/json`). |
| Idioma | Cabeçalho `x-lang` (`pt-BR` ou `en`); sem ele, `Accept-Language`; sem os dois, `DEFAULT_LOCALE`. Mensagens de erro, dicas e textos gerados vêm nesse idioma. |
| Estabelecimento | Toda rota de um estabelecimento leva o `slug` no caminho: `/tenants/{tenantSlug}/...`. O id interno nunca é necessário. |
| Identificadores | UUID. |
| Instantes | ISO 8601 com fuso explícito na entrada (`2026-11-21T13:00:00-03:00` ou `...Z`); a saída é sempre em UTC (`...Z`). |
| Dias | `YYYY-MM-DD`, no fuso local do estabelecimento ou do recurso, como cada rota indica. |
| Horários da semana | `HH:mm`, hora local; `24:00` é a meia-noite do fim do dia. `weekday` vai de 0 (domingo) a 6 (sábado). |
| Dinheiro | Inteiro em centavos (`priceCents`), com o código ISO 4217 em `currency`. |
| Fusos | Nomes IANA, como `America/Sao_Paulo`. |
| Criação | `201 Created` com o recurso criado. Ações que não criam nada (`POST .../cancel`, `.../hints`, `.../regenerate`) respondem `200`. |
| Remoção | `204 No Content`. |
| CORS e CSRF | Escritas vindas de um navegador só são aceitas da origem `WEB_ORIGIN`. Chamadas de servidor para servidor não são afetadas. |

## 2. Autenticação

A sessão é um par de tokens.

- **`accessToken`**: JWT de vida curta (`ACCESS_TOKEN_TTL`, padrão 15 minutos),
  enviado em toda rota protegida como `Authorization: Bearer <token>`.
  `expiresIn` diz quantos segundos ele vale.
- **`refreshToken`**: opaco, de vida longa (`REFRESH_TOKEN_TTL`, padrão 30 dias)
  e de uso único. Cada `POST /auth/refresh` devolve um par novo e invalida o
  anterior. Os tokens de uma mesma sessão formam uma família; `sign-out`
  revoga a família inteira.

Toda rota exige o access token, exceto as marcadas como **pública** neste
guia: `/auth/*`, `/public/*` e `/health`.

Há duas formas de entrar, e a mesma conta pode ter as duas:

- **E-mail e senha**: `POST /auth/sign-up` e `POST /auth/sign-in`.
- **Telefone com código por SMS** (Twilio Verify): `POST /auth/phone/start` e
  `POST /auth/phone/verify`. Um número que ainda não tem conta ganha uma no
  primeiro código confirmado.

Depois de entrar, `user.profileComplete` diz se nome e data de nascimento já
foram preenchidos. A web pede esses dados uma única vez, com `PATCH /me`.

### Limites de tentativa

As rotas de telefone e de troca de e-mail usam limites por IP e por número,
contados em memória, por instância. Ao estourar, a resposta é `429` com o código
`http.tooManyRequests`.

| Rota | Limites |
| --- | --- |
| `POST /auth/phone/start`, `POST /me/phone/start` | 10 por IP e 3 por número a cada 10 minutos; 1 por número por minuto. |
| `POST /auth/phone/verify`, `POST /me/phone/verify` | 20 por IP e 5 por número a cada 10 minutos. |
| `PUT /me/email` | 20 por IP e 5 a cada 10 minutos. |

## 3. Papéis e permissões

O usuário é global; o papel é de cada estabelecimento. Ser dono de um não dá
nenhum direito em outro.

| Papel | Quem é |
| --- | --- |
| `owner` | Proprietário. Configura tudo, inclusive equipe, notificações e exclusão. |
| `staff` | Equipe. Opera a agenda: recursos, serviços, horários, agendamentos de todos. |
| `client` | Cliente. Vê e mexe só nos próprios agendamentos. |
| visitante (`role: null`) | Usuário autenticado sem vínculo. Pode consultar e agendar; ao agendar, vira `client`. |

Cada rota de estabelecimento declara um nível de acesso:

| Nível | Quem passa |
| --- | --- |
| **ver** | Qualquer usuário autenticado (inclusive o visitante). |
| **operar** | `owner` e `staff`. |
| **administrar** | Só `owner`. |

Quem não passa recebe `403` (`http.forbidden`). Um `slug` inexistente responde
`404` (`tenant.notFound`) para todos.

Dentro de uma rota "ver", o resultado ainda depende do papel: o cliente só vê
recursos e serviços ativos, só lista os próprios agendamentos e nunca vê
`internalNotes`.

## 4. Erros

Todo erro tem o mesmo corpo:

```json
{
  "statusCode": 409,
  "code": "booking.slotUnavailable",
  "message": "Este horário não está mais disponível. Escolha outro.",
  "errors": [{ "path": "startsAt", "message": "..." }]
}
```

- `code` é estável e serve para o programa decidir o que fazer.
- `message` é para pessoas, já no idioma do pedido.
- `errors` só aparece em falha de validação (`400`, `validation.failed`), com
  uma entrada por campo inválido. `path` usa ponto para campos aninhados
  (`windows.0.end`).

| Status | Quando |
| --- | --- |
| `400` | Corpo, query ou parâmetro inválido. |
| `401` | Sem token, token vencido ou credenciais erradas. |
| `403` | Sem permissão no estabelecimento. |
| `404` | Recurso inexistente ou de outro estabelecimento. |
| `409` | Conflito com o estado atual: horário ocupado, endereço em uso, último proprietário. |
| `422` | Pedido bem formado, mas recusado por regra: antecedência, recurso que não faz o serviço, senha atual errada. |
| `429` | Limite de tentativas. |
| `503` | Serviço externo fora do ar (SMS). |

Os códigos possíveis estão em `src/i18n/pt-BR/errors.json`, agrupados por área
(`auth`, `tenant`, `member`, `resource`, `service`, `category`, `agenda`,
`booking`, `template`, `destination`, `reminder`). Cada rota abaixo lista os
mais relevantes.

## 5. Conta: `/auth` e `/me`

### `POST /auth/sign-up` (pública)

Cria uma conta por e-mail e já abre a sessão.

```json
{ "name": "Ana Souza", "email": "ana@example.com", "password": "pelo-menos-8", "locale": "pt-BR", "timezone": "America/Sao_Paulo" }
```

`locale` e `timezone` são opcionais. Resposta `201`: `SessionResponse`
(`accessToken`, `refreshToken`, `expiresIn`, `user`). Erros: `auth.emailTaken`
(409).

### `POST /auth/sign-in` (pública)

`{ "email", "password" }`. Resposta `200`: `SessionResponse`. Erros:
`auth.invalidCredentials` (401), com o mesmo tempo de resposta para e-mail
existente ou não.

### `POST /auth/refresh` (pública)

`{ "refreshToken" }`. Resposta `200`: `TokensResponse` com o par novo. Erros:
`auth.invalidRefreshToken` (401).

### `POST /auth/sign-out` (pública)

`{ "refreshToken" }`. Revoga o token e toda a família dele. Resposta `204`.

### `POST /auth/phone/start` (pública)

`{ "phone": "+5582999990000" }`. Sem código de país, assume `+55`. Envia o
código por SMS. A resposta é a mesma para qualquer número, com ou sem conta:

```json
{ "status": "sent", "resendAfterSeconds": 60 }
```

Erros: `auth.phoneInvalid` (422), `auth.phoneUnavailable` (503), limite (429).

### `POST /auth/phone/verify` (pública)

`{ "phone", "code", "locale"? }`. Confirma o código e abre a sessão, criando a
conta se o número for novo (com o `locale` dado). Resposta `200`:
`SessionResponse`. Erros: `auth.invalidCode` (401), `auth.tooManyAttempts`
(429).

### `GET /me`

O usuário e os estabelecimentos em que tem vínculo, em ordem alfabética.

```json
{
  "user": {
    "id": "…", "email": "ana@example.com", "phone": "+5582999990000",
    "name": "Ana Souza", "birthDate": "1990-05-10", "profileComplete": true,
    "locale": "pt-BR", "timezone": null
  },
  "memberships": [{ "role": "owner", "tenant": { "id": "…", "slug": "demo", "name": "Clínica Demo" } }]
}
```

Estabelecimentos que a pessoa tirou da lista (veja `DELETE
/tenants/{slug}/membership`) não aparecem.

### `PATCH /me`

Atualiza o perfil. Todos os campos são opcionais:

| Campo | Regra |
| --- | --- |
| `name` | 2 a 80 caracteres. |
| `birthDate` | `YYYY-MM-DD`, no passado. |
| `locale` | `pt-BR`, `en` ou `null` (usa o idioma de cada estabelecimento nas mensagens). |
| `timezone` | Nome IANA ou `null` (usa o fuso de cada estabelecimento). |

Resposta `200`: `UserResponse`.

### `PUT /me/email`

Troca o e-mail com que a conta entra. `{ "email", "password" }`.

- Conta com senha: `password` é a senha atual, como prova. Errada: `422`
  `auth.wrongPassword`.
- Conta só de telefone (sem senha): `password` vira a primeira senha da conta,
  com no mínimo 8 caracteres (`422` `auth.passwordTooShort`). A partir daí, ela
  também entra por e-mail.

O e-mail é gravado em minúsculas. Já usado por outra conta: `409`
`auth.emailTaken`. Resposta `200`: `UserResponse`. As sessões abertas continuam
valendo. O novo endereço não é confirmado por mensagem.

### `POST /me/phone/start` e `POST /me/phone/verify`

Adiciona ou troca o telefone da conta autenticada, nos mesmos dois passos do
login por telefone (`start` com `{ phone }`, `verify` com `{ phone, code }`). O
`verify` responde `200` com o `UserResponse` atualizado. Se o número pertence a
outra conta em uso: `409` `auth.phoneInUse`. Uma conta criada só para aquele
número e nunca usada é absorvida.

## 6. Estabelecimentos e equipe

O estabelecimento (tenant) é a unidade de isolamento: todo dado de negócio
pertence a um só, e nenhuma consulta cruza essa fronteira.

### `POST /tenants`

Qualquer usuário autenticado. Quem cria vira `owner`. O estabelecimento já nasce
com o proprietário como destino das notificações e um lembrete 24 horas antes.

| Campo | Regra |
| --- | --- |
| `name` | 2 a 80 caracteres. Obrigatório. |
| `slug` | 3 a 60 caracteres, `a-z`, `0-9` e hifens. Obrigatório e imutável. É o endereço público `/b/{slug}`. |
| `timezone` | IANA. Obrigatório. |
| `currency` | ISO 4217. Obrigatório. |
| `defaultLocale` | `pt-BR` ou `en`. Obrigatório. |
| `slotIntervalMinutes` | 5 a 1440. Espaço entre os inícios de horários livres. |
| `minBookingNoticeMinutes` | 0 a 43200. Antecedência mínima para o cliente agendar, remarcar ou cancelar. |
| `maxBookingAdvanceDays` | 1 a 730. Até quantos dias à frente o cliente agenda. |
| `orderDailyCapacity` | 1 a 10000, ou `null` (sem limite). Encomendas confirmadas por dia. |
| `quoteValidityDays` | 1 a 90; padrão 7. Validade de um orçamento. |
| `toneOfVoice` | Tom das mensagens geradas; padrão `neutro`. |
| `businessDescription` | Texto livre do dono sobre o negócio, ou `null`. |
| `customMessagesEnabled` | Se as mensagens aos clientes usam os modelos do estabelecimento. |
| `publicPageEnabled` | Se há página pública de agendamento; padrão `true`. |

Resposta `201`: `TenantWithRoleResponse` (o estabelecimento com `role:
"owner"`). Erros: `tenant.slugTaken` (409).

### `GET /tenants/{slug}` (ver)

O estabelecimento e o papel de quem pede (`role`, `null` para visitante).

### `PATCH /tenants/{slug}` (administrar)

Os mesmos campos da criação, todos opcionais, menos `slug`, mais `theme` (mapa
de até 40 caracteres por chave e 200 por valor). Mudar tom de voz ou descrição
regenera os modelos de mensagem em segundo plano.

### `DELETE /tenants/{slug}` (administrar)

Exclui o estabelecimento com tudo o que há nele, agendamentos futuros inclusive.
Os clientes não são avisados. Não há como desfazer. Resposta `204`.

### `DELETE /tenants/{slug}/membership` (ver)

Quem chama sai do estabelecimento, que deixa de aparecer em `GET /me`.

- Sem agendamentos como cliente ali: o vínculo é apagado.
- Com agendamentos: o vínculo fica, oculto e como `client`, porque os
  agendamentos apontam para ele. Agendar de novo traz o estabelecimento de volta.
- `staff` e `owner` perdem o acesso de equipe em qualquer caso.

Erros: `member.notFound` (404) se não há vínculo, `member.lastOwner` (409) para o
último proprietário. Resposta `204`.

### Equipe

| Rota | Acesso | O que faz |
| --- | --- | --- |
| `GET /tenants/{slug}/members` | operar | Lista `MemberResponse` (`userId`, `name`, `email`, `phone`, `role`). |
| `POST /tenants/{slug}/clients` | operar | `{ name, phone }`: cadastra um cliente na hora. Número que já tem conta é só vinculado (mantém nome e papel). A primeira entrada por código assume a conta. Limite de 30 a cada 10 min por estabelecimento. |
| `POST /tenants/{slug}/members` | administrar | `{ email, role }`: dá um papel a um usuário já cadastrado. `member.userNotFound` (404). |
| `PATCH /tenants/{slug}/members/{userId}` | administrar | `{ role }`. Rebaixar o último dono: `member.lastOwner` (409). |
| `DELETE /tenants/{slug}/members/{userId}` | administrar | Remove. `member.hasBookings` (409) se a pessoa tem agendamentos como cliente; `member.lastOwner` (409). |

## 7. Horário de funcionamento e exceções

O estabelecimento tem um horário semanal. Cada recurso segue esse horário
(`usesBusinessHours: true`, o padrão) ou tem o seu próprio. Exceções somam ou
tiram tempo em datas específicas, no estabelecimento inteiro ou num recurso.

### Horário semanal

| Rota | Acesso |
| --- | --- |
| `GET /tenants/{slug}/business-hours` | ver |
| `PUT /tenants/{slug}/business-hours` | operar |
| `GET /tenants/{slug}/resources/{resourceId}/working-hours` | ver |
| `PUT /tenants/{slug}/resources/{resourceId}/working-hours` | operar |

O `PUT` substitui a semana inteira:

```json
{ "windows": [{ "weekday": 1, "start": "08:00", "end": "12:00" }, { "weekday": 1, "start": "13:00", "end": "18:00" }] }
```

Até 70 janelas; `start` antes de `end`; janelas do mesmo dia não podem se
sobrepor (`agenda.overlappingHours`, 422). Os horários são locais: do
estabelecimento, ou do fuso próprio do recurso. A resposta é a lista de janelas
gravada.

### Exceções

| Rota | Acesso |
| --- | --- |
| `GET /tenants/{slug}/business-hours/exceptions` | operar |
| `POST /tenants/{slug}/business-hours/exceptions` | operar |
| `DELETE /tenants/{slug}/business-hours/exceptions/{exceptionId}` | operar |
| `GET /tenants/{slug}/resources/{resourceId}/exceptions` | operar |
| `POST /tenants/{slug}/resources/{resourceId}/exceptions` | operar |
| `DELETE /tenants/{slug}/resources/{resourceId}/exceptions/{exceptionId}` | operar |

```json
{ "startsAt": "2026-12-24T12:00:00-03:00", "endsAt": "2026-12-26T00:00:00-03:00", "type": "block", "reason": "Natal" }
```

`type` é `block` (fechado: feriado, folga) ou `extra` (aberto fora do horário).
O `GET` lista as exceções que ainda não terminaram. Erros:
`agenda.exceptionNotFound` (404).

## 8. Recursos

Quem ou o que atende: profissional, sala, quadra, forno.

| Rota | Acesso | Notas |
| --- | --- | --- |
| `GET /tenants/{slug}/resources` | ver | Cliente vê só os ativos. |
| `GET /tenants/{slug}/resources/{id}` | ver | |
| `POST /tenants/{slug}/resources` | operar | `201`. |
| `PATCH /tenants/{slug}/resources/{id}` | operar | Campos opcionais. |
| `DELETE /tenants/{slug}/resources/{id}` | operar | `resource.hasBookings` (409): desative em vez de excluir. |

| Campo | Regra |
| --- | --- |
| `type` | Texto livre, até 40 caracteres. |
| `name` | 1 a 80 caracteres. |
| `timezone` | IANA ou `null` (segue o estabelecimento). |
| `active` | Inativo não aparece para clientes nem recebe agendamentos. |
| `usesBusinessHours` | `true`: abre com o estabelecimento. `false`: usa `working-hours` próprio. |

## 9. Serviços e categorias

### Modos de um serviço

| `schedulingMode` | Como se agenda | Exige |
| --- | --- | --- |
| `slot` (padrão) | Num horário, ocupando um recurso por `durationMinutes`. | `durationMinutes` e ao menos um recurso. |
| `order` | Para uma data, com horário de retirada; respeita `productionTimeMinutes` e a capacidade diária. | Nada além do nome; recursos são opcionais. |

| `pricingType` | Preço |
| --- | --- |
| `fixed` (padrão) | `priceCents` obrigatório; copiado no agendamento. |
| `quote` | Sob orçamento: o agendamento nasce como pedido e a equipe manda o preço. `priceCents` é só uma referência "a partir de". |

### Rotas de serviço

| Rota | Acesso | Notas |
| --- | --- | --- |
| `GET /tenants/{slug}/services` | ver | Cliente vê só os ativos. |
| `GET /tenants/{slug}/services/{id}` | ver | |
| `POST /tenants/{slug}/services` | operar | `201`. |
| `PATCH /tenants/{slug}/services/{id}` | operar | Campos opcionais; o resultado é validado com as regras acima. |
| `DELETE /tenants/{slug}/services/{id}` | operar | `service.hasBookings` (409). |
| `POST /tenants/{slug}/services/hints` | operar | Dicas enquanto o serviço é digitado. `200`. |

Campos: `name`, `schedulingMode`, `pricingType`, `durationMinutes` (5 a 1440),
`priceCents`, `productionTimeMinutes` (0 a 43200), `categoryId` (ou `null`),
`currency` (padrão: a do estabelecimento), `active` e `resourceIds`.

Erros: `service.priceRequired`, `service.durationRequired` e
`service.resourceRequired` (400, no campo em `errors`);
`service.resourceNotFound` e `service.categoryNotFound` (422).

O `hints` recebe o serviço como está sendo digitado (nada é obrigatório) e
devolve `{ hints: [{ type, field, message }] }`, com `type` entre
`price_outlier`, `duration_too_short`, `duration_too_long` e `duration_typical`.
As dicas nunca impedem salvar e nunca são aplicadas sozinhas.

### Categorias

| Rota | Acesso | Notas |
| --- | --- | --- |
| `GET /tenants/{slug}/service-categories` | ver | Em ordem de exibição. |
| `POST /tenants/{slug}/service-categories` | operar | `{ name, position?, active? }`; entra no fim. `category.nameTaken` (409). |
| `PUT /tenants/{slug}/service-categories/order` | operar | `{ ids: [...] }` com todas as categorias, cada uma uma vez. `category.incompleteOrder` (422). |
| `PATCH /tenants/{slug}/service-categories/{id}` | operar | Renomear, mover, desativar. |
| `DELETE /tenants/{slug}/service-categories/{id}` | operar | Os serviços ficam, sem categoria. |

## 10. Disponibilidade

A API calcula a disponibilidade; quem consome não deve tentar reproduzir a
regra. O cálculo junta horário semanal, exceções do estabelecimento e do
recurso, agendamentos confirmados, `slotIntervalMinutes` e, para clientes,
`minBookingNoticeMinutes` e `maxBookingAdvanceDays`.

### `GET /tenants/{slug}/availability` (ver)

Horários livres de um serviço `slot`.

| Query | Regra |
| --- | --- |
| `serviceId` | Obrigatório. |
| `date` | Primeiro dia, `YYYY-MM-DD`, no fuso de cada recurso. |
| `days` | 1 a 31; padrão 1. |
| `resourceId` | Opcional: só esse recurso. |

```json
{
  "serviceId": "…", "date": "2026-11-21", "days": 1,
  "resources": [{
    "resourceId": "…", "resourceName": "Caio", "timezone": "America/Sao_Paulo",
    "slots": [{ "startsAt": "2026-11-21T12:00:00.000Z", "endsAt": "2026-11-21T12:15:00.000Z" }]
  }]
}
```

Mostre os horários no `timezone` de cada recurso. Para agendar, mande o
`startsAt` exatamente como veio.

### `GET /tenants/{slug}/order-dates` (ver)

Dias e horários de retirada de um serviço `order`.

| Query | Regra |
| --- | --- |
| `serviceId` | Obrigatório; serviço `slot` dá `service.notOrder` (422). |
| `from`, `to` | Dias locais do estabelecimento, `to` incluído, no máximo 62 dias. |

```json
{
  "serviceId": "…", "timezone": "America/Sao_Paulo",
  "dates": [{ "date": "2026-11-25", "remaining": 3, "pickupTimes": ["2026-11-25T13:00:00.000Z"] }]
}
```

`remaining` é quantas encomendas o dia ainda aceita (`null` sem limite);
`pickupTimes` vem vazio em dia cheio ou antes do tempo de produção.

## 11. Agendamentos, encomendas e orçamentos

Um agendamento (`BookingResponse`) representa as três coisas: um horário
marcado, uma encomenda ou um pedido de orçamento. `mode` diz se é `slot` ou
`order`.

### Situações

| `status` | Significa | Ocupa horário ou capacidade? |
| --- | --- | --- |
| `quote_requested` | Cliente pediu orçamento; a equipe ainda não respondeu. | Não |
| `quote_sent` | A equipe mandou o preço; falta o cliente aceitar. | Não |
| `confirmed` | Confirmado. | Sim |
| `cancelled` | Cancelado por cliente ou equipe. | Não (final) |
| `declined` | Pedido ou orçamento recusado. | Não (final) |
| `expired` | Orçamento venceu sem resposta. | Não (final) |

```text
serviço fixed:  POST ──► confirmed ──► cancelled
serviço quote:  POST ──► quote_requested ──► quote_sent ──► confirmed
                              │                  │  └─────► declined | expired
                              └──► declined      └──(reenvio substitui o orçamento)
```

### `GET /tenants/{slug}/bookings` (ver)

Equipe vê todos; cliente, só os seus. Query opcional: `from`, `to` (instantes),
`status`, `resourceId`, `clientId`, `q` e `order` (`asc`, padrão, ou `desc`,
pelo início). `q` busca pelo UUID completo, pelo início do UUID ou pelo nome
do cliente ou serviço. A busca respeita os demais filtros e o acesso aos
agendamentos. No máximo 500 resultados.

### `GET /tenants/{slug}/bookings/{id}` (ver)

Um agendamento. Cliente pedindo o de outra pessoa recebe `404`.

### `POST /tenants/{slug}/bookings` (ver)

Agenda um horário, faz uma encomenda ou pede um orçamento, conforme o serviço.

```json
{ "serviceId": "…", "resourceId": "…", "startsAt": "2026-11-21T13:00:00.000Z", "clientNotes": "Sem glúten" }
```

| Campo | Regra |
| --- | --- |
| `serviceId` | Obrigatório. |
| `resourceId` | Obrigatório para `slot`; opcional para `order`. |
| `startsAt` | Um horário de `availability` ou de `order-dates`. |
| `clientNotes` | Até 1000 caracteres; o que o cliente quer. |
| `internalNotes` | Só equipe; o cliente nunca vê. |
| `clientId` | Só equipe: agenda em nome de um membro. Os demais agendam para si. |

Quem agenda sem vínculo vira `client` do estabelecimento. Com
`publicPageEnabled: false`, só a equipe agenda (`tenant.bookingClosed`, 403).
Um serviço `fixed` nasce `confirmed`; um `quote`, `quote_requested`. Resposta
`201`.

Erros principais:

- `409`: `booking.slotUnavailable` (alguém pegou o horário),
  `booking.pickupUnavailable`, `booking.dayFull`.
- `422`: `booking.orderTooSoon`, `booking.tooSoon`, `booking.tooFar`,
  `booking.resourceRequired`, `booking.resourceNotEligible`,
  `booking.serviceInactive`, `booking.resourceInactive`,
  `booking.clientNotFound`.

### `POST /tenants/{slug}/bookings/{id}/reschedule` (ver)

`{ "startsAt", "resourceId"? }`. Só `confirmed`; o cliente só o seu e dentro de
`minBookingNoticeMinutes`. Erros: `booking.notConfirmed`,
`booking.alreadyStarted`, `booking.slotUnavailable` (409) e
`booking.changeTooLate` (422).

### `POST /tenants/{slug}/bookings/{id}/cancel` (ver)

Cancela um agendamento ou retira um pedido de orçamento. Aceita um corpo
opcional `{ "reason": "..." }` com até 1.000 caracteres. A resposta `200`
inclui `cancelledAt`, `cancelledBy` (`{ id, name }`) e `cancellationReason`.
O servidor registra o usuário autenticado e a hora do cancelamento. O cliente
da reserva e a equipe podem consultar os detalhes, e os campos sem registro
histórico são `null`. Valem as mesmas regras de prazo do remarcar.
Erros: `booking.alreadyCancelled`, `booking.notCancellable` (409) e
`booking.changeTooLate` (422).

### Orçamento

| Rota | Acesso | O que faz |
| --- | --- | --- |
| `POST /tenants/{slug}/bookings/{id}/quote` | operar | Manda (ou reenvia) o preço: `{ priceCents, message?, startsAt?, validityDays? }`. Vai para `quote_sent`. |
| `POST /tenants/{slug}/bookings/{id}/quote/accept` | ver | Só o cliente do agendamento. Confere de novo horário, produção e capacidade e confirma. |
| `POST /tenants/{slug}/bookings/{id}/quote/decline` | ver | O cliente recusa o orçamento. |
| `POST /tenants/{slug}/bookings/{id}/decline` | operar | A equipe recusa o pedido: `{ message? }`. |

`startsAt` no envio propõe outro horário ou data de retirada.
`validityDays` (1 a 90) tem como padrão o `quoteValidityDays` do
estabelecimento. Erros (todos 409): `booking.notAwaitingQuote`,
`booking.quoteNotSent`, `booking.quoteExpired`, `booking.slotUnavailable`.

## 12. Notificações

A API avisa o cliente e o estabelecimento a cada confirmação, remarcação,
cancelamento, lembrete e passo de orçamento. O envio é assíncrono e não bloqueia
a operação que o causou.

### Destinos do estabelecimento

Para onde vão os avisos da equipe.

| Rota | Acesso |
| --- | --- |
| `GET /tenants/{slug}/notification-destinations` | operar |
| `POST /tenants/{slug}/notification-destinations` | administrar |
| `PATCH /tenants/{slug}/notification-destinations/{id}` | administrar |
| `DELETE /tenants/{slug}/notification-destinations/{id}` | administrar |

```json
{ "channel": "sms", "address": "82 99999-0000", "label": "Recepção" }
```

`channel` é `email`, `sms` ou `whatsapp`; o endereço é normalizado (e-mail em
minúsculas, telefone em E.164). O `PATCH` só muda `label` e `active`; para trocar
o endereço, remova e adicione outro. Erros: `destination.taken` (409),
`destination.notFound` (404).

### Lembretes

| Rota | Acesso |
| --- | --- |
| `GET /tenants/{slug}/reminder-rules` | operar |
| `POST /tenants/{slug}/reminder-rules` | administrar |
| `PATCH /tenants/{slug}/reminder-rules/{id}` | administrar |
| `DELETE /tenants/{slug}/reminder-rules/{id}` | administrar |

`{ "offsetMinutes": 1440, "active": true }`, de 60 (uma hora) a 10080 (sete
dias) antes. No máximo 3 ativos (`reminder.tooMany`, 422); dois com o mesmo
intervalo, não (`reminder.taken`, 409).

### Canais do cliente

`GET` (operar) e `PUT` (administrar) em
`/tenants/{slug}/notification-settings`:

```json
{ "clientChannelPriority": ["whatsapp", "sms", "email"] }
```

A ordem em que os canais são tentados para o cliente. O primeiro para o qual o
cliente tem contato é usado; sem nenhum, o aviso é registrado como pulado.

### Modelos de mensagem

Textos das mensagens aos clientes, por tipo e idioma. Todas as rotas exigem
**administrar**.

| Rota | O que faz |
| --- | --- |
| `GET /tenants/{slug}/notification-templates` | Lista cada tipo e idioma, com `source`: `ai`, `manual` ou `default`. |
| `POST /tenants/{slug}/notification-templates/regenerate` | Gera de novo pelo tom de voz; os escritos à mão ficam. `200`. |
| `PUT /tenants/{slug}/notification-templates/{kind}/{locale}` | `{ body }` (até 600 caracteres), escrito à mão. |
| `DELETE /tenants/{slug}/notification-templates/{kind}/{locale}` | Volta ao texto padrão do sistema. |

`kind`: `booking_confirmed`, `booking_rescheduled`, `booking_cancelled`,
`booking_reminder`, `booking_quote_requested`, `booking_quote_sent`,
`booking_quote_declined`, `booking_quote_expired`. Erros de variáveis:
`template.missingVariables`, `template.unexpectedVariables` (422).

## 13. Painel

### `GET /tenants/{slug}/dashboard/summary` (operar)

Números de um dia: agendamentos, cancelamentos, encomendas a entregar, orçamentos
pendentes, ocupação e janelas livres por recurso.

| Query | Regra |
| --- | --- |
| `date` | `YYYY-MM-DD`; padrão: hoje no fuso do estabelecimento. |
| `narrative` | `true` (padrão) inclui um texto curto gerado sobre os números; `false` responde só com os números, sem esperar a IA. |

Os números são sempre calculados pela API. `narrative` pode vir `null` quando a
IA não está configurada ou falhou.

## 14. Página pública

Rotas **públicas**, sem token, para quem ainda não entrou. Estabelecimento
inexistente ou com `publicPageEnabled: false` responde `404`
(`tenant.notFound`).

| Rota | O que devolve |
| --- | --- |
| `GET /public/tenants/{slug}` | `PublicPageResponse`: dados públicos do estabelecimento e os serviços ativos, em ordem de categoria. Sem ids internos do estabelecimento. |
| `GET /public/tenants/{slug}/availability` | Igual a `GET .../availability`, com as regras de cliente. |
| `GET /public/tenants/{slug}/order-dates` | Igual a `GET .../order-dates`, com as regras de cliente. |

Para agendar, o visitante entra (seção 2) e usa `POST
/tenants/{slug}/bookings`.

## 15. Saúde

### `GET /health` (pública)

Responde `200` quando a API e o banco estão de pé, e `503` quando o banco não
responde. Serve para verificação de vida no deploy.

## 16. Fluxos de ponta a ponta

### Abrir um estabelecimento

1. `POST /auth/sign-up` (ou login por telefone) e `PATCH /me` se
   `profileComplete` for `false`.
2. `POST /tenants` com `name`, `slug`, `timezone`, `currency`, `defaultLocale`.
3. `PUT /tenants/{slug}/business-hours` com a semana.
4. `POST /tenants/{slug}/resources` para cada profissional ou sala.
5. `POST /tenants/{slug}/services` com os `resourceIds`.
6. Divulgue `/b/{slug}`.

### Cliente agenda um horário

1. `GET /public/tenants/{slug}` para escolher o serviço.
2. `GET /public/tenants/{slug}/availability?serviceId=…&date=…` para escolher o
   horário.
3. Entra (`/auth/phone/start` e `/auth/phone/verify`).
4. `POST /tenants/{slug}/bookings` com `serviceId`, `resourceId` e `startsAt`.
   Em `409 booking.slotUnavailable`, volte ao passo 2.

### Encomenda sob orçamento

1. Cliente: `GET .../order-dates` e `POST .../bookings`; nasce
   `quote_requested`.
2. Equipe: `GET .../bookings?status=quote_requested` e `POST
   .../bookings/{id}/quote` com o preço.
3. Cliente: `POST .../bookings/{id}/quote/accept`; vira `confirmed`. Sem
   resposta até o vencimento, vira `expired`.

### Renovar a sessão

Antes de `expiresIn` acabar, ou ao receber `401` numa rota protegida, chame
`POST /auth/refresh` com o refresh token guardado e substitua os dois tokens.
Se o refresh também der `401`, a pessoa precisa entrar de novo.
