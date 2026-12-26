// NEAR Intents Agent API adapter (zero external dependencies, Node 20+ native fetch).
// Holds NEAR_INTENTS_AGENT_API_KEY strictly on the backend (never exposed to browsers).
// Supports:
//   - Official mainnet beta: https://api.agentsonintents.com  (GET /v1/network)
//   - Free Tidepool testnet: https://www.usetidepool.tech     (GET /v0/tokens)
// Falls back cleanly to clearly labeled local-policy-simulation mode when no key is set.

const BASE_URL = (process.env.NEAR_INTENTS_BASE_URL || "https://api.agentsonintents.com").replace(/\/+$/, "");
const API_KEY = process.env.NEAR_INTENTS_AGENT_API_KEY || "";
const AGENT_ID = process.env.NEAR_INTENTS_AGENT_ID || "";

function isTidepool(url = BASE_URL) {
  return url.toLowerCase().includes("usetidepool.tech");
}

export function getAgentMode() {
  return API_KEY ? "live-near-agent-api" : "local-policy-simulation";
}

export function getProviderKind() {
  if (!API_KEY) return "local-simulation";
  return isTidepool() ? "tidepool-testnet" : "near-official-mainnet-beta";
}

export function buildPolicyPayload(plan) {
  return {
    confidential: true,
    timelock_ms: Number(plan.timelockMs),
    destinations: plan.heirs.map((h) => h.address),
    schedule: null,
    metadata: {
      app: "quietwill",
      check_in_cadence_ms: Number(plan.checkInCadenceMs),
      allocations_bps: plan.heirs.map((h) => ({
        address: h.address,
        label: h.label,
        share_bps: Number(h.shareBps)
      }))
    }
  };
}

export function getDepositInfo(policyHash) {
  const mode = getAgentMode();
  const provider = getProviderKind();
  return {
    mode,
    provider,
    apiBase: BASE_URL,
    agentId: AGENT_ID || null,
    asset: isTidepool() ? "TESTNET:USDC (Tidepool)" : "BSC:USDT (BEP-20)",
    confidential: true,
    depositAddress:
      mode === "live-near-agent-api"
        ? `Provision via GET ${BASE_URL}/v1/agents/${AGENT_ID || "{id}"}/deposit`
        : `sim_qw_${policyHash.slice(2, 18)} (local simulation address)`
  };
}

async function apiFetch(pathname, options = {}) {
  if (!API_KEY) {
    return {
      ok: false,
      mode: "local-policy-simulation",
      provider: "local-simulation",
      error: "NEAR_INTENTS_AGENT_API_KEY not configured"
    };
  }
  const started = Date.now();
  const res = await fetch(`${BASE_URL}${pathname}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      "X-API-Key": API_KEY,
      ...(options.headers || {})
    }
  });
  let body = null;
  try {
    body = await res.json();
  } catch {
    body = null;
  }
  return {
    ok: res.ok,
    status: res.status,
    latencyMs: Date.now() - started,
    endpoint: `${BASE_URL}${pathname}`,
    mode: "live-near-agent-api",
    provider: getProviderKind(),
    body
  };
}

export async function verifyNearConnection() {
  if (!API_KEY) {
    return {
      ok: true,
      mode: "local-policy-simulation",
      provider: "local-simulation",
      apiBase: BASE_URL,
      note: "Set NEAR_INTENTS_AGENT_API_KEY (and optionally NEAR_INTENTS_BASE_URL=https://www.usetidepool.tech) to enable live API calls."
    };
  }
  // Tidepool exposes /v0/tokens publicly with zero sign-up; official API uses /v1/network
  if (isTidepool()) {
    const r = await apiFetch("/v0/tokens");
    const tokens = Array.isArray(r.body) ? r.body : [];
    return {
      ok: r.ok,
      status: r.status,
      latencyMs: r.latencyMs,
      endpoint: r.endpoint,
      mode: r.mode,
      provider: r.provider,
      tokenCount: tokens.length,
      sampleAssets: tokens.slice(0, 4).map((t) => t.assetId || t.symbol || t)
    };
  }
  return apiFetch("/v1/network");
}

export async function getScheduledExecutions(agentId = AGENT_ID) {
  if (!API_KEY || !agentId) {
    return {
      ok: true,
      mode: getAgentMode(),
      provider: getProviderKind(),
      executions: [],
      note: "Set NEAR_INTENTS_AGENT_API_KEY and NEAR_INTENTS_AGENT_ID to query /v1/agents/{id}/executions/scheduled."
    };
  }
  return apiFetch(`/v1/agents/${encodeURIComponent(agentId)}/executions/scheduled`);
}

export async function prepareOwnerAction(actionType, payload = {}) {
  const allowed = new Set(["agent_freeze", "agent_unfreeze", "execution_cancel", "policy_update"]);
  if (!allowed.has(actionType)) {
    throw new Error(`UNSUPPORTED_OWNER_ACTION:${actionType}`);
  }
  const envelope = {
    type: actionType,
    provider: getProviderKind(),
    status: "PENDING_SIGNATURE",
    preparedAt: new Date().toISOString(),
    payload
  };
  if (!API_KEY || !AGENT_ID) {
    return {
      ok: true,
      mode: getAgentMode(),
      actionType,
      ...envelope,
      note: payload?.signature
        ? "Owner signature bound to policy action locally. Add NEAR_INTENTS_AGENT_ID to forward to live endpoint."
        : "Prepared locally. Sign with MetaMask personal_sign or WebAuthn passkey."
    };
  }
  const res = await apiFetch(`/v1/agents/${encodeURIComponent(AGENT_ID)}/owner-actions`, {
    method: "POST",
    body: JSON.stringify({ type: actionType, payload })
  });
  return { ...res, actionType };
}

export function getStatusSummary() {
  const hasKey = Boolean(API_KEY);
  const hasAgentId = Boolean(AGENT_ID);
  if (hasKey && hasAgentId) {
    return {
      mode: "live-near-agent-api",
      executionMode: "live-agent-scoped",
      agentConfigured: true,
      label: "Mode: live NEAR Agent API (agent active)",
      sublabel: "Live official API key and agent ID active."
    };
  }
  if (hasKey) {
    return {
      mode: "live-near-agent-api",
      executionMode: "network-live-payouts-simulated",
      agentConfigured: false,
      label: "Mode: live NEAR Agent API (network)",
      sublabel: "Agent not configured; payouts remain simulated."
    };
  }
  return {
    mode: "local-policy-simulation",
    executionMode: "local-simulation",
    agentConfigured: false,
    label: "Mode: local-policy-simulation",
    sublabel: "Policy rules are enforced locally until an API key is attached."
  };
}
