# Security Policy

## Scope & Honest Disclosure

Quietwill integrates with the official NEAR Intents Agent API (`https://api.agentsonintents.com`), which is operated as an experimental mainnet-only beta. Do **not** test with funds you cannot afford to lose.

## Secret Handling

- `NEAR_INTENTS_AGENT_API_KEY`, `KV_REST_API_URL`, and `KV_REST_API_TOKEN` are **backend-only** secrets.
- Never place API keys in browser code, query strings, screenshots, or Git commits.
- If a key is accidentally exposed, revoke and rotate it immediately in the [NEAR Intents Partners Portal](https://partners.near-intents.org/).

## Key Security Properties Enforced in Code

- Strict heir destination allowlist (rejects unlisted or mixed destination lists).
- Integer basis-point payout math summing strictly to `10000` bps (zero dust loss).
- Cancelable waiting period (`timelock_ms`) blocking premature execution at `releaseAtMs - 1`.
- Immediate owner-only `freeze`, `unfreeze`, and `execution_cancel`.
- Scoped `getHeirView` lookups preventing cross-heir and total-estate data leaks.

## Reporting a Vulnerability

Please do not open public issues for active security vulnerabilities or leaked credentials. Contact the maintainer privately via GitHub (`@thesithunyein`) with reproduction steps and impact details.
