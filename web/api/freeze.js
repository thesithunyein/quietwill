import { setFrozen } from "./_core/policy.mjs";
import { loadStore, saveStore, fullPayload, parseBody } from "./_core/store.mjs";
export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "METHOD_NOT_ALLOWED" });
  const body = await parseBody(req);
  const { state } = await loadStore();
  const next = typeof body.frozen === "boolean" ? body.frozen : !state.frozen;
  setFrozen(state, state.plan.owner, next);
  await saveStore();
  return res.status(200).json(fullPayload());
}
