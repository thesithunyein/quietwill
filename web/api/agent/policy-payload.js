import { getProviderKind, getStatusSummary, buildPolicyPayload } from "../_core/agent.mjs";
import { loadStore, getStorageMode } from "../_core/store.mjs";
export default async function handler(req, res) {
  const { state } = await loadStore();
  const summary = getStatusSummary();
  return res.status(200).json({
    runtime: "vercel-serverless",
    storage: getStorageMode(),
    provider: getProviderKind(),
    mode: summary.mode,
    executionMode: summary.executionMode,
    agentConfigured: summary.agentConfigured,
    statusLabel: summary.label,
    statusNote: summary.sublabel,
    policyHash: state.policyHash,
    policy: buildPolicyPayload(state.plan)
  });
}
