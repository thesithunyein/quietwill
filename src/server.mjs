import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  createState,
  deposit,
  checkIn,
  setFrozen,
  queuePayouts,
  cancelExecution,
  executeDuePayouts,
  getHeirView,
  serializeOwnerState
} from "./policy.mjs";
import { getAgentMode, getDepositInfo, buildPolicyPayload, verifyNearConnection, getScheduledExecutions } from "./agent.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const HTML_PATH = path.join(__dirname, "..", "web", "index.html");
const APP_HTML_PATH = path.join(__dirname, "..", "web", "app.html");
const PORT = Number(process.env.PORT || 3099);

let lastOwnerSignature = null;

let state = createState({
  owner: "0xOwner00000000000000000000000000000000001",
  heirs: [
    { address: "0x1111111111111111111111111111111111111111", label: "Alice (Spouse)", shareBps: 6000 },
    { address: "0x2222222222222222222222222222222222222222", label: "Bob (Sibling)", shareBps: 4000 }
  ],
  checkInCadenceMs: 30 * 24 * 60 * 60 * 1000,
  timelockMs: 15 * 1000,
  initialBalanceMicroUsdt: 5000_000000n
});

function sendJson(res, code, body) {
  res.writeHead(code, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(body));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let raw = "";
    req.on("data", (chunk) => (raw += chunk));
    req.on("end", () => {
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new Error("INVALID_JSON"));
      }
    });
    req.on("error", reject);
  });
}

function fullPayload() {
  return {
    agent: getDepositInfo(state.policyHash),
    ownerSignature: lastOwnerSignature,
    nearPolicyPayload: buildPolicyPayload(state.plan),
    state: serializeOwnerState(state)
  };
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
  const pathname = url.pathname;

  try {
    if (req.method === "GET" && (pathname === "/app" || pathname === "/app/" || pathname === "/app.html")) {
      const html = fs.readFileSync(APP_HTML_PATH, "utf8");
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      return res.end(html);
    }

    if (req.method === "GET" && (pathname === "/" || pathname === "/index.html")) {
      const html = fs.readFileSync(HTML_PATH, "utf8");
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      return res.end(html);
    }


    if (req.method === "GET" && pathname === "/api/agent/status") {
      const status = await verifyNearConnection();
      const scheduled = await getScheduledExecutions();
      return sendJson(res, 200, { ...status, scheduled });
    }

    if (req.method === "GET" && pathname === "/api/agent/policy-payload") {
      return sendJson(res, 200, {
        mode: getAgentMode(),
        policyHash: state.policyHash,
        policy: buildPolicyPayload(state.plan)
      });
    }

    if (req.method === "POST" && pathname === "/api/signature") {
      const body = await readBody(req);
      if (!body.signature || !body.method) {
        return sendJson(res, 400, { error: "SIGNATURE_AND_METHOD_REQUIRED" });
      }
      lastOwnerSignature = {
        method: String(body.method),
        signer: String(body.signer || state.plan.owner),
        policyHash: state.policyHash,
        signature: String(body.signature).slice(0, 180),
        signedAt: new Date().toISOString()
      };
      state.events.unshift({
        ts: Date.now(),
        type: "POLICY_SIGNED",
        actor: `${lastOwnerSignature.method} (${lastOwnerSignature.signer.slice(0, 10)}...)`,
        message: `Owner signed policy ${state.policyHash.slice(0, 12)}...`
      });
      return sendJson(res, 200, fullPayload());
    }

    if (req.method === "GET" && pathname === "/api/state") {
      return sendJson(res, 200, fullPayload());
    }

    if (req.method === "GET" && pathname.startsWith("/api/heir/")) {
      const addr = decodeURIComponent(pathname.replace("/api/heir/", ""));
      return sendJson(res, 200, getHeirView(state, addr));
    }

    if (req.method === "POST" && pathname === "/api/plan") {
      const body = await readBody(req);
      state = createState({
        owner: body.owner || state.plan.owner,
        heirs: body.heirs,
        checkInCadenceMs: Number(body.checkInCadenceMs || 30 * 24 * 60 * 60 * 1000),
        timelockMs: Number(body.timelockMs || 15000),
        initialBalanceMicroUsdt: BigInt(Math.round(Number(body.initialUsdt || 5000) * 1e6))
      });
      return sendJson(res, 200, fullPayload());
    }

    if (req.method === "POST" && pathname === "/api/deposit") {
      const body = await readBody(req);
      deposit(state, BigInt(Math.round(Number(body.amountUsdt || 0) * 1e6)));
      return sendJson(res, 200, fullPayload());
    }

    if (req.method === "POST" && pathname === "/api/checkin") {
      checkIn(state, state.plan.owner);
      return sendJson(res, 200, fullPayload());
    }

    if (req.method === "POST" && pathname === "/api/freeze") {
      const body = await readBody(req);
      const next = typeof body.frozen === "boolean" ? body.frozen : !state.frozen;
      setFrozen(state, state.plan.owner, next);
      return sendJson(res, 200, fullPayload());
    }

    if (req.method === "POST" && pathname === "/api/trigger") {
      const body = await readBody(req);
      // Demo helper: simulate missed check-in clock advancement
      const simNow = state.lastCheckInMs + state.plan.checkInCadenceMs + 1000;
      const override = body.badDestination ? [String(body.badDestination)] : null;
      const effectiveNow = body.useRealClock ? Date.now() : simNow;
      if (!override && effectiveNow > Date.now()) {
        state.lastCheckInMs = Date.now() - state.plan.checkInCadenceMs - 1000;
      }
      queuePayouts(state, Date.now(), override);
      return sendJson(res, 200, fullPayload());
    }

    if (req.method === "POST" && pathname === "/api/cancel") {
      const body = await readBody(req);
      cancelExecution(state, state.plan.owner, body.executionId);
      return sendJson(res, 200, fullPayload());
    }

    if (req.method === "POST" && pathname === "/api/execute") {
      const executed = executeDuePayouts(state, Date.now());
      return sendJson(res, 200, { ...fullPayload(), executedCount: executed.length });
    }

    return sendJson(res, 404, { error: "NOT_FOUND" });
  } catch (err) {
    return sendJson(res, 400, { error: err?.message || "BAD_REQUEST", ...fullPayload() });
  }
});

server.listen(PORT, () => {
  console.log(`Quietwill running at http://localhost:${PORT} (mode: ${getAgentMode()})`);
});
