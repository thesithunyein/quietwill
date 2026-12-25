import { executeDuePayouts } from "./_core/policy.mjs";
import { getStore, fullPayload } from "./_core/store.mjs";
export default function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "METHOD_NOT_ALLOWED" });
  try {
    const { state } = getStore();
    const executed = executeDuePayouts(state, Date.now());
    return res.status(200).json({ ...fullPayload(), executedCount: executed.length });
  } catch (err) {
    return res.status(400).json({ error: err?.message || "EXECUTE_FAILED", ...fullPayload() });
  }
}
