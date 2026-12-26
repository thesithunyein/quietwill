# Quietwill

**Confidential inheritance agent for NEAR Intents (Confidential Agents track, BNB Privacy Hackathon).**

Quietwill puts an inheritance agent on a strict policy leash:
- Hard-limits payout destinations strictly to the owner-signed heir allowlist.
- Enforces a cancelable waiting period (`timelock_ms`) before any funds leave.
- Supports immediate owner `freeze` and `execution_cancel`.
- Isolates heir lookups so each heir sees strictly their own share (zero visibility into other heirs or total estate balance).

## Quick Start (Zero External Dependencies)

Requires Node.js 20+ (no `npm install` needed).

```bash
npm test
npm start
```

Open `http://localhost:3099`.

## Honest Mode Disclosure

- Backend talks to NEAR Intents Agent API (`https://api.agentsonintents.com`) using `NEAR_INTENTS_AGENT_API_KEY` from `.env` (never exposed to browsers).
- When `NEAR_INTENTS_AGENT_API_KEY` is unset, Quietwill runs in clearly labeled **`local-policy-simulation`** mode enforcing the exact same policy rules, allowlist checks, `timelock_ms` gating, freeze, cancel, and heir privacy isolation locally.

## 60-Second Judge Demo Loop

1. Open **Owner Control**: confirm `ACTIVE` status, confidential balance, and `policyHash`.
2. Click **Test Rogue Destination (Blocked)**: confirms `ALLOWLIST_VIOLATION` stops any non-heir payout.
3. Click **Simulate Miss & Queue Payouts**: queues Maya Lin (60%) and Liam Chen (40%) under `15s` `timelock_ms`.
4. Click **Cancel** on one queued payout during the countdown (proves owner override), **or** wait 15s and click **Execute Due Payouts**.
5. Open **Heir Private View**: check **Maya Lin (60%)**, **Liam Chen (40%)**, and **Stranger (Denied)** to verify per-heir privacy isolation.

## Private vs Public Matrix

| Data | Visibility | Enforcement |
| --- | --- | --- |
| Estate balance & other heirs' shares | Private | Confidential balance; `/api/heir/:address` returns only caller's share |
| Destination allowlist & `timelock_ms` | Owner-signed | Deterministic SHA-256 `policyHash`; hard rejection of unlisted addresses |
| Freeze & cancel controls | Owner-only | Immediate stop during waiting period |

## License

MIT

## What Is Live Today

| Component | Status | Verified Details |
| --- | --- | --- |
| Official NEAR Intents Agent API | Live (network) | `GET /api/agent/status` hits `https://api.agentsonintents.com/v1/network` (`HTTP 200`, `outlayer.near`, `mainnet`, `one_click`/`custody`/`near` operational, `supported_owner_types: ["near", "passkey"]`) |
| Policy leash engine (`src/policy.mjs`) | Live | Hard allowlist, exact `10000` bps math, cancelable waiting period, freeze, cancel, isolated per-heir views |
| Vercel serverless backend (`web/api/*`) | Live | 11 routes including unified status truth table across `/api/agent/status` and `/api/agent/policy-payload` |
| Owner policy signing (`/app`) | Live | WebAuthn Passkey & MetaMask `personal_sign` bound to `prepareOwnerAction("policy_update")` with collapsible raw API response inspector |
| Automated CI & tests | Live | **`28/28` passing tests** on Node 20 and 22 (`npm test`), MIT license |
| Agent ID (`NEAR_INTENTS_AGENT_ID`) | Pending | Not yet attached; scheduled execution queries and funded mainnet payouts remain honestly labeled as simulated |
| Durable storage (`KV_REST_API_URL`) | Adapter ready | Upstash Redis / Vercel KV REST adapter built and wired; currently `storage: "memory-ephemeral"` until env vars are added |

## Threat Model & Guarantees

- **Compromised agent key**: Cannot redirect funds outside the owner-signed heir allowlist.
- **Unlisted destination**: Rejected immediately before queueing or executing any payout.
- **Accidental missed check-in**: Enforces a cancelable waiting period (`timelock_ms`) so the owner can cancel or freeze before release.
- **Curious heir**: `getHeirView` returns only the matching heir's own share and hides sibling heirs and total vault balance.
- **Honest gap**: Durable storage (KV/DB) and a funded mainnet/Tidepool Agent API key are not attached to the public sample deployment yet.
