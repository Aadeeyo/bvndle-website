// POST /api/login  { username, password }  ->  { token, expiresAt, user }
// GET  /api/login  health check: whether the owner password is set, code version
import type { Config } from "@netlify/functions";
import {
  ADMIN_USER, AUTH_VERSION, checkAdminPassword, checkUserPassword, cleanUsername, getUser,
  issueToken, json, passwordConfigured, users,
} from "../lib/auth.mts";

const wrong = async () => {
  await new Promise((r) => setTimeout(r, 600)); // slow down guessing
  return json({ error: "That username or password is not right." }, 401);
};

export default async (req: Request) => {
  if (req.method === "GET") return json({ configured: passwordConfigured(), version: AUTH_VERSION });
  if (!passwordConfigured()) {
    return json({ error: "The admin password has not been set up yet. Add ADMIN_PASSWORD in Netlify, then redeploy." }, 503);
  }
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") return json({ error: "Bad request" }, 400);
  const username = cleanUsername(body.username);
  const password = body.password;

  if (username === ADMIN_USER) {
    if (!checkAdminPassword(password)) return wrong();
    return json({ ...issueToken(ADMIN_USER, 0), user: { username: ADMIN_USER, name: "Admin", role: "owner", mustChange: false } });
  }

  const user = await getUser(username);
  if (!(await checkUserPassword(user, password)) || !user) return wrong();
  user.lastLogin = new Date().toISOString();
  await users().setJSON(user.username, user).catch(() => {});
  return json({
    ...issueToken(user.username, user.sv),
    user: { username: user.username, name: user.name, role: user.role, mustChange: user.mustChange },
  });
};

export const config: Config = {
  path: "/api/login",
  method: ["GET", "POST"],
  rateLimit: { windowLimit: 10, windowSize: 60, aggregateBy: ["ip", "domain"] },
};
