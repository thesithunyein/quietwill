import { createState, serializeOwnerState } from "./policy.mjs";
import { getDepositInfo, buildPolicyPayload } from "./agent.mjs";

const globalStore = globalThis.__quietwillStore || {
  lastOwnerSignature: null,
  state: createState({
    owner: "0xOwner00000000000000000000000000000000001",
    heirs: [
      { address: "0x1111111111111111111111111111111111111111", label: "Maya Lin", shareBps: 6000 },
      { address: "0x2222222222222222222222222222222222222222", label: "Liam Chen", shareBps: 4000 }
    ],
    checkInCadenceMs: 30 * 24 * 60 * 60 * 1000,
    timelockMs: 15 * 1000,
    initialBalanceMicroUsdt: 25000_000000n
  })
};
globalThis.__quietwillStore = globalStore;

export function getStore() {
  return globalStore;
}

export function fullPayload() {
  const { state, lastOwnerSignature } = globalStore;
  return {
    runtime: "vercel-serverless",
    agent: getDepositInfo(state.policyHash),
    ownerSignature: lastOwnerSignature,
    nearPolicyPayload: buildPolicyPayload(state.plan),
    state: serializeOwnerState(state)
  };
}

export async function parseBody(req) {
  if (req.body && typeof req.body === "object") return req.body;
  if (typeof req.body === "string" && req.body.trim()) return JSON.parse(req.body);
  return {};
}
