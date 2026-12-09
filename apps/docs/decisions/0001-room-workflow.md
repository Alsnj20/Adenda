# ADR 0001: Keep room workflow off-chain and verify Stellar actions

## Status

Accepted

## Context

Adenda connects clients with businesses and subcontractors. Most project details are private, while payments and milestones need an auditable Stellar record. People using the platform should be able to join with familiar email sign-in and connect a wallet only when they need to approve or sign an on-chain action.

## Decision

- Use Better Auth email one-time codes for sign-in. Treat a verified platform session as the user's identity.
- Verify a linked Stellar address with a short-lived, one-use SEP-53 message challenge. Store the public address and verification time only.
- Keep invitations, role memberships, scope revisions, acceptance, deliverable assignments, evidence, and audit events in PostgreSQL. Use snake_case names and UUIDs for room identifiers.
- Store the actual Stellar contract and project IDs separately from a negative internal metadata key. This keeps existing numeric metadata rows intact when separate contracts reuse a project number.
- Use Stellar events and RPC snapshots to verify deposits and project state. Record exact Bell receipt amounts and require a linked project administrator to sign claims, refunds, and closeout transactions.
- Use Stellar Wallets Kit for browser wallet discovery and signing. The app reports a network mismatch before asking for a signature.

## Consequences

- Email sign-in does not require a wallet or seed phrase.
- PostgreSQL is the source of private collaboration data; the chain is the source of confirmed financial and milestone state.
- The API stores wallet public keys, but never stores user secret keys.
- Bell indexing must run for the configured contract, and Testnet history gaps block actions that depend on a complete event history.
- The first release is Testnet-only and uses a configured operator email for business approval.
