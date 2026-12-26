import { verifyNearConnection, getScheduledExecutions, getStatusSummary } from "../_core/agent.mjs";
import { getStorageMode } from "../_core/store.mjs";
export default async function handler(req, res) {
  const summary = getStatusSummary();
  const status = await verifyNearConnection();
  const scheduled = await getScheduledExecutions();
  return res.status(200).json({
    runtime: "vercel-serverless",
    storage: getStorageMode(),
    mode: summary.mode,
    executionMode: summary.executionMode,
    agentConfigured: summary.agentConfigured,
    statusLabel: summary.label,
    statusNote: summary.sublabel,
    ...status,
    scheduled
  });
}
