import { cancelExecution } from "./_core/policy.mjs";
import { loadStore, saveStore, fullPayload, parseBody } from "./_core/store.mjs";
export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "METHOD_NOT_ALLOWED" });
  try {
    const body = await parseBody(req);
    const { state } = await loadStore();
    cancelExecution(state, state.plan.owner, body.executionId);
    await saveStore();
    return res.status(200).json(fullPayload());
  } catch (err) {
    return res.status(400).json({ error: err?.message || "CANCEL_FAILED", ...fullPayload() });
  }
}
