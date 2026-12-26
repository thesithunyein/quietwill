import { executeDuePayouts } from "./_core/policy.mjs";
import { loadStore, saveStore, fullPayload } from "./_core/store.mjs";
export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "METHOD_NOT_ALLOWED" });
  try {
    const { state } = await loadStore();
    const executed = executeDuePayouts(state, Date.now());
    await saveStore();
    return res.status(200).json({ ...fullPayload(), executedCount: executed.length });
  } catch (err) {
    return res.status(400).json({ error: err?.message || "EXECUTE_FAILED", ...fullPayload() });
  }
}
