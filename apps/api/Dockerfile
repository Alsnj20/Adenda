# Adenda API image: shared by api / migrate / bell-relayer (command per service).
# Build context MUST be apps/ (needs pnpm-workspace.yaml + packages/contracts).
FROM node:22-slim AS deps
RUN corepack enable && corepack prepare pnpm@10.33.2 --activate
WORKDIR /app
COPY pnpm-workspace.yaml pnpm-lock.yaml ./
COPY api/package.json ./api/
COPY packages/contracts/package.json ./packages/contracts/
RUN pnpm install --filter @adenda/api... --prod --frozen-lockfile

FROM oven/bun:1.3.14
WORKDIR /app/api
COPY --from=deps /app/node_modules /app/node_modules
COPY --from=deps /app/api/node_modules ./node_modules
COPY --from=deps /app/packages/contracts/node_modules ../packages/contracts/node_modules
COPY api/package.json ./
COPY api/src ./src
COPY api/migrations ./migrations
COPY packages/contracts/package.json ../packages/contracts/
COPY packages/contracts/src ../packages/contracts/src
CMD ["bun", "src/server.ts"]
