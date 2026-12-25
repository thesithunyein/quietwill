import { checkIn } from "./_core/policy.mjs";
import { getStore, fullPayload } from "./_core/store.mjs";
export default function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "METHOD_NOT_ALLOWED" });
  const { state } = getStore();
  checkIn(state, state.plan.owner);
  return res.status(200).json(fullPayload());
}
