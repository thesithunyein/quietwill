import { createState, serializeOwnerState } from "./policy.mjs";
import { getDepositInfo, buildPolicyPayload, getStatusSummary } from "./agent.mjs";

const KV_URL = (process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL || "").replace(/\/+$/, "");
const KV_TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || "";
const KV_KEY = process.env.QUIETWILL_KV_KEY || "quietwill:vault:default";

function defaultState() {
  return createState({
    owner: "0xOwner00000000000000000000000000000000001",
    heirs: [
      { address: "0x1111111111111111111111111111111111111111", label: "Maya Lin", shareBps: 6000 },
      { address: "0x2222222222222222222222222222222222222222", label: "Liam Chen", shareBps: 4000 }
    ],
    checkInCadenceMs: 30 * 24 * 60 * 60 * 1000,
    timelockMs: 15 * 1000,
    initialBalanceMicroUsdt: 25000_000000n
  });
}

const globalStore = globalThis.__quietwillStore || {
  lastOwnerSignature: null,
  lastOwnerAction: null,
  state: defaultState()
};
globalThis.__quietwillStore = globalStore;

export function getStorageMode() {
  return KV_URL && KV_TOKEN ? "upstash-redis-kv" : "memory-ephemeral";
}

function serializeForKv(store) {
  return JSON.stringify({
    lastOwnerSignature: store.lastOwnerSignature,
    lastOwnerAction: store.lastOwnerAction,
    state: {
      ...store.state,
      confidentialBalanceMicroUsdt: store.state.confidentialBalanceMicroUsdt.toString(),
      executions: store.state.executions.map((ex) => ({
        ...ex,
        amountMicroUsdt: ex.amountMicroUsdt.toString()
      }))
    }
  });
}

function hydrateFromKv(raw) {
  if (!raw || typeof raw !== "string") return null;
  const parsed = JSON.parse(raw);
  if (!parsed || !parsed.state) return null;
  return {
    lastOwnerSignature: parsed.lastOwnerSignature || null,
    lastOwnerAction: parsed.lastOwnerAction || null,
    state: {
      ...parsed.state,
      confidentialBalanceMicroUsdt: BigInt(parsed.state.confidentialBalanceMicroUsdt || "0"),
      executions: (parsed.state.executions || []).map((ex) => ({
        ...ex,
        amountMicroUsdt: BigInt(ex.amountMicroUsdt || "0")
      }))
    }
  };
}

export async function loadStore() {
  if (KV_URL && KV_TOKEN) {
    try {
      const res = await fetch(`${KV_URL}/get/${encodeURIComponent(KV_KEY)}`, {
        headers: { Authorization: `Bearer ${KV_TOKEN}` }
      });
      if (res.ok) {
        const json = await res.json();
        const hydrated = hydrateFromKv(json?.result);
        if (hydrated) {
          globalStore.lastOwnerSignature = hydrated.lastOwnerSignature;
          globalStore.lastOwnerAction = hydrated.lastOwnerAction;
          globalStore.state = hydrated.state;
        }
      }
    } catch {
      // Keep warm in-memory fallback on transient KV errors
    }
  }
  return globalStore;
}

export async function saveStore() {
  if (!(KV_URL && KV_TOKEN)) return false;
  try {
    const encoded = encodeURIComponent(serializeForKv(globalStore));
    const res = await fetch(`${KV_URL}/set/${encodeURIComponent(KV_KEY)}/${encoded}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${KV_TOKEN}` }
    });
    return res.ok;
  } catch {
    return false;
  }
}

export function getStore() {
  return globalStore;
}

export function fullPayload() {
  const { state, lastOwnerSignature, lastOwnerAction } = globalStore;
  return {
    runtime: "vercel-serverless",
    storage: getStorageMode(),
    statusSummary: getStatusSummary(),
    agent: getDepositInfo(state.policyHash),
    ownerSignature: lastOwnerSignature,
    ownerAction: lastOwnerAction,
    nearPolicyPayload: buildPolicyPayload(state.plan),
    state: serializeOwnerState(state)
  };
}

export async function parseBody(req) {
  if (req.body && typeof req.body === "object") return req.body;
  if (typeof req.body === "string" && req.body.trim()) return JSON.parse(req.body);
  return {};
}
