// NEAR Intents Agent API adapter (zero external dependencies, Node 20+ native fetch).
// Holds NEAR_INTENTS_AGENT_API_KEY strictly on the backend (never exposed to browsers).
// Works with official mainnet beta (https://api.agentsonintents.com) or a compatible
// testnet endpoint via NEAR_INTENTS_BASE_URL (e.g. Tidepool /v1).
// Falls back cleanly to clearly labeled local-policy-simulation mode when no key is set.

const BASE_URL = (process.env.NEAR_INTENTS_BASE_URL || "https://api.agentsonintents.com").replace(/\/+$/, "");
const API_KEY = process.env.NEAR_INTENTS_AGENT_API_KEY || "";
const AGENT_ID = process.env.NEAR_INTENTS_AGENT_ID || "";

export function getAgentMode() {
  return API_KEY ? "live-near-agent-api" : "local-policy-simulation";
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
  return {
    mode,
    apiBase: BASE_URL,
    agentId: AGENT_ID || null,
    asset: "BSC:USDT (BEP-20)",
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
      error: "NEAR_INTENTS_AGENT_API_KEY not configured"
    };
  }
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
  return { ok: res.ok, status: res.status, mode: "live-near-agent-api", body };
}

export async function verifyNearConnection() {
  if (!API_KEY) {
    return {
      ok: true,
      mode: "local-policy-simulation",
      apiBase: BASE_URL,
      note: "No NEAR_INTENTS_AGENT_API_KEY set; running local policy leash engine."
    };
  }
  return apiFetch("/v1/network");
}

export async function getScheduledExecutions(agentId = AGENT_ID) {
  if (!API_KEY || !agentId) {
    return {
      ok: true,
      mode: "local-policy-simulation",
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
  if (!API_KEY || !AGENT_ID) {
    return {
      ok: true,
      mode: "local-policy-simulation",
      status: "PENDING_SIGNATURE",
      actionType,
      payload,
      note: "Prepared locally. Sign with MetaMask personal_sign or WebAuthn passkey."
    };
  }
  return apiFetch(`/v1/agents/${encodeURIComponent(AGENT_ID)}/owner-actions`, {
    method: "POST",
    body: JSON.stringify({ type: actionType, payload })
  });
}
