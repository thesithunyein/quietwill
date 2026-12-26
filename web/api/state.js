import { loadStore, fullPayload } from "./_core/store.mjs";
export default async function handler(req, res) {
  await loadStore();
  return res.status(200).json(fullPayload());
}
