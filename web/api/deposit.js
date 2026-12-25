import { deposit } from "./_core/policy.mjs";
import { getStore, fullPayload, parseBody } from "./_core/store.mjs";
export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "METHOD_NOT_ALLOWED" });
  const body = await parseBody(req);
  const { state } = getStore();
  deposit(state, BigInt(Math.round(Number(body.amountUsdt || 5000) * 1e6)));
  return res.status(200).json(fullPayload());
}
