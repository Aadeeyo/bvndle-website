import type { Config } from "@netlify/functions";
import { checkPassword, issueToken, json, passwordConfigured } from "../lib/auth.mts";

export default async (req: Request) => {
  if (!passwordConfigured()) {
    return json({ error: "The admin password has not been set up yet. Add ADMIN_PASSWORD in Netlify, then redeploy." }, 503);
  }
  let password = "";
  try {
    ({ password } = await req.json());
  } catch {
    return json({ error: "Bad request" }, 400);
  }
  if (!checkPassword(password)) {
    await new Promise((r) => setTimeout(r, 600)); // slow down guessing
    return json({ error: "That password is not right." }, 401);
  }
  return json(issueToken());
};

export const config: Config = {
  path: "/api/login",
  method: "POST",
  rateLimit: { windowLimit: 10, windowSize: 60, aggregateBy: ["ip", "domain"] },
};
