import test from "node:test";
import assert from "node:assert/strict";
import {
  createState,
  deposit,
  checkIn,
  setFrozen,
  queuePayouts,
  cancelExecution,
  executeDuePayouts,
  getHeirView
} from "../src/policy.mjs";

const OWNER = "0xOwner00000000000000000000000000000000001";
const ALICE = "0x1111111111111111111111111111111111111111";
const BOB = "0x2222222222222222222222222222222222222222";
const CAROL = "0x3333333333333333333333333333333333333333";
const ROGUE = "0x9999999999999999999999999999999999999999";

function makeBase(now = 1_000_000) {
  return createState({
    owner: OWNER,
    heirs: [
      { address: ALICE, label: "Alice", shareBps: 6000 },
      { address: BOB, label: "Bob", shareBps: 4000 }
    ],
    checkInCadenceMs: 10_000,
    timelockMs: 5_000,
    initialBalanceMicroUsdt: 1_000_000_000n,
    now
  });
}

test("creates plan with deterministic policyHash", () => {
  const s1 = makeBase(1000);
  const s2 = makeBase(2000);
  assert.match(s1.policyHash, /^0x[0-9a-f]{64}$/);
  assert.equal(s1.policyHash, s2.policyHash);
});

test("rejects shares that do not sum to 10000", () => {
  assert.throws(
    () =>
      createState({
        owner: OWNER,
        heirs: [{ address: ALICE, label: "Alice", shareBps: 9000 }],
        now: 1000
      }),
    /SHARES_MUST_SUM_10000/
  );
});

test("rejects duplicate heir addresses", () => {
  assert.throws(
    () =>
      createState({
        owner: OWNER,
        heirs: [
          { address: ALICE, label: "A1", shareBps: 5000 },
          { address: ALICE.toUpperCase(), label: "A2", shareBps: 5000 }
        ],
        now: 1000
      }),
    /DUPLICATE_OR_EMPTY_HEIR/
  );
});

test("deposit increases confidential balance", () => {
  const s = makeBase(1000);
  deposit(s, 500_000_000n, 2000);
  assert.equal(s.confidentialBalanceMicroUsdt, 1_500_000_000n);
});

test("owner-only checkIn resets countdown and rejects non-owner", () => {
  const s = makeBase(1000);
  assert.throws(() => checkIn(s, ALICE, 5000), /NOT_OWNER/);
  checkIn(s, OWNER, 9000);
  assert.equal(s.lastCheckInMs, 9000);
});

test("blocks queueing payouts before check-in deadline expires", () => {
  const s = makeBase(1000);
  assert.throws(() => queuePayouts(s, 10_999), /CHECKIN_NOT_MISSED/);
});

test("hard allowlist blocks non-heir destination", () => {
  const s = makeBase(1000);
  assert.throws(() => queuePayouts(s, 12_000, [ROGUE]), /ALLOWLIST_VIOLATION/);
  assert.equal(s.executions.length, 0);
});

test("distributes exact integer shares with zero dust loss", () => {
  const s = createState({
    owner: OWNER,
    heirs: [
      { address: ALICE, label: "A", shareBps: 3333 },
      { address: BOB, label: "B", shareBps: 3333 },
      { address: CAROL, label: "C", shareBps: 3334 }
    ],
    checkInCadenceMs: 1000,
    timelockMs: 2000,
    initialBalanceMicroUsdt: 1_000_001n,
    now: 0
  });
  const queued = queuePayouts(s, 2000);
  const total = queued.reduce((acc, q) => acc + q.amountMicroUsdt, 0n);
  assert.equal(total, 1_000_001n);
});

test("timelock_ms prevents premature payout execution", () => {
  const s = makeBase(1000);
  queuePayouts(s, 12_000);
  assert.throws(() => executeDuePayouts(s, 16_999), /TIMELOCK_ACTIVE/);
  assert.equal(s.confidentialBalanceMicroUsdt, 1_000_000_000n);
});

test("owner can cancel queued payout during timelock", () => {
  const s = makeBase(1000);
  const [first] = queuePayouts(s, 12_000);
  cancelExecution(s, OWNER, first.id, 13_000);
  assert.equal(first.status, "CANCELLED");
  const executed = executeDuePayouts(s, 18_000);
  assert.equal(executed.length, 1);
  assert.equal(s.confidentialBalanceMicroUsdt, 600_000_000n);
});

test("freeze blocks both queueing and executing payouts", () => {
  const s = makeBase(1000);
  setFrozen(s, OWNER, true, 5000);
  assert.throws(() => queuePayouts(s, 12_000), /AGENT_FROZEN/);
  setFrozen(s, OWNER, false, 12_000);
  queuePayouts(s, 12_000);
  setFrozen(s, OWNER, true, 13_000);
  assert.throws(() => executeDuePayouts(s, 20_000), /AGENT_FROZEN/);
});

test("completes full heir payout after timelock and isolates heir views", () => {
  const s = makeBase(1000);
  queuePayouts(s, 12_000);

  // Heir privacy check: Alice sees ONLY Alice's share, never Bob or total balance
  const aliceView = getHeirView(s, ALICE);
  assert.equal(aliceView.authorized, true);
  assert.equal(aliceView.sharePct, "60.00%");
  assert.equal(aliceView.executions.length, 1);
  assert.equal(aliceView.executions[0].amountUsdt, "600.00");
  assert.equal("confidentialBalanceUsdt" in aliceView, false);

  const rogueView = getHeirView(s, ROGUE);
  assert.equal(rogueView.authorized, false);

  const done = executeDuePayouts(s, 17_000);
  assert.equal(done.length, 2);
  assert.equal(s.confidentialBalanceMicroUsdt, 0n);
  assert.ok(done[0].txRef && done[1].txRef);
});


import { buildPolicyPayload, prepareOwnerAction, getDepositInfo } from "../src/agent.mjs";

test("buildPolicyPayload outputs confidential NEAR Intents policy shape", () => {
  const s = createState({
    owner: "0xOwner00000000000000000000000000000000001",
    heirs: [
      { address: "0x1111111111111111111111111111111111111111", label: "Alice", shareBps: 6000 },
      { address: "0x2222222222222222222222222222222222222222", label: "Bob", shareBps: 4000 }
    ],
    checkInCadenceMs: 30 * 24 * 60 * 60 * 1000,
    timelockMs: 15000,
    initialBalanceMicroUsdt: 1000_000000n
  });
  const payload = buildPolicyPayload(s.plan);
  assert.equal(payload.confidential, true);
  assert.equal(payload.timelock_ms, 15000);
  assert.deepEqual(payload.destinations, [
    "0x1111111111111111111111111111111111111111",
    "0x2222222222222222222222222222222222222222"
  ]);
  const info = getDepositInfo(s.policyHash);
  assert.equal(info.confidential, true);
});

test("prepareOwnerAction returns PENDING_SIGNATURE and rejects unknown action", async () => {
  const prep = await prepareOwnerAction("agent_freeze", { reason: "owner_override" });
  assert.equal(prep.ok, true);
  assert.equal(prep.status, "PENDING_SIGNATURE");
  assert.equal(prep.actionType, "agent_freeze");
  await assert.rejects(() => prepareOwnerAction("rug_pull", {}));
});


test("accepts single heir with 10000 bps", () => {
  const s = createState({
    owner: "0xOwner00000000000000000000000000000000001",
    heirs: [{ address: "0x1111111111111111111111111111111111111111", label: "Maya Lin", shareBps: 10000 }],
    checkInCadenceMs: 86400000,
    timelockMs: 10000,
    initialBalanceMicroUsdt: 100_000000n
  });
  assert.equal(s.plan.heirs.length, 1);
});

test("rejects 9999 bps share sum", () => {
  assert.throws(() => createState({
    owner: "0xOwner00000000000000000000000000000000001",
    heirs: [
      { address: "0x1111111111111111111111111111111111111111", label: "Maya Lin", shareBps: 5000 },
      { address: "0x2222222222222222222222222222222222222222", label: "Liam Chen", shareBps: 4999 }
    ],
    checkInCadenceMs: 86400000,
    timelockMs: 10000,
    initialBalanceMicroUsdt: 100_000000n
  }));
});

test("rejects 10001 bps share sum", () => {
  assert.throws(() => createState({
    owner: "0xOwner00000000000000000000000000000000001",
    heirs: [
      { address: "0x1111111111111111111111111111111111111111", label: "Maya Lin", shareBps: 6000 },
      { address: "0x2222222222222222222222222222222222222222", label: "Liam Chen", shareBps: 4001 }
    ],
    checkInCadenceMs: 86400000,
    timelockMs: 10000,
    initialBalanceMicroUsdt: 100_000000n
  }));
});

test("rejects empty heir list", () => {
  assert.throws(() => createState({
    owner: "0xOwner00000000000000000000000000000000001",
    heirs: [],
    checkInCadenceMs: 86400000,
    timelockMs: 10000,
    initialBalanceMicroUsdt: 100_000000n
  }));
});

test("rejects zero share bps", () => {
  assert.throws(() => createState({
    owner: "0xOwner00000000000000000000000000000000001",
    heirs: [
      { address: "0x1111111111111111111111111111111111111111", label: "Maya Lin", shareBps: 10000 },
      { address: "0x2222222222222222222222222222222222222222", label: "Liam Chen", shareBps: 0 }
    ],
    checkInCadenceMs: 86400000,
    timelockMs: 10000,
    initialBalanceMicroUsdt: 100_000000n
  }));
});

test("blocks mixed valid + outsider destination list", () => {
  const s = createState({
    owner: "0xOwner00000000000000000000000000000000001",
    heirs: [
      { address: "0x1111111111111111111111111111111111111111", label: "Maya Lin", shareBps: 6000 },
      { address: "0x2222222222222222222222222222222222222222", label: "Liam Chen", shareBps: 4000 }
    ],
    checkInCadenceMs: 1000,
    timelockMs: 5000,
    initialBalanceMicroUsdt: 100_000000n
  });
  assert.throws(() => queuePayouts(s, s.lastCheckInMs + 2000, [
    "0x1111111111111111111111111111111111111111",
    "0xDead00000000000000000000000000000000beef"
  ]));
});

test("timelock boundary blocks at releaseAtMs - 1 and executes at releaseAtMs", () => {
  const s = createState({
    owner: "0xOwner00000000000000000000000000000000001",
    heirs: [{ address: "0x1111111111111111111111111111111111111111", label: "Maya Lin", shareBps: 10000 }],
    checkInCadenceMs: 1000,
    timelockMs: 5000,
    initialBalanceMicroUsdt: 250_000000n
  });
  const qNow = s.lastCheckInMs + 2000;
  queuePayouts(s, qNow);
  const dueAt = s.executions[0].releaseAtMs;
  assert.throws(() => executeDuePayouts(s, dueAt - 1));
  const done = executeDuePayouts(s, dueAt);
  assert.equal(done.length, 1);
  assert.equal(s.confidentialBalanceMicroUsdt, 0n);
});

test("unfreeze allows queueing again after prior freeze", () => {
  const s = createState({
    owner: "0xOwner00000000000000000000000000000000001",
    heirs: [{ address: "0x1111111111111111111111111111111111111111", label: "Maya Lin", shareBps: 10000 }],
    checkInCadenceMs: 1000,
    timelockMs: 5000,
    initialBalanceMicroUsdt: 100_000000n
  });
  setFrozen(s, s.plan.owner, true);
  assert.throws(() => queuePayouts(s, s.lastCheckInMs + 2000));
  setFrozen(s, s.plan.owner, false);
  const q = queuePayouts(s, s.lastCheckInMs + 2000);
  assert.equal(q.length, 1);
});

test("getHeirView is case-insensitive and hides sibling heir details", () => {
  const s = createState({
    owner: "0xOwner00000000000000000000000000000000001",
    heirs: [
      { address: "0xAbCd111111111111111111111111111111111111", label: "Maya Lin", shareBps: 6000 },
      { address: "0x2222222222222222222222222222222222222222", label: "Liam Chen", shareBps: 4000 }
    ],
    checkInCadenceMs: 1000,
    timelockMs: 5000,
    initialBalanceMicroUsdt: 1000_000000n
  });
  const view = getHeirView(s, "0xabcd111111111111111111111111111111111111");
  assert.equal(view.authorized, true);
  assert.equal(view.heirLabel, "Maya Lin");
  assert.equal(JSON.stringify(view).includes("Liam"), false);
  assert.equal(JSON.stringify(view).includes("1000.00"), false);
});

test("getHeirView denies unlisted wallet without leaking vault data", () => {
  const s = createState({
    owner: "0xOwner00000000000000000000000000000000001",
    heirs: [{ address: "0x1111111111111111111111111111111111111111", label: "Maya Lin", shareBps: 10000 }],
    checkInCadenceMs: 1000,
    timelockMs: 5000,
    initialBalanceMicroUsdt: 500_000000n
  });
  const view = getHeirView(s, "0xDead00000000000000000000000000000000beef");
  assert.equal(view.authorized, false);
  assert.equal(JSON.stringify(view).includes("Maya"), false);
  assert.equal(JSON.stringify(view).includes("500"), false);
});

import { verifyNearConnection, getScheduledExecutions } from "../src/agent.mjs";

test("prepareOwnerAction supports all four documented owner actions", async () => {
  for (const act of ["agent_freeze", "agent_unfreeze", "execution_cancel", "policy_update"]) {
    const r = await prepareOwnerAction(act, { test: true });
    assert.equal(r.ok, true);
    assert.equal(r.actionType, act);
  }
});

test("verifyNearConnection and getScheduledExecutions label simulation fallback honestly", async () => {
  const conn = await verifyNearConnection();
  assert.equal(conn.ok, true);
  assert.equal(conn.mode, "local-policy-simulation");
  const sched = await getScheduledExecutions();
  assert.equal(sched.ok, true);
  assert.equal(sched.mode, "local-policy-simulation");
  assert.deepEqual(sched.executions, []);
});

import { getProviderKind } from "../src/agent.mjs";
import { getStorageMode } from "../web/api/_core/store.mjs";

test("getProviderKind and getStorageMode label local defaults honestly", () => {
  assert.equal(getProviderKind(), "local-simulation");
  assert.equal(getStorageMode(), "memory-ephemeral");
});

test("prepareOwnerAction binds owner signature metadata into envelope", async () => {
  const prep = await prepareOwnerAction("policy_update", {
    policyHash: "0xabc123",
    signer: "0x1111111111111111111111111111111111111111",
    signature: "0xsig_demo"
  });
  assert.equal(prep.ok, true);
  assert.equal(prep.actionType, "policy_update");
  assert.equal(prep.payload.signature, "0xsig_demo");
});
