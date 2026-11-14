# API image. Build from the repository root: docker build -t agenddd-api .
FROM node:24-alpine AS base
RUN corepack enable
WORKDIR /app

FROM base AS build
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY web/package.json web/package.json
RUN pnpm install --frozen-lockfile --filter agenddd
COPY nest-cli.json tsconfig.json tsconfig.build.json ./
COPY src src
RUN pnpm build
# Keep only what the running application needs.
RUN CI=true pnpm install --frozen-lockfile --prod --filter agenddd

FROM base AS runtime
ENV NODE_ENV=production
COPY --from=build /app/package.json ./
COPY --from=build /app/node_modules node_modules
COPY --from=build /app/dist dist
USER node
EXPOSE 3001
# Applies pending migrations, then starts the API.
CMD ["sh", "-c", "node ./node_modules/typeorm/cli.js migration:run -d dist/database/data-source.js && node dist/main"]
