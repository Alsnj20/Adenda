# Adenda

Adenda helps a client and a business agree on a project. The business can invite
subcontractors, while private scope and assignment details stay in PostgreSQL.
Stellar records confirmed project and payment actions through the Adenda
contract and Bell deposit flow.

## Local workflow

1. From the repository root, copy `apps/.env.example` to `apps/.env`. Set a private `BETTER_AUTH_SECRET`
   and add the email addresses allowed to approve business accounts.
2. Copy `apps/app/.env.example` to `apps/app/.env` when running Vite outside
   Compose. Use the same Stellar Testnet contract and token settings as the API.
3. Run `cd apps && docker compose up`. PostgreSQL applies numbered migrations
   when the API starts.
4. Open `http://localhost:5173`. Mailpit's inbox is at
   `http://localhost:8025`; use it to read sign-in codes and invitations.
5. A new user signs in with an email code. A business account needs approval.
   The business creates a room, invites a client and providers, and publishes a
   scope. The client accepts the scope before the business activates it on
   Stellar Testnet.
6. A participant connects and verifies a wallet when a project action needs a
   signature. Deposits, receipts, dispute decisions, payouts, and closeout are
   confirmed against Stellar before PostgreSQL records the verified result.

Use disposable Testnet accounts while developing. Never put a wallet secret in
the app, API environment, or database. The API stores wallet public keys only.
The sample Testnet contract uses native XLM through its Stellar Asset Contract
as a low-risk test token, and the room screens display it as XLM. Deploy a
matching contract before switching to a different token.

See [ADR 0001](docs/decisions/0001-room-workflow.md) for the identity, data
ownership, and chain verification choices.

## Checks

- `pnpm --filter ./api test` runs API and database integration tests when
  `ADENDA_TEST_DATABASE_URL`, `SMTP_URL`, and `ADENDA_TEST_MAILPIT_URL` are set.
- `pnpm --filter ./app test` runs UI unit tests.
- `pnpm --filter ./e2e test` runs the browser workflow tests.
- `cargo test --manifest-path contracts/adenda/Cargo.toml --locked` runs the
  contract tests.
