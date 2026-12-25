import crypto from "node:crypto";

export function normalizeAddr(addr) {
  return String(addr || "").trim().toLowerCase();
}

export function hashPolicy(plan) {
  const canonical = JSON.stringify({
    owner: normalizeAddr(plan.owner),
    heirs: plan.heirs.map((h) => ({
      address: normalizeAddr(h.address),
      label: h.label,
      shareBps: h.shareBps
    })),
    checkInCadenceMs: plan.checkInCadenceMs,
    timelockMs: plan.timelockMs,
    asset: plan.asset
  });
  return "0x" + crypto.createHash("sha256").update(canonical).digest("hex");
}

function logEvent(state, type, detail, now = Date.now()) {
  state.events.unshift({
    id: state.events.length + 1,
    timestampMs: now,
    type,
    detail
  });
}

export function createState({
  owner,
  heirs,
  checkInCadenceMs = 30 * 24 * 60 * 60 * 1000,
  timelockMs = 60 * 1000,
  asset = "BSC:USDT",
  initialBalanceMicroUsdt = 1000_000000n,
  now = Date.now()
}) {
  if (!owner || !normalizeAddr(owner)) {
    throw new Error("INVALID_OWNER");
  }
  if (!Array.isArray(heirs) || heirs.length === 0) {
    throw new Error("INVALID_HEIRS");
  }
  if (checkInCadenceMs <= 0 || timelockMs <= 0) {
    throw new Error("INVALID_TIMING");
  }

  const seen = new Set();
  let sumBps = 0;
  const cleanHeirs = heirs.map((h, idx) => {
    const addr = normalizeAddr(h.address);
    if (!addr || seen.has(addr)) throw new Error("DUPLICATE_OR_EMPTY_HEIR");
    seen.add(addr);
    const bps = Number(h.shareBps);
    if (!Number.isInteger(bps) || bps <= 0) throw new Error("INVALID_SHARE_BPS");
    sumBps += bps;
    return {
      address: h.address.trim(),
      label: String(h.label || `Heir ${idx + 1}`).trim(),
      shareBps: bps
    };
  });

  if (sumBps !== 10000) {
    throw new Error(`SHARES_MUST_SUM_10000: got ${sumBps}`);
  }

  const plan = {
    owner: owner.trim(),
    heirs: cleanHeirs,
    checkInCadenceMs: Number(checkInCadenceMs),
    timelockMs: Number(timelockMs),
    asset
  };

  const state = {
    plan,
    policyHash: hashPolicy(plan),
    confidentialBalanceMicroUsdt: BigInt(initialBalanceMicroUsdt),
    lastCheckInMs: now,
    frozen: false,
    nextExecutionId: 1,
    executions: [],
    events: []
  };

  logEvent(
    state,
    "PLAN_SIGNED",
    `Owner policy locked (${cleanHeirs.length} heirs, timelock ${Math.round(plan.timelockMs / 1000)}s, hash ${state.policyHash.slice(0, 12)}...)`,
    now
  );
  return state;
}

export function deposit(state, amountMicroUsdt, now = Date.now()) {
  const amt = BigInt(amountMicroUsdt);
  if (amt <= 0n) throw new Error("INVALID_DEPOSIT");
  state.confidentialBalanceMicroUsdt += amt;
  logEvent(state, "DEPOSIT", `Credited ${(Number(amt) / 1e6).toFixed(2)} USDT to confidential balance`, now);
  return state;
}

export function checkIn(state, actor, now = Date.now()) {
  if (normalizeAddr(actor) !== normalizeAddr(state.plan.owner)) {
    throw new Error("NOT_OWNER");
  }
  state.lastCheckInMs = now;
  logEvent(state, "CHECK_IN", "Owner check-in recorded; countdown reset", now);
  return state;
}

export function setFrozen(state, actor, frozen, now = Date.now()) {
  if (normalizeAddr(actor) !== normalizeAddr(state.plan.owner)) {
    throw new Error("NOT_OWNER");
  }
  state.frozen = Boolean(frozen);
  logEvent(state, state.frozen ? "FROZEN" : "UNFROZEN", state.frozen ? "Owner froze agent: all payouts blocked" : "Owner unfroze agent", now);
  return state;
}

export function queuePayouts(state, now = Date.now(), overrideDestinations = null) {
  if (state.frozen) {
    throw new Error("AGENT_FROZEN");
  }
  const deadlineMs = state.lastCheckInMs + state.plan.checkInCadenceMs;
  if (now < deadlineMs) {
    throw new Error("CHECKIN_NOT_MISSED");
  }

  const allowlist = new Set(state.plan.heirs.map((h) => normalizeAddr(h.address)));
  const targets = overrideDestinations
    ? overrideDestinations.map((addr) => String(addr).trim())
    : state.plan.heirs.map((h) => h.address);

  // Hard policy leash: EVERY destination must be on the owner-signed heir allowlist
  for (const dest of targets) {
    if (!allowlist.has(normalizeAddr(dest))) {
      logEvent(state, "POLICY_BLOCKED", `Blocked non-heir destination ${dest} (ALLOWLIST_VIOLATION)`, now);
      throw new Error("ALLOWLIST_VIOLATION");
    }
  }

  const available = state.confidentialBalanceMicroUsdt;
  if (available <= 0n) {
    throw new Error("EMPTY_BALANCE");
  }

  const activeQueued = state.executions.some((ex) => ex.status === "QUEUED");
  if (activeQueued) {
    throw new Error("PAYOUTS_ALREADY_QUEUED");
  }

  let allocated = 0n;
  const created = [];
  for (let i = 0; i < state.plan.heirs.length; i++) {
    const heir = state.plan.heirs[i];
    const dest = targets[i] || heir.address;
    let shareAmt = (available * BigInt(heir.shareBps)) / 10000n;
    allocated += shareAmt;
    created.push({
      id: state.nextExecutionId++,
      heirAddress: dest,
      heirLabel: heir.label,
      shareBps: heir.shareBps,
      amountMicroUsdt: shareAmt,
      queuedAtMs: now,
      releaseAtMs: now + state.plan.timelockMs,
      status: "QUEUED",
      txRef: null
    });
  }

  // Assign any rounding dust to the first heir so total payout == 100% of balance
  const dust = available - allocated;
  if (dust > 0n && created.length > 0) {
    created[0].amountMicroUsdt += dust;
  }

  state.executions.push(...created);
  logEvent(
    state,
    "PAYOUTS_QUEUED",
    `Queued ${created.length} heir payouts under ${Math.round(state.plan.timelockMs / 1000)}s timelock_ms`,
    now
  );
  return created;
}

export function cancelExecution(state, actor, executionId, now = Date.now()) {
  if (normalizeAddr(actor) !== normalizeAddr(state.plan.owner)) {
    throw new Error("NOT_OWNER");
  }
  const ex = state.executions.find((item) => item.id === Number(executionId));
  if (!ex) throw new Error("EXECUTION_NOT_FOUND");
  if (ex.status !== "QUEUED") throw new Error("NOT_CANCELABLE");
  ex.status = "CANCELLED";
  ex.cancelledAtMs = now;
  logEvent(state, "EXECUTION_CANCELLED", `Owner cancelled queued payout #${ex.id} (${ex.heirLabel}) during timelock`, now);
  return ex;
}

export function executeDuePayouts(state, now = Date.now()) {
  if (state.frozen) {
    throw new Error("AGENT_FROZEN");
  }
  const allowlist = new Set(state.plan.heirs.map((h) => normalizeAddr(h.address)));
  const executed = [];
  for (const ex of state.executions) {
    if (ex.status !== "QUEUED") continue;
    if (!allowlist.has(normalizeAddr(ex.heirAddress))) {
      throw new Error("ALLOWLIST_VIOLATION");
    }
    if (now < ex.releaseAtMs) {
      throw new Error("TIMELOCK_ACTIVE");
    }
    if (state.confidentialBalanceMicroUsdt < ex.amountMicroUsdt) {
      throw new Error("INSUFFICIENT_BALANCE");
    }
    state.confidentialBalanceMicroUsdt -= ex.amountMicroUsdt;
    ex.status = "COMPLETED";
    ex.completedAtMs = now;
    ex.txRef = "qw_" + crypto.createHash("sha256").update(`${state.policyHash}:${ex.id}:${now}`).digest("hex").slice(0, 16);
    executed.push(ex);
    logEvent(
      state,
      "PAYOUT_COMPLETED",
      `Released ${(Number(ex.amountMicroUsdt) / 1e6).toFixed(2)} USDT to ${ex.heirLabel} (${ex.txRef})`,
      now
    );
  }
  return executed;
}

// Strict privacy isolation: caller sees ONLY their own share and claim status
export function getHeirView(state, address) {
  const norm = normalizeAddr(address);
  const heir = state.plan.heirs.find((h) => normalizeAddr(h.address) === norm);
  if (!heir) {
    return {
      authorized: false,
      message: "Address is not listed in the owner-signed policy."
    };
  }
  const myExecs = state.executions
    .filter((ex) => normalizeAddr(ex.heirAddress) === norm)
    .map((ex) => ({
      id: ex.id,
      status: ex.status,
      amountUsdt: (Number(ex.amountMicroUsdt) / 1e6).toFixed(2),
      releaseAtMs: ex.releaseAtMs,
      txRef: ex.txRef
    }));

  return {
    authorized: true,
    heirLabel: heir.label,
    sharePct: (heir.shareBps / 100).toFixed(2) + "%",
    frozen: state.frozen,
    executions: myExecs
  };
}

export function serializeOwnerState(state, now = Date.now()) {
  const nextDueMs = state.lastCheckInMs + state.plan.checkInCadenceMs;
  return {
    plan: state.plan,
    policyHash: state.policyHash,
    confidentialBalanceUsdt: (Number(state.confidentialBalanceMicroUsdt) / 1e6).toFixed(2),
    lastCheckInMs: state.lastCheckInMs,
    nextDueMs,
    checkInMissed: now >= nextDueMs,
    frozen: state.frozen,
    executions: state.executions.map((ex) => ({
      id: ex.id,
      heirAddress: ex.heirAddress,
      heirLabel: ex.heirLabel,
      shareBps: ex.shareBps,
      amountUsdt: (Number(ex.amountMicroUsdt) / 1e6).toFixed(2),
      queuedAtMs: ex.queuedAtMs,
      releaseAtMs: ex.releaseAtMs,
      status: ex.status,
      txRef: ex.txRef
    })),
    events: state.events.slice(0, 20)
  };
}
