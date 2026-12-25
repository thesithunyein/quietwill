// Honest NEAR Intents Agent API adapter.
// Uses NEAR_INTENTS_AGENT_API_KEY strictly on the backend (never sent to browsers).
// Falls back cleanly to a clearly labeled local-policy-simulation mode when no key is set.

const BASE_URL = process.env.NEAR_INTENTS_BASE_URL || "https://api.agentsonintents.com";
const API_KEY = process.env.NEAR_INTENTS_AGENT_API_KEY || "";

export function getAgentMode() {
  return API_KEY ? "live-near-agent-api" : "local-policy-simulation";
}

export function getDepositInfo(policyHash) {
  const mode = getAgentMode();
  return {
    mode,
    apiBase: BASE_URL,
    asset: "BSC:USDT (BEP-20)",
    confidential: true,
    depositAddress:
      mode === "live-near-agent-api"
        ? "Provisioned via NEAR Agent API /v1/agents/{id}/deposit"
        : `sim_qw_${policyHash.slice(2, 18)} (local demo deposit address)`
  };
}

export async function verifyNearConnection() {
  if (!API_KEY) {
    return { ok: true, mode: "local-policy-simulation", note: "No NEAR_INTENTS_AGENT_API_KEY set; running local policy leash engine." };
  }
  const res = await fetch(`${BASE_URL}/v1/network`, {
    headers: { "X-API-Key": API_KEY }
  });
  return { ok: res.ok, status: res.status, mode: "live-near-agent-api" };
}
