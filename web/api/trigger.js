import { queuePayouts } from "./_core/policy.mjs";
import { loadStore, saveStore, fullPayload, parseBody } from "./_core/store.mjs";
export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "METHOD_NOT_ALLOWED" });
  try {
    const body = await parseBody(req);
    const { state } = await loadStore();
    const override = body.badDestination ? [String(body.badDestination)] : null;
    if (!override && !body.useRealClock) {
      state.lastCheckInMs = Date.now() - state.plan.checkInCadenceMs - 1000;
    }
    queuePayouts(state, Date.now(), override);
    await saveStore();
    return res.status(200).json(fullPayload());
  } catch (err) {
    return res.status(400).json({ error: err?.message || "BLOCKED", ...fullPayload() });
  }
}
