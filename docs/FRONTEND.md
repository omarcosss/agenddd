# agenddd: documentação do frontend

Guia para entender, e para **reconstruir do zero**, o app web do agenddd (pasta
`web/`): arquitetura, rotas, fluxos de ponta a ponta, layouts, design system,
componentes, internacionalização e as regras que não aparecem no código à
primeira vista. Foi escrito para que uma pessoa ou uma IA, sem ver o código,
consiga recriar o app com o mesmo comportamento.

A API que ele consome está em [API.md](API.md); os requisitos, em
[REQUISITOS.md](REQUISITOS.md). Se este documento e o código divergirem, vale o
código.

## Sumário

1. [Visão geral](#1-visão-geral)
2. [Stack e convenções](#2-stack-e-convenções)
3. [Estrutura de pastas](#3-estrutura-de-pastas)
4. [Arquitetura](#4-arquitetura)
5. [Sessão, papéis e guardas](#5-sessão-papéis-e-guardas)
6. [Mapa de rotas](#6-mapa-de-rotas)
7. [Layouts](#7-layouts)
8. [Fluxos](#8-fluxos)
9. [Páginas, uma a uma](#9-páginas-uma-a-uma)
10. [Design system](#10-design-system)
11. [Biblioteca de componentes](#11-biblioteca-de-componentes)
12. [Formulários e Server Actions](#12-formulários-e-server-actions)
13. [Internacionalização](#13-internacionalização)
14. [Datas, fusos e dinheiro](#14-datas-fusos-e-dinheiro)
15. [Acessibilidade](#15-acessibilidade)
16. [Testes, qualidade e build](#16-testes-qualidade-e-build)
17. [Receita para reconstruir](#17-receita-para-reconstruir)
18. [Armadilhas conhecidas](#18-armadilhas-conhecidas)

---

## 1. Visão geral

O agenddd é um sistema de agendamento para pequenos negócios de serviço
(clínica, estúdio, doceria). O app web atende **três públicos** com a mesma base
de código:

| Público | Papel | O que faz |
| --- | --- | --- |
| Visitante | nenhum | Vê a landing page; abre a página pública de um negócio e escolhe serviço e horário sem conta. |
| Cliente | `client` | Reserva, vê e altera os próprios agendamentos, responde orçamentos. Vê uma coluna única e estreita, sem menus de gestão. |
| Dono / equipe | `owner`, `staff` | Gerencia o negócio: painel do dia, calendário, agendamentos, orçamentos, recursos, serviços e (só o dono) configurações. Tem barra lateral. |

Dois **modos de serviço** atravessam o app inteiro e mudam o que as telas
mostram:

- **`slot` (horário marcado)**: tem duração e ocupa um recurso (pessoa, sala) num
  intervalo. A disponibilidade devolve horários livres por recurso.
- **`order` (encomenda)**: tem tempo de produção e **hora de retirada**, sem
  duração nem recurso. A disponibilidade devolve dias com horários de retirada e
  capacidade restante.

E dois **tipos de preço**: `fixed` (preço fechado) e `quote` (sob orçamento: o
cliente pede, a equipe responde com preço, o cliente aceita ou recusa).

Idiomas: português do Brasil (padrão) e inglês. Tema claro por padrão, escuro
conforme o sistema operacional.

## 2. Stack e convenções

| Peça | Versão | Papel |
| --- | --- | --- |
| Next.js | 16 (App Router) | Renderização no servidor, rotas, Server Actions. Sem rotas de API: o servidor do Next fala com a API Nest. |
| React | 19 | `useActionState`, `useOptimistic`, `useTransition`, `use client` só onde precisa. |
| TypeScript | 6, `strict`, `noUncheckedIndexedAccess`, `verbatimModuleSyntax` | |
| Tailwind CSS | 4 (`@theme inline`, container queries) + `tailwindcss-react-aria-components` | Estilo por utilitários, variantes `pressed:`, `selected:`, `focused:`, `entering:`, `exiting:`. |
| React Aria Components | 1.22 | Base acessível de botões, campos, selects, calendário, diálogos, abas, disclosure, menus, tooltip. |
| next-intl | 4 | Rotas com prefixo de idioma, mensagens, formatação. |
| Heroicons | 2.2 (outline) | Ícones, sempre pelo componente `Icon` (por nome). |
| `@internationalized/date` | | Só no `Calendar`. |
| Vitest | 4 | Testes do catálogo de mensagens e de `lib/time`. |
| oxlint + prettier | | `pnpm lint`, `pnpm format:check`. |
| Fonte | Geist (UI), Geist Serif (títulos), Geist Mono (códigos), locais em `styles/fonts/` | |

Regras de código que valem em todo o projeto:

- **Módulos ESM**: imports relativos terminam em `.js` na API; no `web` usa-se o
  alias `@/` (= `src/`) e `@api/` (= `../src`, **só para tipos** da API).
- **Servidor por padrão.** Componente de cliente (`'use client'`) só para
  interação: formulários (`ActionForm`), diálogos, calendário, abas, menus,
  accordion, sidebar. Datas, dinheiro e listas são componentes de servidor
  assíncronos (`await getTranslations`, `await getFormatter`).
- **Navegação sempre por `@/i18n/navigation`** (`Link`, `redirect`, `useRouter`,
  `usePathname`), nunca `next/link` ou `next/navigation` para rotas do app.
  `notFound` vem de `next/navigation`.
- **Um export não-componente de um módulo `'use client'` vira "client
  reference" no servidor.** Constantes e funções compartilhadas entre servidor e
  cliente vivem em módulos simples (ex.: `lib/sidebar.ts`, `components/ui/styles.ts`,
  `lib/form-state.ts`).
- `cx(...)` só junta classes; **não resolve conflitos** do Tailwind. Não passe
  `className` que contradiga a base.
- Cores: só os tokens do design system existem (`--color-*: initial` zera a
  paleta padrão do Tailwind). Nada de `bg-gray-100`, `text-red-500`.
- Comentários explicam o *porquê*; docstrings curtas em componentes.
- Variável de ambiente: apenas `API_URL` (padrão `http://localhost:3001`), lida
  no servidor, nunca enviada ao navegador. A API precisa aceitar `WEB_ORIGIN`
  nas escritas.

Scripts (`web/package.json`): `dev` (porta 3000), `build`, `start`, `lint`,
`typecheck` (`next typegen && tsc --noEmit`), `format`, `format:check`, `test`,
`check` (tudo).

## 3. Estrutura de pastas

```text
web/
├── public/brand/                 # logo, ícone, ícone branco, "feito por"
├── src/
│   ├── proxy.ts                  # middleware: idioma + renovação de sessão
│   ├── i18n/                     # routing, request, navigation
│   ├── messages/                 # pt-BR.json, en.json, messages.spec.ts
│   ├── styles/                   # tokens.css, globals.css, fonts.ts, fonts/
│   ├── lib/
│   │   ├── api/                  # client.ts, index.ts (api.*), loaders.ts, types.ts
│   │   ├── auth/                 # cookies, session, staff, profile, pending-phone
│   │   ├── booking/              # pending-booking (cookies), closed-days
│   │   ├── form-state.ts, forms.ts, public-url.ts, sidebar.ts, time.ts
│   ├── components/
│   │   ├── ui/                   # Button, Badge, Alert, Avatar, Icon, Calendar, Accordion,
│   │   │                         # ConfirmDialog, FormDialog, BusinessSelect, BookingCard,
│   │   │                         # ServiceCard, ShareLink, Layout (Card, List, ...), styles.ts, cx.ts
│   │   ├── form/                 # ActionForm, Field (+ Select, Checkbox, ChoiceGroup, TimeSlots), CodeField
│   │   ├── layout/               # SiteHeader, SidebarShell, TenantNav, NavLinks, PageHeader,
│   │   │                         # Section, Breadcrumbs, AccountMenu, AccountDialog, LocaleSwitcher, LanguageSelect
│   │   ├── schedule/             # WeeklyHoursFields, ExceptionsSection
│   │   ├── feedback/             # EmptyState, ErrorState, LoadingState
│   │   └── DateTime, Money, TimeRange
│   └── app/
│       ├── icon.svg
│       └── [locale]/
│           ├── layout.tsx, page.tsx, loading.tsx, error.tsx, not-found.tsx, [...rest]/page.tsx
│           ├── _landing/         # Landing, HeroPreview, examples
│           ├── (auth)/           # sign-in, sign-in/email, sign-in/code, sign-up, complete-profile, link-phone
│           ├── account/actions.ts
│           ├── tenants/          # new/page.tsx, TenantFields.tsx, actions.ts
│           ├── b/[tenantSlug]/   # página pública: page, confirm/, Steps, actions, data
│           └── t/[tenantSlug]/   # espaço do negócio (ver §6)
```

## 4. Arquitetura

### 4.1 Camadas

```text
Navegador ──HTML/RSC──▶ Next (servidor) ──fetch JSON──▶ API Nest (porta 3001)
   ▲  cookies HttpOnly       │  lib/api/client.ts
   └──── Server Actions ─────┘  (único ponto que fala com a API)
```

O navegador **nunca** fala com a API e nunca vê o token. Toda leitura acontece
em componentes de servidor; toda escrita, em Server Actions.

### 4.2 Cliente HTTP (`lib/api/client.ts`)

`apiRequest<T>(path, { method, body, query, authenticated })`:

- Só roda no servidor (`import 'server-only'`).
- Envia `x-lang: <locale da página>` (a API devolve erros e textos traduzidos),
  `authorization: Bearer <cookie agenddd_access>` e repassa `x-forwarded-for`.
- `authenticated: false` para rotas públicas (`/auth/*`, `/public/*`).
- Sem cookie de acesso, ou resposta `401`, redireciona para `/sign-in`.
- Falha de rede → `ApiError(503, 'api.unavailable')`.
- Resposta `204` → `undefined`. Erro HTTP → `ApiError(status, code, message,
  fieldErrors[])`, onde `message` já vem no idioma do usuário e `fieldErrors` é
  `{ path, message }[]`.
- `fetch` sempre com `cache: 'no-store'`: toda página é renderizada por
  requisição.

`lib/api/index.ts` expõe `api.auth|me|tenants|templates|dashboard|members|
resources|agenda|businessHours|categories|notifications|services|availability|
orderDates|publicPage|bookings`, **uma função tipada por endpoint**. Os tipos
vêm direto do código da API (`@api/modules/*/**.schemas`), reexportados em
`lib/api/types.ts`: se o contrato mudar, o `tsc` do web quebra. Corpos de
`Date` viram `string` ISO (tipo auxiliar `Json<T>`).

`lib/api/loaders.ts`:

- `orNotFound(promise)`: 404 ou 403 da API vira a página `not-found`.
- `getTenant(slug)` e `getMe()` com `React.cache`: uma busca por requisição, não
  importa quantos componentes peçam.

### 4.3 Middleware (`proxy.ts`)

Roda em toda página (exceto `/api`, `/_next`, `/_vercel` e arquivos com
extensão):

1. Se há cookie de renovação e **não há** cookie de acesso, troca o refresh token
   por um par novo em `POST /auth/refresh`. Os refresh tokens são de uso único,
   então requisições simultâneas **compartilham** uma única renovação (mapa em
   memória, janela de 20 s). Se a renovação falha, apaga os cookies.
2. Os novos cookies valem para a requisição atual (`request.cookies.set`) e são
   gravados no navegador (`response.cookies.set`).
3. Delega a resolução do idioma ao `next-intl` (`createMiddleware(routing)`).

### 4.4 Estado vive na URL e em cookies

Não há store global nem biblioteca de estado. Cada passo de um fluxo é uma URL
(`?serviceId=…&date=…`), então qualquer tela pode ser linkada e recarregada.
O que precisa sobreviver entre telas sem expor na URL vai em cookie HttpOnly:

| Cookie | Conteúdo | Vida |
| --- | --- | --- |
| `agenddd_access` | JWT de acesso | `expiresIn − 30 s` |
| `agenddd_refresh` | refresh token (uso único) | 30 dias |
| `agenddd_pending_phone` | `{phone, mode: 'signin'\|'link', resendAt}` | 10 min |
| `agenddd_pending_booking` | `{slug, serviceId, resourceId?, startsAt, clientNotes?}` | 30 min |
| `agenddd_return_to` | caminho interno para onde voltar após entrar (só começa com `/`, nunca `//`) | 30 min |
| `ag-sidebar` | `collapsed` \| `open` (lido pelo servidor; gravado por `document.cookie`) | 1 ano |

Todos `HttpOnly`, `SameSite=Lax`, `Secure` em produção, exceto `ag-sidebar`
(gravado pelo navegador).

### 4.5 Streaming

`loading.tsx` (spinner anunciado) cobre transições de rota. No painel do dia, os
números renderizam de imediato e o **texto narrativo** (gerado por IA) entra
depois via `<Suspense>`: ver §9.9.

## 5. Sessão, papéis e guardas

- `isSignedIn()`: há cookie de acesso? (a API decide se ainda vale).
- `startSession(tokens)` / `endSession()`: gravam e apagam os cookies (só em
  Server Actions).
- **Papéis** (`Role`): `owner`, `staff`, `client`; `tenant.role` é `null` para
  visitante. `isStaff(role)` = `owner` ou `staff`.
- `requireCompleteProfile()`: se `user.profileComplete` é falso, redireciona para
  `/complete-profile`. Chamado pelo layout de `t/[tenantSlug]` e pela home.
- `requireStaff(slug)`: carrega o tenant; **cliente que abre página de gestão é
  redirecionado para `/t/<slug>`** (não vê erro). Usado em todas as páginas de
  gestão.
- Configurações (`/settings`): só o **dono** vê os blocos de configuração geral,
  página pública, horário e notificações; a equipe vê apenas a tabela de membros.
  O link "Configurações" na navegação só aparece para o dono.
- Qualquer 403/404 da API numa página cai em `not-found` via `orNotFound`.

## 6. Mapa de rotas

Todas sob `/<locale>/` (`pt-BR` ou `en`; prefixo sempre presente: `localePrefix:
'always'`). `[...rest]` chama `notFound()` para qualquer caminho desconhecido.

| Rota | Quem | Descrição |
| --- | --- | --- |
| `/` | todos | Deslogado: landing. Logado: redireciona para o primeiro negócio (staff primeiro, depois por nome); sem negócios, tela "abrir/criar". |
| `/sign-in` | visitante | Entrar por telefone (passo 1). |
| `/sign-in/code` | visitante/logado | Código SMS (passo 2). Exige cookie de telefone pendente. |
| `/sign-in/email` | visitante | Entrar por e-mail e senha. |
| `/sign-up` | visitante | Criar conta por e-mail. |
| `/complete-profile` | logado | Nome e data de nascimento (uma vez). |
| `/link-phone` | logado | Oferece adicionar um telefone (pode pular). |
| `/tenants/new` | logado | Criar estabelecimento. |
| `/b/[slug]` | todos | Página pública: escolher serviço, dia e horário. |
| `/b/[slug]/confirm` | todos | Último passo: resumo e confirmar. |
| `/t/[slug]` | membros | Staff: visão geral. Cliente: "Meus agendamentos". |
| `/t/[slug]/calendar` | staff | Calendário semanal/diário. |
| `/t/[slug]/bookings` | staff | Lista (próximos / todos). |
| `/t/[slug]/bookings/new` | staff (cliente é redirecionado à página pública) | Novo agendamento. |
| `/t/[slug]/bookings/[id]` | membros | Detalhe, reagendar, cancelar, responder orçamento. |
| `/t/[slug]/quotes` | staff | Orçamentos pendentes. |
| `/t/[slug]/resources` | staff | Lista e criação de recursos. |
| `/t/[slug]/resources/[id]` | staff | Editar recurso, horário, exceções, excluir. |
| `/t/[slug]/services` | staff | Lista por categoria; criação de serviço em modal. |
| `/t/[slug]/services/[id]` | staff | Editar/excluir serviço. |
| `/t/[slug]/services/categories` | staff | Categorias: criar, renomear, ordenar, remover. |
| `/t/[slug]/settings` | staff (blocos do dono) | Página pública, geral (4 seções), membros. |
| `/t/[slug]/settings/hours` | dono | Horário do estabelecimento e exceções. |
| `/t/[slug]/settings/notifications` | dono | Destinos, ordem de canais, lembretes. |

Metadados: título `"<página> · agenddd"` (template no layout raiz); a landing e a
página pública definem `description`.

## 7. Layouts

### 7.1 Casca do documento (`[locale]/layout.tsx`)

```text
<html lang=locale class="geist geist-serif geist-mono">
  <body>
    <NextIntlClientProvider>
      <a href="#main"> Ir para o conteúdo </a>      ← skip link, aparece no foco
      <SidebarProvider initialCollapsed={cookie}>
        <SiteHeader/>                               ← sticky, 64px, fundo branco
        <main id="main" tabindex=-1                 ← max-w 480 (1920px), px-10, pb-20
              class="mx-auto flex flex-col gap-8">  ← mobile: px-4 pt-4 pb-16
          {children}
```

Valida o locale (`notFound()` se não suportado) e chama `setRequestLocale`.

### 7.2 Cabeçalho (`SiteHeader`)

Sticky, `z-20`, fundo `page`, **sem linha inferior** (cabeçalho, barra lateral e
conteúdo formam uma só superfície). Altura 64px, `px-10` (`px-4` no mobile).

```text
┌────────────────────────────────────────────────────────────────────┐
│ [logo agenddd] [▯ toggle]                       [Entrar] [Criar conta] [PT|EN] │  deslogado
│ [logo agenddd] [▯ toggle]                                       (AV)           │  logado
└────────────────────────────────────────────────────────────────────┘
```

- Logo: `agenddd-logo.svg` (26px de altura); abaixo de `sm`, só o ícone
  (`agenddd-icon.svg`, 28px). Link para `/`.
- `SidebarToggle` à direita do logo: invisível por padrão; **só aparece em telas
  `≥ lg` (64rem) quando há uma barra lateral na página** (regra em
  `globals.css`: `body:has([data-sidebar-shell]) [data-sidebar-toggle]`).
- Deslogado: botão "Entrar" (ghost; some abaixo de 360px) e "Criar conta"
  (secondary), mais o `LocaleSwitcher`.
- Logado: avatar (iniciais) que abre o diálogo de conta. O idioma muda dentro da
  conta, não no cabeçalho.
- O cabeçalho **desaparece** nas telas de identificação (`body:has([data-auth-shell])
  > header { display: none }`).

### 7.3 Layout de identificação (`(auth)/layout.tsx`)

Tela cheia (`fixed inset-0 z-30`), duas colunas (`grid-cols-2`, uma coluna
abaixo de `lg`):

```text
┌───────────────────────────┬────────────────────────────┐
│ painel vermelho (brand)   │  [logo 44px]               │
│ cantos direitos 28px      │                            │
│ margem vertical 5vh,      │   título serif             │
│ altura 90vh               │   formulário (max 400px)   │
│ ícone branco gigante      │                            │
│ (só ≥ lg, aria-hidden)    │                            │
└───────────────────────────┴────────────────────────────┘
```

Coluna do formulário: `pt-[12vh]`, formulário `mt-[10vh]`; no mobile alinha à
esquerda com `px-6 pt-10`.

### 7.4 Espaço do negócio (`t/[tenantSlug]/layout.tsx`)

Resolve o tenant, exige perfil completo e escolhe a forma pelo papel:

**Equipe (owner/staff), `≥ lg`**: barra lateral + conteúdo.

```text
┌─ header ────────────────────────────────────────────────────┐
├──────────────┬──────────────────────────────────────────────┤
│ [Av] Negócio▾│  conteúdo  (max-w 1120px, centralizado)      │
│ Função       │  @container  (container queries por seção)   │
│ ─────────    │                                              │
│ ▦ Visão geral│                                              │
│ ▤ Calendário │                                              │
│ ☰ Agendam.   │                                              │
│ + Novo agend.│                                              │
│ ▤ Orçamentos │                                              │
│ ⚇ Recursos   │                                              │
│ ◇ Serviços   │                                              │
│ ⚙ Configur.  │  (só dono)                                   │
└──────────────┴──────────────────────────────────────────────┘
  232px  gap 40px     (grid: 232px | minmax(0,1fr))
```

- **Recolhível**: `data-collapsed=true` → coluna de **44px** (só ícones), com
  transição de 200ms em `grid-template-columns` (a página ao lado acompanha).
  Respeita `prefers-reduced-motion`. Estado em cookie `ag-sidebar`, lido pelo
  servidor (primeira pintura já correta); atalho de teclado **`[`** (ignorado em
  campos de texto e sem modificadores). O toggle fica no cabeçalho, ao lado do
  logo, com tooltip (500 ms de hover ou foco de teclado).
- No modo trilho, cada ícone ganha um tooltip (`RailTip`) à direita; rótulos e
  textos colapsam com `max-width/margin/opacity`.
- `aside` é `sticky top-0`.
- **Abaixo de `lg`** a barra lateral vira linha de abas rolável (sem colapso):
  `BusinessSelect` em cima, `TenantNav` com `flex-row`, `overflow-x-auto`.
- `BusinessSelect`: botão com avatar + nome + função; menu (React Aria `Menu`)
  lista os negócios do usuário (✓ no atual) e, para quem gerencia, "Novo
  estabelecimento".

**Cliente**: uma única coluna `max-w-[720px]` centralizada, sem barra lateral.
Com mais de um negócio, `BusinessSelect` (sem "criar"); com um só, avatar + nome.

### 7.5 Cabeçalho de página (`PageHeader`) e seções (`Section`)

`PageHeader({ title, description?, eyebrow?, actions? })`: `<h1>` em Geist Serif
`display-md` (28/34px no mobile); `eyebrow` acima (migalhas, botão voltar, passos);
`actions` à direita, quebrando linha quando falta espaço.

`Section({ title, description?, actions?, variant: 'card'|'plain', danger?, id? })`:
`<section>` rotulada por um `<h2>` serif `display-sm`. `card` = borda `line`,
raio 20px, padding 24px (20px no mobile); `plain` = sem moldura, para seções que
contêm cartões. `danger` pinta o título de vermelho.

### 7.6 Migalhas (`Breadcrumbs`)

React Aria `Breadcrumbs`. Todos os itens menos o último são links; o último é
`aria-current="page"`. Padrão por tela: `Visão geral › <seção> › <item>`
(`Visão geral` vira `Meus agendamentos` para cliente).

### 7.7 Conta (`AccountDialog`)

Modal (React Aria `ModalOverlay`+`Modal`+`Dialog`) aberto pelo avatar, até 880×680px,
com **abas laterais** (linha de abas no mobile): Perfil, Preferências, Estabelecimentos,
Sobre. Rodapé: "Sair" (vermelho). Fecha sozinho ao mudar de rota (compara o
`pathname` em que foi aberto).

### 7.8 Modais

- `FormDialog`: botão que abre um modal com um formulário (`md` 520px, `lg`
  960px). Aceita `defaultOpen`. O conteúdo só é renderizado enquanto aberto.
- `ConfirmDialog`: `alertdialog` 440px com ícone de aviso, título, corpo e
  "Voltar" + ação. Escape e "Voltar" não executam.
- Animações: `ag-fade` (150ms) no fundo, `ag-rise` (200ms, sobe 8px e escala 0,98)
  no painel. Fundo `overlay`.

### 7.9 Padrões de lista e grade

- Linhas de lista: `ul.divide-y divide-line` dentro de um cartão `bg-card`,
  `li` com `flex items-center gap-4 py-4` (quebra no mobile).
- Cartão clicável (`BookingCard`, `ServiceCard`): `bg-card`, hover `card-hover`,
  seta à direita.
- Tabela (`tableStyles`): só divisores de linha, cabeçalho em `caption`.
- Duas colunas "calendário + horários": `grid-cols-[minmax(0,380px)_minmax(0,1fr)]`,
  uma coluna abaixo de 860px (via container query `@max-[860px]` dentro do
  espaço do negócio, media query `max-[860px]` na página pública).

## 8. Fluxos

### 8.1 Entrar (telefone, e-mail, criar conta, completar perfil)

```text
/sign-in ──(telefone)──▶ startPhoneAction ──▶ cookie pending_phone ──▶ /sign-in/code
   │                                                                     │ verifyCodeAction
   │                                                                     ▼
   ├─ "usar e-mail" ─▶ /sign-in/email ──signInAction──────────────▶ startSession ─▶ afterSignIn
   └─ (aba) ─▶ /sign-up ──signUpAction──(name,email,password,locale)─▶ startSession ─▶ afterSignIn
```

`afterSignIn(user)` decide o destino, **nesta ordem**:

1. `!user.profileComplete` → `/complete-profile`.
2. Há `agenddd_return_to` → vai para ele (e o apaga).
3. Sem telefone → `/link-phone`; com telefone → `/` (que redireciona ao negócio).

Detalhes por tela:

- **`/sign-in`** (`AuthHeader` com "Voltar" para `/`): campo de telefone com ícone,
  dica de formato, botão "Enviar código" (lg, largura total). Abaixo, "ou" e link
  "Usar e-mail". O número é enviado como digitado; a API normaliza para E.164.
- **`/sign-in/code`**: exige o cookie de telefone pendente (senão volta a
  `/sign-in`). Descrição "Enviamos um código para ••••1234" (`maskPhone`: só
  os 4 últimos dígitos). `CodeField` de **6 caixas**. `ResendCode`: botão
  desabilitado com contagem regressiva até `resendAt` (a API impõe a mesma
  espera). Voltar leva a `/sign-in` ou, no modo `link`, a `/link-phone`.
- **`/sign-in/email` e `/sign-up`**: `AuthTabs` (trilho cinza, aba ativa branca)
  alterna entre "Entrar" e "Criar conta". Sign-up pede nome (mín. 2), e-mail,
  senha (mín. 8) e envia o idioma atual como `locale` do usuário.
- **`/complete-profile`**: nome e data de nascimento (`max` = hoje), "Continuar".
  Se o perfil já está completo, redireciona para `/`.
- **`/link-phone`**: mesmo `PhoneForm` em modo `link` (a sessão continua; ao
  confirmar o código o número é adicionado à conta). Link "Pular".
- Senhas nunca são aparadas (`trim`) e nunca voltam no estado do formulário.
- Contas por telefone podem não ter e-mail; contas por e-mail são convidadas, a
  cada entrada, a adicionar telefone (e podem pular).

### 8.2 Reserva pública (visitante ou cliente)

Três passos, todos na URL, com o indicador `Steps` (Serviço › Horário ›
Confirmar; círculos numerados, concluídos com ✓).

```text
/b/<slug>                       passo 1: lista de serviços (por categoria)
  ?serviceId=…&date=…           passo 2: calendário + horários do dia
      │ chooseTimeAction (grava cookie pending_booking)
      ▼
/b/<slug>/confirm               passo 3: resumo + "Confirmar"
      │ confirmBookingAction
      ├─ não logado ───▶ grava return_to=/b/<slug>/confirm?autoConfirm=1 ─▶ /sign-in
      ├─ perfil incompleto ─▶ mesmo return_to ─▶ /complete-profile
      └─ pronto ──▶ api.bookings.create ─▶ limpa cookie ─▶ /t/<slug>/bookings/<id>
```

- **Passo 1**: `PageHeader` (nome e descrição do negócio; migalhas se o visitante
  já é membro). Serviços agrupados por categoria (cabeçalho em caixa-alta só se
  há mais de um grupo; sem categoria = "Outros"). Cada `ServiceCard` é um link com
  `?serviceId&date`. Sem serviços ativos: `EmptyState`. Página desligada ou slug
  inexistente: `not-found`.
- **Passo 2**: o serviço escolhido aparece num cartão marcado (✓, fundo
  `brand-soft`) com "Trocar serviço". Abaixo, `Calendar` + seção de horários.
  `date` é validada: entre hoje e hoje + `maxBookingAdvanceDays`, no fuso do
  negócio; senão, hoje. Em serviços `slot`, os dias sem nenhum horário livre
  ficam **desabilitados e riscados** (`closedDays`: consulta a disponibilidade em
  blocos de 31 dias). Serviço `quote` mostra um alerta "pedido de orçamento".
  - `slot` → `SlotPicker`: um grupo de horários por recurso, em acordeão; com
    mais de 8 horários, divididos em manhã/tarde/noite. Valor do rádio:
    `<resourceId>|<startsAt>`.
  - `order` → `OrderPicker`: 14 dias de horários de retirada, um acordeão por
    dia, "(N restantes)" quando há capacidade diária; dias lotados aparecem como
    texto sem horários. Valor: `|<startsAt>` (sem recurso).
  - Serviços de encomenda ou orçamento mostram o campo "Observações" (`clientNotes`,
    até 1000 caracteres) antes do botão "Continuar".
- **Passo 3**: resumo (serviço, quando/retirada, com quem, observações). O
  horário é **revalidado** na API: se foi tomado, mostra alerta e esconde o botão
  (link "Trocar horário"). O botão é igual para todos ("Confirmar", ou "Pedir
  orçamento" para `quote`); texto de apoio diz "Reservando como <nome>" ou
  "identifique-se". Voltando do login com `?autoConfirm=1`, `AutoConfirm` reserva
  sozinho ao abrir e vai ao resumo; se falhar, mostra a tela de confirmação.
- Sem cookie de reserva pendente, `/confirm` volta ao passo 1.

### 8.3 Cliente: meus agendamentos

`/t/<slug>` para cliente (`ClientHome`):

1. Cabeçalho "Meus agendamentos" + botão "Novo agendamento" (→ `/b/<slug>`) se a
   página pública está ligada e já há agendamentos.
2. Aviso neutro se o negócio não aceita reservas online.
3. **Próximo agendamento**: cartão destacado com `DateTile` grande, serviço,
   data, horário, recurso e "Detalhes".
4. **Pedidos de orçamento**: cartões, orçamento enviado primeiro, com a frase
   "Aguardando sua resposta".
5. **Próximos** (os confirmados futuros restantes).
6. **Histórico** num `<details>` recolhido (até 10 itens, mais recentes primeiro).

### 8.4 Equipe: visão geral e agendar para alguém

- `/t/<slug>`: saudação por período do dia no fuso do negócio ("Bom dia, Ana"),
  botão compartilhar (se a página pública está ligada) e "Novo agendamento";
  **Próximos** (5 confirmados, "Agendamentos →" para a lista completa); **painel
  do dia** (§9.9).
- `/bookings/new` (equipe): 1) escolher serviço, 2) dia + horários, com
  `BookingExtras` — observações e **"Cliente"** (`ClientField`: ComboBox dos
  membros, buscável por nome, telefone ou e-mail; vazio = para quem está
  agendando). A última opção da lista cadastra um cliente por nome e telefone
  num diálogo (`POST /clients`) e já o seleciona; se o número já tinha conta,
  um aviso mostra o nome dela. A equipe vê o calendário **sem limite superior** e fecha dias por
  até 90 dias. Ao salvar, vai ao detalhe. Cliente que cai aqui é enviado à
  página pública (ou à home se ela está desligada).

### 8.5 Detalhe, reagendar e cancelar

`/t/<slug>/bookings/<id>` (qualquer membro que seja dono do agendamento ou staff):

- Cartão com `DateTile`, selos de situação e modo, data/hora (no **fuso do
  agendamento**), lista de campos (serviço, recurso, cliente [staff], preço,
  validade do orçamento, cancelado em, observações do cliente, observações internas
  [staff], mensagem do orçamento).
- **Reagendar** (só `confirmed` e no futuro): `FormDialog` grande com calendário e
  o seletor (slot do mesmo recurso, ou pickup de encomenda). Abre sozinho quando a
  URL traz `?date=`. Cliente respeita o limite de antecedência.
- **Cancelar** (confirmado futuro) ou **Retirar pedido** (orçamento pendente):
  botão danger com `ConfirmDialog`.
- **Cliente com orçamento enviado e não expirado**: seção "Responder" com
  "Aceitar" e "Recusar" (confirmação).
- **Staff com orçamento pendente**: seção com o `QuoteForm` (§8.6).
- Migalhas: staff `Visão geral › Agendamentos › serviço`; cliente `Meus
  agendamentos › serviço`.

### 8.6 Orçamentos

```text
cliente pede ─▶ status quote_requested ─▶ staff: QuoteForm (preço, mensagem,
                                          novo horário?, validade) ─▶ quote_sent
quote_sent ─▶ cliente aceita ─▶ confirmed     ─▶ cliente recusa ─▶ declined
quote_requested ─▶ staff recusa (com motivo) ─▶ declined
quote_sent ─▶ passou a validade ─▶ expired
```

`/quotes` (staff) lista primeiro os pedidos sem resposta, depois os enviados;
cada um é um cartão com selo, título "serviço — cliente", data, observações do
cliente e o `QuoteForm`: **preço** (obrigatório, em unidades da moeda, convertido
em centavos), **mensagem**, **novo horário** (`datetime-local` interpretado no
fuso do agendamento) e **validade em dias** (1 a 90). Pedido ainda não cotado
também pode ser recusado, com motivo e confirmação.

### 8.7 Criar estabelecimento

`/tenants/new` (coluna 720px, botão "Voltar"): `slug` (min. 3, padrão
`[a-z0-9]+(-[a-z0-9]+)*`, com dica no tooltip) e os grupos de campos de
`TenantFields`: básico (nome, fuso, moeda, idioma padrão), regras (intervalo dos
horários, antecedência mínima e máxima), encomendas (capacidade diária,
validade de orçamento) e mensagens (tom de voz, descrição do negócio, mensagens
personalizadas). Ao criar, vai para `/t/<slug>`. Fuso: select com todos os
fusos `Intl.supportedValuesOf('timeZone')`, padrão `America/Sao_Paulo`. Moeda:
BRL, USD, EUR, GBP, ARS, BOB, CAD, CLP, COP, MXN, PEN, PYG, UYU (mais a atual, se
fora da lista), padrão BRL. Tons: `formal`, `neutro`, `descontraido_direto`,
`descontraido_acolhedor`. Padrões: intervalo 30 min, aviso 60 min, antecedência 90
dias, validade 7 dias.

### 8.8 Conta

No diálogo (§7.7):

- **Perfil**: e-mail (trocar/adicionar, em modal, exige a senha atual — ou define
  a primeira senha se a conta só tinha telefone), telefone (trocar/adicionar:
  envia código e leva a `/sign-in/code` em modo `link`, voltando depois à página
  de origem via `return_to`), nome, data de nascimento, idioma preferido e fuso.
- **Preferências**: `LanguageSelect`; trocar reabre a página atual no novo idioma,
  preservando a query.
- **Estabelecimentos**: os que você é dono (Gerenciar, Excluir — digitando o nome
  do negócio) e os que você frequenta (Sair, com confirmação). Se a ação ocorre de
  dentro do negócio removido, volta a `/`; senão, apenas revalida os menus.
- **Sobre**: logo, versão (`package.json`), card "Tutoriais — em breve" e crédito
  ("Feito por", `madeby.svg`).

### 8.9 Gestão do catálogo e da agenda

Cada formulário é uma Server Action; criar → revalida o layout do tenant,
salvar → mensagem "Alterações salvas.", excluir → redireciona para a lista.

- **Recursos**: lista (avatar, nome, tipo, fuso, selo ativo) + formulário de
  criação (nome, tipo, fuso opcional). O detalhe edita nome/tipo/fuso, escolhe
  entre "usar horário do estabelecimento" ou "horário próprio", ativo/inativo;
  mostra horário semanal e exceções; "Excluir recurso" em seção de perigo.
- **Serviços**: agrupados por categoria (na ordem das categorias; sem categoria
  por último). Linha com ícone do modo, nome, modo, duração/produção, preço (com
  "a partir de" se `quote` com referência) e selo. A **criação** é um modal (`FormDialog`
  grande, `closeOnSuccess`) aberto pelo botão "Novo serviço" no cabeçalho da
  página, ao lado de "Categorias"; a edição fica na página do serviço. Os dois usam
  `ServiceFields`, com campos que **só aparecem conforme o modo** (§11.6) e
  **dicas assíncronas** (§11.7).
- **Categorias**: um formulário inline por categoria (nome + ativa + Salvar), setas
  subir/descer (envia a ordem inteira) e remover (serviços ficam sem categoria).
- **Horário do estabelecimento** e **exceções**: ver §11.8.
- **Notificações**: destinos (e-mail/SMS/WhatsApp, rótulo, ativar/desativar,
  remover), **ordem de canais** (3 selects `channel-0..2`; o primeiro é
  obrigatório), **lembretes** (em horas antes do agendamento, 1 a 168, passo 0,5,
  convertidos em minutos).

### 8.10 Configurações do dono

`/settings` (ordem): atalhos para horário e notificações (cartões); **página
pública** (interruptor liga/desliga otimista + `ShareLink` do endereço);
**Geral** (acordeão de 4 seções, cada uma com seu próprio Salvar: Básico, Regras
de agendamento, Encomendas e orçamentos, Mensagens — esta também mostra os
modelos de mensagem); **Membros** (tabela, remover com confirmação, "Adicionar
membro" em modal com e-mail e papel; fecha ao salvar).

Modelos de mensagem (`MessageTemplates`): 8 tipos (confirmado, reagendado,
cancelado, lembrete, orçamento pedido/enviado/recusado/expirado) × 2 idiomas, cada
um num formulário com origem (`default`, `ai`, `manual`), variáveis obrigatórias
e opcionais na dica (`{cliente}`, `{servico}`, `{data}`, `{hora}`, `{recurso}`,
`{preco}`, `{validade}`), "Usar o padrão" (reset) e "Gerar de novo" (IA). Aviso
quando "mensagens personalizadas" está desligado.

## 9. Páginas, uma a uma

### 9.1 Landing (`/` deslogado)

Componente de servidor `Landing`, coluna `max-w-6xl`, `gap-24` (`gap-16` mobile).
Seções, em ordem:

1. **Hero**: grade `1fr | 480px`; ícone 56px, `<h1>` serif `display-xl`, lead,
   botões "Criar conta" (lg, seta) e "Entrar" (secondary), dica para clientes; à
   direita `HeroPreview` (visual inerte do painel do dia com uma reserva chegando).
2. **Público** (`#audience`): dois cartões (horário marcado / encomenda), cada um
   com ícone, texto e um serviço de exemplo (`examples.ts`, por idioma).
3. **Como funciona** (`#how-it-works`): 3 passos numerados.
4. **Recursos** (`#features`): grade 3 colunas com 6 itens (painel, equipe,
   horários, orçamentos, notificações, página de reservas).
5. **Cliente**: faixa com link para entrar.
6. **Fechamento**: bloco `brand-soft`, título serif e botão "Criar conta".

### 9.2 Home sem negócios (`/` logado, sem memberships)

`PageHeader` + botão "Criar estabelecimento", `EmptyState` e um formulário inline
"Abrir um estabelecimento" por endereço (slug), que leva a `/t/<slug>`.

### 9.3 Calendário (`/t/<slug>/calendar`)

Estado todo na URL: `?date=YYYY-MM-DD&view=day|week&resource=<id>&booking=<id>`.

```text
┌─ cartão ─────────────────────────────────────────────────────────────┐
│ [DateTile] 16 – 22 nov 2026 · 8 agendamentos   [◀ Hoje ▶] [Semana|Dia]│
│ [Todos][● Ana][● Bia][● Sala]            (se > 1 recurso)             │
├───────────────┬──────────────────────────────────────────────────────┤
│ mini-calendário│  fuso │ SEG 16 │ TER 17 │ … (cabeçalho: link p/ o dia)│
│ ───────────── │ tira de ENCOMENDAS (retiradas, sem duração)          │
│ agenda do dia │ 08:00 ┤▒▒ fechado ▒▒ ┌ evento ┐                       │
│   ou detalhe  │ 09:00 ┤              │ Ana    │   ── linha "agora" ── │
│   do agenda-  │ …                                                    │
│   mento       │                                                      │
└───────────────┴──────────────────────────────────────────────────────┘
legenda: ▭ fechado   ┄ aguardando orçamento (tracejado)
```

- Visão **semana** (segunda a domingo, `weekStart`) ou **dia**. Setas movem 7 ou 1
  dia; "Hoje" volta; mini-calendário (`Calendar bare allowPast`) pula para
  qualquer dia, inclusive passado.
- Mostra agendamentos `confirmed`, `quote_requested` e `quote_sent`;
  cancelados/recusados/expirados ficam ocultos. Filtro por recurso (só aparece
  com mais de um).
- **Cor por recurso**: 6 cores (`cal-1..6`, ciclo pelo índice na lista de
  recursos); sem recurso (encomenda) = neutro. Confirmado: fundo suave + barra
  esquerda de 3px; pendente de orçamento: tracejado com fundo `page`.
- Grade: 64px por hora; eventos posicionados por minutos; **sobrepostos dividem a
  coluna** (`assignLanes`); altura mínima 28px; coluna mínima 128px com rolagem
  horizontal. Horas exibidas: o horário do estabelecimento, ampliado para conter
  todos os agendamentos (mín. 6 h). Horas **fechadas** ficam sombreadas. Linha
  "agora" (brand) quando hoje está visível.
- **Encomendas** (sem duração) ficam numa tira acima da grade, por dia.
- Clicar num evento põe `?booking=<id>` e troca a agenda do dia por `BookingPanel`
  (situação, quando, recurso, serviço, cliente, preço, observações, "Abrir"
  para a página completa, "Fechar"). Tudo são links: a página é renderizada no
  servidor.
- Layout em duas colunas só em container `≥ 960px` (`@[960px]:grid-cols-[320px_…]`).
- Botão "Novo agendamento" leva a `/bookings/new?date=<dia>`.

Limitações: clicar num horário vazio não inicia reserva; a linha "agora" só se
move ao recarregar; os horários usam o relógio do fuso do **estabelecimento**.

### 9.4 Lista de agendamentos (`/bookings`)

Filtros na URL (`BookingFilters`): `period` (próximos, padrão; `today`, `week`,
`past`, `all`, `custom` com `from`/`to`), `status` (confirmado, padrão; `all`
para qualquer), `resource` (só com mais de um profissional) e `client`
(ComboBox por nome, telefone ou e-mail). `past` e `all` vêm do mais recente ao
mais antigo; com 500 resultados, um aviso diz que a lista foi cortada.
`BookingsList` com cliente visível; sem resultado, `EmptyState` com "Limpar
filtros" ou, sem filtro algum, com "Novo agendamento".

### 9.5 Orçamentos, recursos, serviços, categorias

Ver §8.6 e §8.9.

### 9.6 Horário do estabelecimento (`/settings/hours`)

`WeeklyHoursFields` + `ExceptionsSection`; migalhas `Visão geral › Configurações
› Horário`. Recursos que usam o horário do estabelecimento herdam as mudanças.

### 9.7 Notificações (`/settings/notifications`)

Ver §8.9.

### 9.8 Erro, carregando, não encontrado

- `error.tsx` (cliente): `ErrorState` com `role="alert"`, "Algo deu errado" e
  "Tentar novamente" (`reset`).
- `loading.tsx`: spinner brand + "Carregando…" (`role="status"`).
- `not-found.tsx`: ícone de busca, título e texto, botão "Voltar ao início".

### 9.9 Painel do dia (`DaySummary`)

Em `/t/<slug>` (staff): busca `dashboard.summary` com `narrative: false` (rápido);
um `<Suspense>` busca depois a mesma rota **com** narrativa (IA) e mostra um
alerta neutro com ícone de brilho; se falhar ou vier vazio, nada aparece. Cinco
cartões de números (agendamentos, cancelamentos, encomendas a entregar,
orçamentos pendentes, ocupação %) e uma tabela por recurso (avatar, agendamentos,
barra de ocupação, janelas livres em horário local). Erro da API → o painel some,
a página continua.

## 10. Design system

### 10.1 Princípios visuais

- Superfície **branca** (`page`), cartões **cinza claros** (`card`) sem sombra;
  bordas só quando um cartão precisa de moldura (`line`).
- **Um vermelho de marca** (`#fe3c40`) para a ação principal, seleção e o "agora".
- Títulos de página e de seção em **Geist Serif**; todo o resto em **Geist**.
- Raios generosos: 6, 10, 15, 20, 28px. Alvos de toque de **44px** (36px em
  botões `sm`).
- Sentence case; verbo primeiro nos botões; duas ou três palavras.

### 10.2 Tokens (`styles/tokens.css`)

Variáveis `--ag-*`, claras em `:root`, escuras por `prefers-color-scheme: dark`
(salvo `data-theme="light"`) ou forçadas por `data-theme="dark"`.

| Token | Claro | Escuro | Uso |
| --- | --- | --- | --- |
| `page` / `canvas` | `#fff` / `#f7f7f8` | `#0e0e10` | fundo da página |
| `card` / `card-hover` | `#f7f7f8` / `#f0f0f2` | `#17171a` / `#1f1f23` | cartões |
| `field` / `field-hover` | `#fff` / `#f7f7f8` | `#0e0e10` / `#17171a` | campos |
| `surface`, `surface-sunken` | `#fff`, `#f2f2f4` | `#17171a`, `#1f1f23` | selos neutros, faixas |
| `line` / `line-strong` | `#e7e7ea` / `#c9c9cf` | `#2a2a2f` / `#45454d` | bordas |
| `ink` / `ink-muted` / `ink-subtle` | `#17171a` / `#5e5e66` / `#8e8e96` | `#f4f4f5` / `#a1a1aa` / `#6b6b74` | texto |
| `brand` (+ `-hover`, `-pressed`, `-ink`, `-soft`, `-soft-hover`, `on-brand`) | `#fe3c40`, `#ec2d32`, `#d2242a`, `#d11a20`, `#fff0f0`, `#ffe3e3`, `#fff` | `#fe3c40`, `#ff5559`, `#e8353a`, `#ff7a7d`, `#33171a`, `#40191c`, `#fff` | ação, links, seleção |
| `success` / `-soft` | `#0f7a55` / `#e7f6ef` | `#3dd68c` / `#10291f` | confirmado, ativo |
| `warning` / `-soft` | `#995500` / `#fff5e1` | `#f5b544` / `#2d220f` | pedido de orçamento |
| `danger` / `-soft` / `-soft-hover` | `#b3261e` / `#fdecea` / `#fadad6` | `#ff8a80` / `#36191a` / `#45201f` | erro, cancelar |
| `info` / `-soft` | `#1f5fd1` / `#eaf1fe` | `#86aeff` / `#152036` | orçamento enviado, dicas |
| `cal-1..6` + `-soft` | roxo `#5b3fd1`, ciano `#0b7285`, laranja `#b45309`, azul `#1f5fd1`, rosa `#be1d6b`, verde `#2f7d1f` | versões claras | cor por recurso |
| `overlay` | `rgba(14,14,16,.48)` | `rgba(0,0,0,.64)` | fundo dos modais |
| `focus` | = `brand` | = `brand` | foco visível |

Sombras: `sm`, `md`, `lg` (mais fortes no escuro). Em `globals.css`, `@theme
inline` expõe tudo como `--color-*`, `--radius-*`, `--shadow-*`, `--font-*`.

### 10.3 Tipografia

| Classe | Tamanho / linha | Uso |
| --- | --- | --- |
| `text-display-xl` | 56/60, −2% | hero da landing |
| `text-display-lg` | 40/44 | fechamento da landing |
| `text-display-md` | 32/38 | `<h1>` das páginas |
| `text-display-sm` | 24/30 | `<h2>` de seção, modais |
| `text-title-lg` | 20/28 | nome em cartões de destaque |
| `text-title` | 18/26 | subtítulos |
| `text-body-lg` / `text-body` | 18/28 / 16/24 | texto |
| `text-label` | 14/20 | rótulos, dicas, metadados |
| `text-caption` | 12/16 | selos, cabeçalhos de tabela |

`font-serif` só em títulos e números de destaque (`DateTile`). Números sempre
`tabular-nums`; `<time>` e `<data>` já recebem por padrão. Base: 16px/24px,
antialiasing, `text-wrap: balance` em `h1–h3`.

### 10.4 Movimento

Transições curtas (150 ms em cores; 200 ms em alturas e na barra lateral),
`ease-out`. Keyframes `ag-fade` e `ag-rise` para modais e popovers. Sob
`prefers-reduced-motion: reduce` todas as animações caem para 0,01 ms.

### 10.5 Foco

Anel de 2px `focus` (`outline-2 outline-offset-2 outline-focus`) em botões e links
interativos via `focus-visible`; campos usam `ring-1 ring-brand` no `focus-within`.

## 11. Biblioteca de componentes

### 11.1 Primitivos (`components/ui`)

| Componente | API principal | Notas |
| --- | --- | --- |
| `Button` (cliente) | `variant: primary\|secondary\|ghost\|danger`, `size: sm\|md\|lg`, `iconStart/End`, `isPending`, `fullWidth` | Base React Aria. `isPending` troca o ícone por `Spinner`. Alturas 36/44/52px. |
| `IconButton` | `icon`, `label` (nome acessível), `variant`, `size: sm\|md` | Quadrado. |
| `ButtonLink` | mesmos estilos de `Button`, vira `Link` | Via `buttonStyles()`. |
| `buttonStyles`, `iconButtonStyles`, `cardStyles`, `interactiveCardStyles`, `fieldFrameStyles`, `inputStyles`, `authFrameStyles`, `authInputStyles`, `tableStyles`, `noteStyles` (`ui/styles.ts`) | funções/strings de classe | **Sem `'use client'`**: servidor e cliente usam. |
| `Badge` | `tone: neutral\|brand\|success\|warning\|danger\|info`, `dot` | Pílula de 24px. `BOOKING_STATUS_TONES`: confirmed=success, quote_requested=warning, quote_sent=info, cancelled=danger, declined/expired=neutral. `ActiveBadge`. |
| `Alert` | `tone: info\|success\|warning\|danger\|neutral`, `title`, `icon`, `role`, `action` | `role="alert"` só para erros. |
| `Avatar` | `name`, `size: xs\|sm\|md\|lg` (22/32/40/56px) | Iniciais (primeira e última palavra) sobre `brand-soft`; decorativo. |
| `Icon` | `name: IconName`, `size: sm\|md`, `label?` | Mapeia nomes curtos a Heroicons outline. Também `Spinner`. |
| `Layout` | `Card`, `List`, `ListRow`, `ListMain/Title/Meta/Trail/Icon`, `DescriptionList/Item`, `Stat/Stats`, `Subhead`, `Divider` | Blocos de conteúdo de servidor. |
| `Accordion` / `AccordionItem` | `multiple`, `defaultExpanded`, `id`, `title`, `summary`, `highlight`, `dataAttributes` | React Aria `DisclosureGroup`; painel anima a altura (`--disclosure-panel-height`) e **permanece no DOM fechado** (campos continuam enviando com o formulário). |
| `Calendar` | `selected`, `today`, `max`, `allowPast`, `closed[]`, `path`, `query`, `bare`, `label` | Ver §11.5. |
| `FormDialog` | ver §7.8 | |
| `ConfirmDialog` | `title`, `body`, `confirmLabel`, `confirmVariant`, `onConfirm` | |
| `BusinessSelect` | `current`, `options`, `allowCreate` | Menu de negócios. |
| `BookingCard` / `DateTile` | `booking`, `href`, `showClient` | Cartão de lista; `DateTile` = mês curto + dia em serif. Cancelado/recusado/expirado: título riscado. |
| `ServiceCard` | `service`, `href?` | Com `href`: escolha (círculo vazio). Sem: escolhido (✓, `brand-soft`). |
| `ShareLink` | `url`, `title`, `surface`, `compact` | Copia o link; em celular (ponteiro grosso) abre a folha de compartilhar. Mostra "Copiado" por 2,5 s. |

Ícones disponíveis: arrow-up/down/left/right, bell, clipboard, calendar,
calendar-days, chat, check, check-circle, chevron-down/left/right, clock, cog,
document, folder, globe, home, info, link, lock, alert, warning, mail, map-pin,
phone, plus, power, refresh, search, share, shopping-bag, sign-out, sparkles,
squares, store, tag, trash, user, user-circle, users, x.

### 11.2 Apresentação de dados (servidor)

- `DateTime({ value, timeZone, mode: 'full'|'time' })`: `<time>` no fuso dado,
  idioma da página (`dateStyle: 'full'` + `timeStyle: 'short'`).
- `Money({ cents, currency })`: `<data>` com `Intl.NumberFormat` (moeda).
- `TimeRange({ start, end, timeZone, mode })`: "de … até …" (chave `common.range`).
- `ServicePrice` / `ServiceTime`: preço (ou "Sob orçamento", ou "a partir de …") e
  duração (`N min`) / produção (`N dias` ou `N horas`).

### 11.3 Feedback

`EmptyState({ children, action?, icon?, compact? })` (círculo com ícone, frase,
ação), `ErrorState({ retry })`, `LoadingState`.

### 11.4 Campos (`components/form/Field.tsx`)

Todos sobre React Aria; o rótulo é obrigatório (`label`), com `hint` (texto fixo
embaixo, some quando há erro), `tip` (tooltip ao lado do rótulo, abre com
hover, foco **ou toque**; botão "Mais informações") e erro vindo da validação
nativa ou do servidor.

- `Field`: text/email/tel/number/date/time/datetime-local/password. `hideLabel`
  (só leitores de tela), `variant: 'default' | 'auth'` (+ `icon`). `auth` = campo
  cinza de 56px sem borda com ícone à esquerda, **só** nas telas de identificação.
- `TextAreaField`: ocupa a linha inteira de formulários em grade (`data-span`).
- `SelectField`: React Aria `Select` com campo oculto (`name`), valor vazio é
  válido ("nenhum"); `options: {value,label}[]`.
- `CheckboxField`: envia `on` quando marcado.
- `ChoiceGroup`: `type: radio|checkbox`, `appearance: list|cards` (cartões brancos
  quando a escolha molda o resto do formulário).
- `TimeSlots`: grade de horários (rádios) com `sections` e `collapsible` (acordeão
  de uma seção aberta, resumo mostrando a escolha em destaque ou "N horários").
- `CodeField`: 6 caixas numéricas; digitar avança, Backspace volta, setas
  navegam, colar/preencher por SMS distribui; valor junto num `<input hidden>`.

**Preservação**: um campo reinicia com o valor enviado (`state.values[name]`) ou o
padrão, de modo que um formulário com erro **não esvazia**; nomes contendo
`password` nunca são devolvidos.

### 11.5 Calendar (`ui/Calendar.tsx`)

React Aria `Calendar` em segunda-feira (`firstDayOfWeek="mon"`), nomes via `Intl`
no idioma da página. Escolher um dia faz `router.push(path?{...query, date})` com
`scroll: false` (a URL é o estado; o servidor renderiza os horários do dia).
`today` = hoje **no fuso do negócio**; dias antes dele ficam desabilitados salvo
`allowPast`; `max` limita; `closed` marca dias sem horário (desabilitados e
riscados). Hoje = `brand-soft`; selecionado = `brand`. `bare` remove moldura
(uso dentro de painéis). Opacidade reduzida enquanto navega.

### 11.6 Formulário de serviço (`services/`)

`ServiceFields` monta: nome, categoria (select), **modo** (cards: horário /
encomenda), **preço** (cards: fixo / sob orçamento), valor, e blocos
condicionais marcados com `data-show-when="campo:valor"`:

- `schedulingMode:slot` → duração em minutos (5–1440, padrão 30).
- `schedulingMode:order` → tempo de produção (número) + unidade (horas|dias);
  convertido em minutos (×60 ou ×1440).

`ModeFields` (cliente) liga isso: ao mudar qualquer campo, esconde os blocos que
não se aplicam (`hidden`). **Sem JavaScript tudo fica visível** e o servidor
(`serviceBody`) descarta o que não cabe no modo. Depois, checkboxes dos recursos
que fazem o serviço (aviso se não há recursos). Preço `fixed` obrigatório; `quote`
aceita vazio (= sem referência).

### 11.7 Dicas assíncronas do serviço (`ServiceHints`)

Ao sair de um campo, espera 800 ms e, se há nome e duração (ou preço, para
encomenda), chama a Server Action `serviceHintsAction` (que chama
`api.services.hints`). Respostas fora de ordem são descartadas; qualquer falha
= nenhuma dica. As dicas aparecem sob o campo (`FieldHints field="price"` ou
`"durationMinutes"`), em faixa `info-soft` com ícone de brilho e "Dispensar".
**Só aconselham**: nunca bloqueiam o envio nem alteram campos.

### 11.8 Horários semanais e exceções (`components/schedule`)

`WeeklyHoursFields`: sete `AccordionItem` (segunda a domingo; `weekday` 1..6 e 0),
múltiplos abertos, cada um com resumo ("09:00–12:00, 14:00–18:00" ou "Fechado") e
**3 períodos** (`start-<dia>-<período>`, `end-…`, `type="time"`); período vazio não
é salvo. A action monta `windows: {weekday, start, end}[]` e a API **substitui** o
conjunto inteiro.

`ExceptionsSection`: lista de exceções futuras (intervalo, tipo `block`/`extra`,
motivo; remover com confirmação) e formulário "Adicionar" (tipo, motivo, início e
fim em `datetime-local`, interpretados no fuso do recurso/estabelecimento e
convertidos para ISO por `zonedDateTimeToIso`).

### 11.9 `ActionForm` (o formulário padrão)

Ver §12.

## 12. Formulários e Server Actions

### 12.1 Contrato

```ts
type FormState = {
  status: 'idle' | 'success' | 'error';
  message?: string;                       // já traduzida
  fieldErrors?: Record<string, string>;   // por `name` do campo
  values?: Record<string, string>;        // o que foi digitado
};
type FormAction = (state: FormState, formData: FormData) => Promise<FormState>;
```

Toda Server Action tem essa assinatura (`'use server'`), recebe argumentos
fixos por `.bind(null, slug, id, …)` e devolve `FormState`. O corpo roda dentro
de `runAction(formData, work)`:

- `work` pode devolver `FormState`, `void` (= sucesso) ou chamar `redirect()`
  (propaga, não é erro).
- Um `ApiError` vira `{status:'error', message, fieldErrors, values}`; o nome do
  campo é o primeiro segmento do `path` do erro (`a.b` → `a`).
- Qualquer outro erro propaga e cai no `error.tsx`.

Helpers (`lib/forms.ts`): `text` (aparado), `optionalText`, `integer`,
`messagingBody`. Nas actions: `checked`, `all`, `toCents`, `optionalInteger`.

### 12.2 `ActionForm`

React Aria `Form` + `useActionState`. Props principais: `action`, `submitLabel`,
`submitVariant|Size|Icon`, `iconOnly`, `fullWidthSubmit`, `confirm`,
`closeOnSuccess`, `layout: 'stack'|'inline'`, `columns: 2|3`, `aria-label`.

- Mensagem do formulário no topo (`Alert` danger/success, com `role` adequado).
- Erros de campo entram por `validationErrors` do React Aria.
- Botão de envio com spinner enquanto a action roda.
- `confirm`: o envio abre um `ConfirmDialog`; ao confirmar, reenvia com
  `requestSubmit()` (adiado com `setTimeout(0)` para não perder o envio dentro do
  evento de pressionar).
- `closeOnSuccess`: fecha o modal em que está (contexto `OverlayTriggerStateContext`),
  uma vez por resultado.
- Sem filhos = só o botão (formulários de uma ação: cancelar, remover). `layout:
  'inline'` põe campos e botão na mesma linha.
- Filhos com `data-span` (ou `fieldset`) ocupam a linha inteira em grade.
- `useFormContext()` expõe `{state, pending}` aos campos.

### 12.3 Revalidação

Páginas de tenant são renderizadas por requisição; as actions de mutação chamam
`revalidatePath('/[locale]/t/[tenantSlug]', 'layout')` (`refresh()`) para
atualizar listas. `saved()` = revalida + `{status:'success', message:'Alterações
salvas.'}`. A conta revalida `/[locale]` layout. O interruptor da página pública
é otimista (`useOptimistic` + `useTransition`) e mostra erro se a API recusa.

### 12.4 Catálogo de actions

| Arquivo | Actions |
| --- | --- |
| `(auth)/actions.ts` | `signInAction`, `startPhoneAction(mode)`, `resendCodeAction`, `verifyCodeAction`, `completeProfileAction`, `signUpAction`, `signOutAction` |
| `account/actions.ts` | `updateProfileAction`, `changeEmailAction`, `changePhoneAction`, `leaveBusinessAction`, `deleteBusinessAction` |
| `tenants/actions.ts` | `createTenantAction`, `openTenantAction` |
| `b/[slug]/actions.ts` | `chooseTimeAction`, `confirmBookingAction`, `autoConfirmAction` |
| `t/[slug]/actions.ts` | configurações (`updateTenantBasics/Rules/Orders/MessagingAction`), membros, modelos de mensagem, recursos e agenda, exceções, serviços (+ `serviceHintsAction`), reservas (`createBookingAction`, `rescheduleBookingAction`, `cancelBookingAction`), orçamentos (`sendQuoteAction`, `acceptQuoteAction`, `declineQuoteAction`, `declineRequestAction`), horário do estabelecimento, categorias, notificações (destinos, ordem de canais, lembretes), `setPublicPageAction` |

## 13. Internacionalização

- Locales: `['pt-BR', 'en']`, padrão `pt-BR`, prefixo sempre presente.
- Mensagens: `src/messages/<locale>.json`, carregadas por `i18n/request.ts`.
  **Os dois catálogos precisam ter exatamente as mesmas chaves e os mesmos
  placeholders**; `messages.spec.ts` falha se divergirem.
- Namespaces: `common`, `nav`, `roles`, `weekdays`, `auth`, `home`, `landing`,
  `account`, `tenant`, `members`, `resources`, `services`, `bookings`,
  `templates`, `dashboard`, `schedule`, `businessHours`, `notificationSettings`,
  `categories`, `quotes`, `publicPage`, `client`, `calendar`.
- Servidor: `getTranslations('ns')`, `getFormatter()`, `getLocale()`. Cliente:
  `useTranslations`, `useLocale`. Texto com marcação: `t.rich` (ex.: `common.range`).
- O texto de erros de API **já chega traduzido** (cabeçalho `x-lang`); o web só
  mostra `error.message`.
- Troca de idioma: `LocaleSwitcher` (deslogado: segmentos PT|EN) e `LanguageSelect`
  (conta) reabrem a mesma página no outro idioma mantendo a query.
- Idioma do usuário: gravado no cadastro (`locale`) e editável no perfil. O
  estabelecimento tem `defaultLocale` (usado no link público compartilhado).
- Os valores `tone` (`neutro`, `descontraido_*`) são identificadores da API em
  português; a UI os traduz.
- Textos: voz direta e curta, sentence case. Pt-BR com acentuação completa.

## 14. Datas, fusos e dinheiro

**Regra de ouro:** a API guarda e devolve **instantes em UTC (ISO)**; a tela
sempre os mostra **no fuso certo**, nunca no do servidor ou do navegador.

- Agendamento: `booking.timezone` (do recurso, ou do negócio). Disponibilidade:
  `resource.timezone`. Página/painel/calendário: fuso do **negócio**.
- `lib/time.ts` (testado em `time.spec.ts`):
  - `zonedDateTimeToIso("2026-11-20T08:00", zone)` → ISO. Converte o valor de um
    `datetime-local` (relógio de parede no fuso) para instante; vazio ou
    malformado → `''` (a API recusa).
  - `todayIn(zone)` → `YYYY-MM-DD` de hoje no fuso.
  - `addDays(date, n)`: aritmética de dias sem fuso.
  - `zonedDayMinutes(instant, zone)` → `{date, minutes}` desde a meia-noite.
  - `weekStart(date)`: a segunda-feira da semana.
- Dias de calendário trafegam como `YYYY-MM-DD`; para formatá-los usa-se
  `new Date(\`${date}T12:00:00Z\`)` com `timeZone: 'UTC'` (meio-dia evita
  virada de dia).
- Horários da semana: `HH:mm` locais, `weekday` 0 = domingo; a interface exibe
  segunda primeiro.
- Dinheiro: inteiros em centavos; formulários usam a unidade da moeda
  (`toCents`: troca vírgula por ponto, multiplica por 100 e arredonda).
- Capacidade/dias: janela de pedido de encomenda de 14 dias; janela de
  fechamento de dias de 90 dias para staff ou `maxBookingAdvanceDays` para o resto.

## 15. Acessibilidade

- Skip link "Ir para o conteúdo"; `<main id="main" tabindex="-1">`.
- Um `<h1>` por página (`PageHeader`); seções por `<section aria-labelledby>`.
- Todo campo tem rótulo; erros anunciados (`role="alert"` para erros,
  `role="status"` para sucesso/carregando); `aria-live="polite"` nas dicas.
- Navegação: `aria-label` (principal, negócio, migalhas, filtros, idioma);
  link atual com `aria-current="page"`; passos com `aria-current="step"`.
- Ícones decorativos `aria-hidden`; botões só com ícone têm `aria-label`.
- Teclado completo (React Aria): calendário, selects, menus, abas, acordeão,
  diálogos (foco preso, Escape fecha). Atalho `[` para a barra lateral.
- Calendário semanal: região rotulada; cada evento é um link com frase completa
  (`serviço, horário, cliente, situação`).
- Estados nunca só por cor: selos trazem texto; pendente de orçamento é
  tracejado.
- Movimento reduzido respeitado (§10.4).

## 16. Testes, qualidade e build

- `pnpm check` na pasta `web` roda: `oxlint --type-aware src/`, `next typegen &&
  tsc --noEmit`, `prettier --check`, `vitest run`.
- Testes: `messages/messages.spec.ts` (catálogos idênticos em chaves e
  placeholders, um arquivo por locale) e `lib/time.spec.ts`.
- Docker (`web/Dockerfile`, a partir da raiz do repositório, porque o web importa
  tipos de `../src`): build `NEXT_OUTPUT=standalone`, executa `node
  web/server.js` na porta 3000.
- `next.config.ts`: plugin `next-intl`, `outputFileTracingRoot` e `turbopack.root`
  = raiz do repositório.
- Desenvolvimento: API em `:3001`, `pnpm --filter web dev` em `:3000`, `API_URL`
  em `web/.env.local`.

## 17. Receita para reconstruir

Ordem sugerida, validando cada passo no navegador:

1. **Base**: Next 16 + TS estrito + Tailwind 4 + React Aria + next-intl; aliases
   `@/` e `@api/` (tipos da API); `proxy.ts`; `i18n/{routing,request,navigation}`;
   catálogos `pt-BR`/`en` e o teste de paridade.
2. **Estilo**: `tokens.css` e `globals.css` (§10); fontes locais; `cx`, `Icon`,
   `styles.ts`; `Button`, `Badge`, `Alert`, `Avatar`, `Layout`.
3. **Infra de dados**: `lib/auth/*`, `lib/api/{client,index,loaders,types}`,
   `form-state`, `forms`, `time`.
4. **Formulários**: `ActionForm`, `Field*`, `CodeField`, `ConfirmDialog`,
   `FormDialog`.
5. **Casca**: layout do locale, `SiteHeader`, `SidebarShell`/provider/toggle,
   `PageHeader`, `Section`, `Breadcrumbs`, `EmptyState/ErrorState/LoadingState`,
   `not-found`, `[...rest]`.
6. **Identificação** (§8.1) e `AccountMenu/AccountDialog`.
7. **Criar estabelecimento** e `TenantFields`.
8. **Espaço do negócio**: layout (cliente × equipe), `TenantNav/NavLinks`,
   `BusinessSelect`.
9. **Catálogo**: recursos, horários (`WeeklyHoursFields`, `ExceptionsSection`),
   serviços (+ `ModeFields`, `ServiceHints`), categorias.
10. **Reserva**: `Calendar`, `SlotPicker`, `OrderPicker`, `BookingExtras`,
    `closedDays`, `/bookings/new`, página pública e `confirm` com cookies
    pendentes, detalhe do agendamento (reagendar, cancelar), orçamentos.
11. **Visão geral**: `ClientHome`, `DaySummary` (com streaming), lista de
    agendamentos.
12. **Calendário** (§9.3) e **configurações** (acordeão, membros, modelos,
    notificações, página pública).
13. **Landing** (§9.1) e polimento (movimento, foco, mobile).

Critério de pronto de cada tela: funciona sem JavaScript onde for formulário
simples; recarregar a URL reproduz o estado; os dois idiomas estão completos;
mobile (375px) sem rolagem horizontal da página.

## 18. Armadilhas conhecidas

- **Eventos de pressionar do React Aria não disparam com `.click()` de script**;
  testes manuais ou automatizados precisam de cliques reais (coordenadas/refs).
- **Exports não-componentes de módulos `'use client'`** não são legíveis no
  servidor (`SIDEBAR_COOKIE` foi parar em `lib/sidebar.ts` por isso). O mesmo vale
  para `ui/styles.ts`.
- Refresh tokens são de uso único: nunca renove em dois lugares ao mesmo tempo
  (o `proxy.ts` compartilha a promessa por token; não duplique essa lógica).
- A resposta de `api.dashboard.summary` com narrativa pode demorar; **nunca**
  bloqueie a página nela (use `<Suspense>`).
- Painéis de acordeão fechados continuam no DOM de propósito (os campos enviam
  junto com o formulário); não os desmonte.
- `<input type="datetime-local">` não tem fuso: sempre converter com
  `zonedDateTimeToIso` no fuso do recurso/negócio.
- `cx` não resolve conflitos de Tailwind; evite sobrescrever classes da base.
- O layout de container-query (`@container`) "estala" no meio da animação da
  barra lateral, e o tooltip do toggle fica visível enquanto o ponteiro está sobre
  ele depois do clique. Ambos conhecidos e aceitos.
- O calendário não cria reserva a partir de um horário vazio; a linha "agora" é
  estática até recarregar; cancelados, recusados e expirados ficam fora da grade.
- `Intl.supportedValuesOf('timeZone')` depende do runtime; o fuso salvo é sempre
  incluído na lista para não sumir.
