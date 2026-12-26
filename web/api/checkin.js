import { checkIn } from "./_core/policy.mjs";
import { loadStore, saveStore, fullPayload } from "./_core/store.mjs";
export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "METHOD_NOT_ALLOWED" });
  const { state } = await loadStore();
  checkIn(state, state.plan.owner);
  await saveStore();
  return res.status(200).json(fullPayload());
}
