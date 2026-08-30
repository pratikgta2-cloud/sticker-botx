import { VercelRequest, VercelResponse } from "@vercel/node";
import exportSecretsHandler from "./_admin/export-secrets.js";

export default async function handler(req: VercelRequest, res: VercelResponse) {
  return exportSecretsHandler(req, res);
}
