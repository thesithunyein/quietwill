import { getAgentMode, buildPolicyPayload } from "../_core/agent.mjs";
import { getStore } from "../_core/store.mjs";
export default function handler(req, res) {
  const { state } = getStore();
  return res.status(200).json({
    runtime: "vercel-serverless",
    mode: getAgentMode(),
    policyHash: state.policyHash,
    policy: buildPolicyPayload(state.plan)
  });
}
