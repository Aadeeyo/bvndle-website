// Password login for the copy admin. The password lives in the ADMIN_PASSWORD
// environment variable; sessions are short-lived HMAC-signed tokens.
import { createHash, createHmac, timingSafeEqual } from "node:crypto";

const SESSION_HOURS = 12;

const secret = () => {
  const s = Netlify.env.get("SESSION_SECRET") || Netlify.env.get("ADMIN_PASSWORD");
  if (!s) throw new Error("ADMIN_PASSWORD is not set");
  return s;
};
const b64 = (b: Buffer | string) => Buffer.from(b).toString("base64url");
const sha = (s: string) => createHash("sha256").update(s).digest();

export const passwordConfigured = () => Boolean(Netlify.env.get("ADMIN_PASSWORD"));

// Forgive the usual copy-paste slips in the Netlify UI: stray spaces or line
// breaks around the value, or quotes typed around it.
const tidy = (s: string) => s.trim().replace(/^(["'])(.*)\1$/s, "$2");

export function checkPassword(given: string): boolean {
  const real = Netlify.env.get("ADMIN_PASSWORD");
  if (!real || typeof given !== "string") return false;
  return timingSafeEqual(sha(tidy(given)), sha(tidy(real)));
}

export function issueToken(): { token: string; expiresAt: string } {
  const exp = Date.now() + SESSION_HOURS * 3600_000;
  const payload = b64(JSON.stringify({ exp }));
  const sig = b64(createHmac("sha256", secret()).update(payload).digest());
  return { token: `${payload}.${sig}`, expiresAt: new Date(exp).toISOString() };
}

export function verify(req: Request): boolean {
  const h = req.headers.get("authorization") || "";
  const token = h.startsWith("Bearer ") ? h.slice(7) : "";
  const [payload, sig] = token.split(".");
  if (!payload || !sig) return false;
  try {
    const want = createHmac("sha256", secret()).update(payload).digest();
    const got = Buffer.from(sig, "base64url");
    if (got.length !== want.length || !timingSafeEqual(got, want)) return false;
    const { exp } = JSON.parse(Buffer.from(payload, "base64url").toString());
    return typeof exp === "number" && exp > Date.now();
  } catch {
    return false;
  }
}

export const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json",
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
      "content-security-policy": "default-src 'none'; frame-ancestors 'none'",
      "referrer-policy": "no-referrer",
    },
  });
