import { prepareOwnerAction, buildPolicyPayload } from "./_core/agent.mjs";
import { loadStore, saveStore, fullPayload, parseBody } from "./_core/store.mjs";
export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "METHOD_NOT_ALLOWED" });
  const body = await parseBody(req);
  if (!body.signature || !body.method) {
    return res.status(400).json({ error: "SIGNATURE_AND_METHOD_REQUIRED" });
  }
  const store = await loadStore();
  store.lastOwnerSignature = {
    method: String(body.method),
    signer: String(body.signer || store.state.plan.owner),
    policyHash: store.state.policyHash,
    signature: String(body.signature).slice(0, 180),
    signedAt: new Date().toISOString()
  };
  const ownerAction = await prepareOwnerAction("policy_update", {
    policyHash: store.state.policyHash,
    policy: buildPolicyPayload(store.state.plan),
    signature: store.lastOwnerSignature.signature,
    signer: store.lastOwnerSignature.signer,
    method: store.lastOwnerSignature.method
  });
  store.lastOwnerAction = ownerAction;
  store.state.events.unshift({
    ts: Date.now(),
    type: "POLICY_SIGNED",
    actor: `${store.lastOwnerSignature.method} (${store.lastOwnerSignature.signer.slice(0, 10)}...)`,
    message: `Owner signed policy ${store.state.policyHash.slice(0, 12)}... -> owner_action:${ownerAction.actionType}`
  });
  await saveStore();
  return res.status(200).json(fullPayload());
}
