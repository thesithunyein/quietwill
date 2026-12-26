import { verifyNearConnection, getScheduledExecutions } from "../_core/agent.mjs";
import { getStorageMode } from "../_core/store.mjs";
export default async function handler(req, res) {
  const status = await verifyNearConnection();
  const scheduled = await getScheduledExecutions();
  return res.status(200).json({
    runtime: "vercel-serverless",
    storage: getStorageMode(),
    ...status,
    scheduled
  });
}
