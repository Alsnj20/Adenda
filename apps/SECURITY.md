# Security

Canonical policy: [`../SECURITY.md`](../SECURITY.md) (reporting, threat model, key custody, invariants, audit status).

App-specific notes:

- Never commit `.env`, `.env.prod`, or wallet secrets. The API stores wallet **public keys only**.
- Local defaults are disposable Testnet values (`admin@adenda.test`, Mailpit inbox). They are not production credentials.
- Testnet uses the XLM Stellar Asset Contract as a valueless stand-in; room screens display it as XLM. Switching tokens requires deploying a matching contract instance.
- Chain seeds (`scripts/chain/`) mutate live Testnet state — never run in CI or against mainnet config.
