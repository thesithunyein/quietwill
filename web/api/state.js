import { fullPayload } from "./_core/store.mjs";
export default function handler(req, res) {
  return res.status(200).json(fullPayload());
}
