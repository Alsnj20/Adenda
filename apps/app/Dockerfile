# Adenda frontend PROD image: prebuilt static files served by nginx.
# Build context MUST be apps/ (pnpm workspace root: needs pnpm-workspace.yaml
# plus the app/app-lib/packages workspace manifests and sources).
#
# Why NOT `vite dev` / `vite preview`: both are dev-only servers — no prod
# hardening, no cache/compression tuning, and they keep a node process per
# container. Prod ships `vite build` output as static files behind nginx with
# SPA fallback (try_files -> index.html, see nginx.conf).
FROM node:24-bookworm-slim AS build
RUN corepack enable && corepack prepare pnpm@10.33.2 --activate
WORKDIR /workspace
COPY pnpm-workspace.yaml pnpm-lock.yaml package.json ./
COPY api/package.json ./api/
COPY app/package.json ./app/
COPY app-lib/package.json ./app-lib/
COPY e2e/package.json ./e2e/
COPY packages/contracts/package.json ./packages/contracts/
RUN pnpm install --frozen-lockfile
COPY app ./app
COPY app-lib ./app-lib
COPY packages/contracts ./packages/contracts
# Vite bakes PUBLIC_* at BUILD time (envPrefix PUBLIC_ in vite.config.ts), so
# they arrive as build.args, not runtime env. PUBLIC_API_URL unset/empty keeps
# same-origin relative /api calls through Traefik (recommended for cookies).
ARG PUBLIC_API_URL=""
ARG PUBLIC_STELLAR_NETWORK="TESTNET"
ARG PUBLIC_STELLAR_RPC_URL="https://soroban-testnet.stellar.org"
ARG PUBLIC_STELLAR_NETWORK_PASSPHRASE="Test SDF Network ; September 2015"
ARG PUBLIC_ADENDA_CONTRACT_ID="CA27ZF2HGA43YQ3DFD3TXWSEQ4ZYMQ6WZGMYHVNZQT3IGHSYJ3ZKJOYL"
ARG PUBLIC_USDC_CONTRACT_ID="CCVLCJ5EGACGETHTLR6QXXGQMJIRYDWHDYIY6WOHOBQE23EBR2KWHSPQ"
ARG PUBLIC_PAYMENT_ASSET_SYMBOL="XLM"
ENV PUBLIC_API_URL=$PUBLIC_API_URL \
  PUBLIC_STELLAR_NETWORK=$PUBLIC_STELLAR_NETWORK \
  PUBLIC_STELLAR_RPC_URL=$PUBLIC_STELLAR_RPC_URL \
  PUBLIC_STELLAR_NETWORK_PASSPHRASE=$PUBLIC_STELLAR_NETWORK_PASSPHRASE \
  PUBLIC_ADENDA_CONTRACT_ID=$PUBLIC_ADENDA_CONTRACT_ID \
  PUBLIC_USDC_CONTRACT_ID=$PUBLIC_USDC_CONTRACT_ID \
  PUBLIC_PAYMENT_ASSET_SYMBOL=$PUBLIC_PAYMENT_ASSET_SYMBOL
RUN pnpm --filter ./app build

FROM nginx:1.27-alpine AS runner
COPY app/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /workspace/app/dist /usr/share/nginx/html
EXPOSE 80
