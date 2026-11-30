#!/usr/bin/env bash
# Build + deploy adenda (SDK 30 / Bell Protocol 30) with stellar CLI 30
# and refresh its TypeScript client bindings.
set -euo pipefail
cd "$(dirname "$0")/.."

NETWORK="${1:-testnet}"
SOURCE="${2:-pm}"

stellar contract build --manifest-path contracts/adenda/Cargo.toml
ID=$(stellar contract deploy \
  --wasm contracts/adenda/target/wasm32v1-none/release/adenda.wasm \
  --source-account "$SOURCE" --network "$NETWORK")
echo "adenda deployed ($NETWORK): $ID"
mkdir -p target
echo "{\"contractId\": \"$ID\", \"network\": \"$NETWORK\"}" > target/adenda.contract.json

rm -rf target/adenda-client
stellar contract bindings typescript --contract-id "$ID" --network "$NETWORK" \
  --output-dir target/adenda-client --overwrite
# --ignore-workspace: install isolated deps (own TS 5) instead of resolving
# through the pnpm workspace, whose TS 6 breaks the generated tsconfig.
pnpm --dir target/adenda-client install --ignore-workspace --config.strict-dep-builds=false
pnpm --dir target/adenda-client --ignore-workspace run build
rm -rf app-lib/clients/adenda
cp -r target/adenda-client app-lib/clients/adenda
echo "client refreshed: app-lib/clients/adenda"
