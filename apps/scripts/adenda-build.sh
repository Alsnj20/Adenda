#!/usr/bin/env bash
# Build + deploy adenda (SDK 30) with stellar CLI 30 and refresh its TS client.
# Not part of `stellar scaffold build`: the scaffold plugin embeds the stellar
# 28.1.0 toolchain, which builds every workspace member and which the SDK 30
# build script refuses (adenda is excluded from the workspace).
# See contracts/adenda/README.md.
set -euo pipefail
cd "$(dirname "$0")/.."

stellar contract build --manifest-path contracts/adenda/Cargo.toml
ID=$(stellar contract deploy \
  --wasm contracts/adenda/target/wasm32v1-none/release/adenda.wasm \
  --source-account me --network local)
echo "adenda deployed: $ID"
echo "{\"contractId\": \"$ID\", \"network\": \"local\"}" > target/adenda.contract.json

rm -rf target/adenda-client
stellar contract bindings typescript --contract-id "$ID" --network local \
  --output-dir target/adenda-client --overwrite
# --ignore-workspace: install isolated deps (own TS 5) instead of resolving
# through the pnpm workspace, whose TS 6 breaks the generated tsconfig.
pnpm --dir target/adenda-client install --ignore-workspace
pnpm --dir target/adenda-client --ignore-workspace run build
rm -rf app-lib/clients/adenda
cp -r target/adenda-client app-lib/clients/adenda
echo "client refreshed: app-lib/clients/adenda"
