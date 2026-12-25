import { getHeirView } from "../_core/policy.mjs";
import { getStore } from "../_core/store.mjs";
export default function handler(req, res) {
  const { state } = getStore();
  const addr = String(req.query?.addr || "");
  return res.status(200).json(getHeirView(state, addr));
}
