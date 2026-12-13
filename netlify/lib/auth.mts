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

// Forgive the usual copy-paste slips in the Netlify UI and password managers:
// invisible characters, look-alike Unicode, curly quotes from word processors,
// stray spaces or line breaks around the value, or quotes typed around it.
export const AUTH_VERSION = "4";
const tidy = (s: string) =>
  s
    .normalize("NFKC")
    .replace(/[\u200B-\u200D\u2060\uFEFF\u00AD]/g, "")
    .replace(/[\u2018\u2019\u201A\u2032]/g, "'")
    .replace(/[\u201C\u201D\u201E\u2033]/g, '"')
    .trim()
    .replace(/^ADMIN_PASSWORD\s*[=:]\s*/i, "") // the whole "NAME=value" line pasted as the value
    .replace(/^(["'])(.*)\1$/s, "$2")
    .trim();

// Shape of a value without its characters: safe for the private function log.
const shape = (s: string) => ({
  length: [...s].length,
  spaces: (s.match(/\s/g) || []).length,
  nonAscii: [...s].filter((c) => c.charCodeAt(0) > 126).length,
  upper: (s.match(/[A-Z]/g) || []).length,
  lower: (s.match(/[a-z]/g) || []).length,
  digits: (s.match(/[0-9]/g) || []).length,
  symbols: (s.match(/[^A-Za-z0-9\s]/g) || []).length,
});

export function explainMismatch(given: string) {
  const real = Netlify.env.get("ADMIN_PASSWORD") || "";
  return { typed: shape(tidy(String(given ?? ""))), stored: shape(tidy(real)), storedRaw: shape(real) };
}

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
