import type { Config } from "@netlify/functions";
import { AUTH_VERSION, checkPassword, explainMismatch, issueToken, json, passwordConfigured } from "../lib/auth.mts";

export default async (req: Request) => {
  // GET /api/login: a health check that reveals nothing about the password,
  // only whether one is set and which version of this code is deployed.
  if (req.method === "GET") return json({ configured: passwordConfigured(), version: AUTH_VERSION });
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
    // Private diagnostic (Netlify function logs only): lengths and character
    // classes, never the characters themselves.
    console.log("login failed, password shapes:", JSON.stringify(explainMismatch(password)));
    await new Promise((r) => setTimeout(r, 600)); // slow down guessing
    return json({ error: "That password is not right." }, 401);
  }
  return json(issueToken());
};

export const config: Config = {
  path: "/api/login",
  method: ["GET", "POST"],
  rateLimit: { windowLimit: 10, windowSize: 60, aggregateBy: ["ip", "domain"] },
};
