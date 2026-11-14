# agenddd

Sistema de agendamento online multi-tenant para negócios de serviços.
API em NestJS (raiz do repositório) e aplicação web em Next.js (`web/`).

Tudo o que você precisa para rodar, entender e continuar o projeto está em
[docs/SETUP.md](docs/SETUP.md).

```bash
pnpm install
cp .env.example .env            # preencha JWT_SECRET e SEED_USER_PASSWORD
cp web/.env.example web/.env.local
pnpm db:up && pnpm db:migrate && pnpm db:seed
pnpm dev                        # API em :3001, web em :3000
```
