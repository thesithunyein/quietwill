<div align="center">

<img src="assets/logo.svg" alt="Quietwill Logo" width="88" height="88" />

# quiet**will**

**A confidential inheritance agent on a strict, owner-signed policy leash.**

Built for the **BNB Privacy Hackathon · NEAR Intents (Confidential Agents)**

[![Live App](https://img.shields.io/badge/Live_App-quietwill--web.vercel.app-34D399?style=for-the-badge&logo=vercel&logoColor=white&labelColor=0B0B0B)](https://quietwill-web.vercel.app/app)
[![Tests](https://img.shields.io/badge/Tests-28%2F28_Passing-34D399?style=for-the-badge&logo=node.js&logoColor=white&labelColor=0B0B0B)](https://github.com/thesithunyein/quietwill/actions)
[![NEAR Intents](https://img.shields.io/badge/NEAR_Intents-Mainnet_Beta_Live-60A5FA?style=for-the-badge&labelColor=0B0B0B)](https://quietwill-web.vercel.app/api/agent/status)
[![Dependencies](https://img.shields.io/badge/Dependencies-Zero-A1A1AA?style=for-the-badge&labelColor=0B0B0B)](package.json)
[![License: MIT](https://img.shields.io/badge/License-MIT-F4F4F5?style=for-the-badge&labelColor=0B0B0B)](LICENSE)

[**Open Live App**](https://quietwill-web.vercel.app/app) · [**Landing Page**](https://quietwill-web.vercel.app/) · [**Live API Status**](https://quietwill-web.vercel.app/api/agent/status) · [**Live Policy Payload**](https://quietwill-web.vercel.app/api/agent/policy-payload)

</div>

## For Judges: 60-Second Verification Loop

1. Open [`https://quietwill-web.vercel.app/app`](https://quietwill-web.vercel.app/app) and click **Explore a sample vault**.
2. Confirm the green top mode pill reads **`Mode: live NEAR Agent API (network)`** (backed by [`/api/agent/status`](https://quietwill-web.vercel.app/api/agent/status)).
3. Follow the 5-step **Guided check** strip across the top:
   - **1. Policy rules**: inspect the plain-English rules + JSON allowlist, then click **Sign with Passkey** or **Sign with MetaMask** to bind your signature to `prepareOwnerAction("policy_update")` and open the collapsible **Raw live API response** inspector.
   - **2. Block outsider**: attempt a payout to `0xDead...beef` and confirm immediate allowlist rejection.
   - **3. Queue payout**: simulate a missed check-in to move funds into a cancelable waiting period (`timelock_ms`).
   - **4. Cancel payout**: override and cancel the queued execution before release.
   - **5. Heir view**: open **Maya Lin** (`60%`), **Liam Chen** (`40%`), and click **Check unlisted wallet (denied)** to verify zero cross-heir or total-estate leakage.
4. Click **`API live JSON ↗`** beside the mode pill to verify the live serverless endpoint directly in your browser.

## Problem, Target User, and Why Confidentiality Matters

### The Problem
Crypto holders face a painful trade-off for estate planning:
- Sharing seed phrases early creates immediate theft and family-conflict risk.
- Keeping keys completely secret means funds are lost permanently if something happens to the owner.
- Putting an inheritance plan on a transparent chain leaks the owner's total balance, every heir's wallet, and every sibling's share to the world.

### Who Quietwill Is For
Solo founders, long-term self-custody holders, and families who want an automated succession plan without handing full custody to a human trustee or an unconstrained bot.

### Why NEAR Confidential Intents Fits 1:1
Quietwill treats the inheritance executor as a **policy-leashed confidential agent**:
- The agent never receives unconstrained spending power.
- Destinations are hard-locked to the owner-signed heir allowlist.
- Every missed check-in enters a cancelable waiting period (`timelock_ms`) with instant owner **freeze** and **cancel** controls.
- Each heir only ever sees their own allocation, keeping sibling shares and total estate size private.

## Architecture & Flow

### System Architecture

```mermaid
flowchart TD
  O["Owner Wallet (Passkey / MetaMask)"] --> UI["Quietwill Web App (/ and /app)"]
  UI --> API["Vercel Serverless Backend (web/api/*)"]
  API --> POL["Policy Leash Engine (src/policy.mjs)"]
  API --> ADP["NEAR Intents /v1 Adapter (src/agent.mjs)"]
  API --> KV["Durable Store Adapter (Upstash KV / memory fallback)"]
  ADP --> NEAR["Official NEAR Intents Agent API (outlayer.near mainnet)"]
  POL --> H1["Heir View: Maya Lin (60% only)"]
  POL --> H2["Heir View: Liam Chen (40% only)"]
  POL --> X["Unlisted Wallet (Denied / Zero Leak)"]
```

### Policy-Leashed Lifecycle

```mermaid
sequenceDiagram
  participant Owner as Owner (Passkey / MetaMask)
  participant App as Quietwill /app + web/api/*
  participant Policy as Policy Leash (policy.mjs)
  participant NEAR as NEAR Intents Agent API (outlayer.near)

  Owner->>App: Sign policy (heirs = 100%, cadence, timelock_ms)
  App->>NEAR: Verify live network status (GET /v1/network)
  NEAR-->>App: HTTP 200 operational (supported_owner_types: near, passkey)
  App->>Policy: Store deterministic policyHash + allowlist
  Owner->>App: Record periodic check-in (resets deadline)
  Note over Policy: If check-in deadline expires
  Policy->>Policy: Queue payouts only to allowlisted heirs (QUEUED + timelock_ms)
  alt Owner returns during waiting period
    Owner->>Policy: Cancel execution or freeze vault
    Policy-->>Owner: Funds stay protected
  else Waiting period expires & not frozen
    Policy->>Policy: Release exact integer bps shares (zero dust loss)
  end
```

## What Is Live Today (Honest Status Matrix)

| Component | Status | Verified Details |
| --- | --- | --- |
| Official NEAR Intents Agent API | **Live (network)** | [`GET /api/agent/status`](https://quietwill-web.vercel.app/api/agent/status) hits `https://api.agentsonintents.com/v1/network` (`HTTP 200`, `mainnet`, `contract_id: "outlayer.near"`, `one_click` / `custody` / `near` operational, `supported_owner_types: ["near", "passkey"]`) |
| Unified mode truth table | **Live** | `getStatusSummary()` keeps `/api/agent/status`, `/api/agent/policy-payload`, and the `/app` mode pill consistent |
| Policy leash engine (`src/policy.mjs`) | **Live** | Hard allowlist, exact `10000` bps integer math (zero dust loss), cancelable `timelock_ms`, freeze/unfreeze, cancel, isolated heir views |
| Vercel serverless backend (`web/api/*`) | **Live** | 11 zero-dependency ESM routes on `https://quietwill-web.vercel.app/api/*` |
| Owner signing (`/app`) | **Live** | Real WebAuthn Passkey & MetaMask `personal_sign` bound to `prepareOwnerAction("policy_update")` with collapsible raw API response inspector |
| CI & automated tests | **Live** | **`28/28` passing tests** on Node 20 and Node 22 via GitHub Actions |
| Agent ID (`NEAR_INTENTS_AGENT_ID`) | **Pending** | Not yet funded on mainnet; scheduled execution queries and payout settlement remain honestly labeled as simulated |
| Durable storage (`KV_REST_API_URL`) | **Adapter ready** | Zero-dependency Upstash Redis / Vercel KV REST adapter built and wired; currently reports `storage: "memory-ephemeral"` until KV env vars are attached |

## Private vs. Public Data Matrix

| Field | Owner | Listed Heir (Maya / Liam) | Unlisted Wallet |
| --- | --- | --- | --- |
| Total estate balance | Visible | Hidden | Denied |
| Sibling heir addresses & shares | Visible | Hidden | Denied |
| Own share & payout status | Visible | Visible | Denied |
| Check-in cadence & freeze control | Full control | Hidden | Denied |
| Partner API key (`X-API-Key`) | Backend only | Never exposed | Never exposed |

## Full Project Structure

```text
quietwill/
  .github/
    workflows/
      test.yml                  # Node 20 & 22 syntax check + npm test CI
  assets/
    logo.svg                    # Minimalist geometric shield logo
  src/
    agent.mjs                   # Zero-dep NEAR Intents /v1 + Tidepool HTTP adapter
    policy.mjs                  # Deterministic policy hash, allowlist, timelock, bps math
    server.mjs                  # Local Node.js server (/) (/app) (/api/*)
  test/
    policy.test.mjs             # 28 focused policy, boundary, isolation & adapter tests
  web/
    api/
      _core/
        agent.mjs               # Shared adapter bundled by Vercel serverless
        policy.mjs              # Shared policy engine bundled by Vercel serverless
        store.mjs               # Upstash Redis / Vercel KV REST adapter + memory fallback
      agent/
        policy-payload.js       # GET /api/agent/policy-payload
        status.js               # GET /api/agent/status
      heir/
        [addr].js               # GET /api/heir/:addr (isolated heir lookup)
      cancel.js                 # POST /api/cancel
      checkin.js                # POST /api/checkin
      deposit.js                # POST /api/deposit
      execute.js                # POST /api/execute
      freeze.js                 # POST /api/freeze
      signature.js              # POST /api/signature (binds sig -> owner_action)
      state.js                  # GET /api/state
      trigger.js                # POST /api/trigger
    app.html                    # /app workspace, welcome modal, signing & guided check
    index.html                  # / landing page
    package.json                # Zero-dependency ESM config for Vercel runtime
    vercel.json                 # Clean /app -> /app.html rewrite
  .env.example                  # Documented backend-only env vars
  .gitignore
  CODE_OF_CONDUCT.md            # Community standards
  CONTRIBUTING.md               # PR & test guidelines
  LICENSE                       # MIT License
  package.json                  # Local test/start scripts (zero dependencies)
  README.md
  SECURITY.md                   # Security model & responsible disclosure
```

## Threat Model & Guarantees

- **Compromised agent key**: Cannot send funds outside the owner-signed heir allowlist.
- **Unlisted destination**: Rejected before queueing or executing any payout (including mixed valid + outsider destination lists).
- **Accidental missed check-in**: Enforces a cancelable waiting period (`timelock_ms`) so the owner can cancel or freeze before release (`releaseAtMs - 1` denied, `releaseAtMs` allowed).
- **Curious heir**: `getHeirView` uses case-insensitive lookup and returns strictly the matching heir's own share and status.
- **Secret leakage**: `NEAR_INTENTS_AGENT_API_KEY` and KV tokens are read strictly on the backend and never shipped to browser JavaScript or Git.

## Quick Start (Zero Dependencies)

Requires Node.js 20+. No `npm install` needed.

```bash
git clone https://github.com/thesithunyein/quietwill.git
cd quietwill
npm test
npm start
```

Open `http://localhost:3099` and `http://localhost:3099/app`.

### Environment Variables (Backend Only)

| Variable | Purpose |
| --- | --- |
| `NEAR_INTENTS_BASE_URL` | `https://api.agentsonintents.com` (official mainnet beta) or `https://www.usetidepool.tech` (free testnet) |
| `NEAR_INTENTS_AGENT_API_KEY` | Partner Portal API key (never expose to browsers) |
| `NEAR_INTENTS_AGENT_ID` | Optional onboarded agent ID for `/v1/agents/{id}/executions/scheduled` |
| `KV_REST_API_URL` / `KV_REST_API_TOKEN` | Optional Upstash Redis / Vercel KV REST credentials for durable vault persistence |

## Governance, Security & License

- **Security:** See [SECURITY.md](SECURITY.md) for responsible disclosure, secret handling, and mainnet-beta scope.
- **Code of Conduct:** See [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md).
- **Contributing:** See [CONTRIBUTING.md](CONTRIBUTING.md).
- **License:** Released under the [MIT License](LICENSE). Copyright (c) 2026 Sithu Nyein.
