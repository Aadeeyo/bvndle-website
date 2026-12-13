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
export const AUTH_VERSION = "5";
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

export function checkPassword(given: string): boolean {
  const real = Netlify.env.get("ADMIN_PASSWORD");
  if (!real || typeof given !== "string") return false;
  return timingSafeEqual(sha(tidy(given)), sha(tidy(real)));
}

// The editor's name, typed at sign-in, is carried inside the signed token so
// every publish can be credited to whoever made it.
export const cleanName = (s: unknown) =>
  String(s ?? "").normalize("NFKC").replace(/[\u0000-\u001F\u007F]/g, "").replace(/\s+/g, " ").trim().slice(0, 60);

export function issueToken(name = ""): { token: string; expiresAt: string; name: string } {
  const exp = Date.now() + SESSION_HOURS * 3600_000;
  const n = cleanName(name);
  const payload = b64(JSON.stringify({ exp, n }));
  const sig = b64(createHmac("sha256", secret()).update(payload).digest());
  return { token: `${payload}.${sig}`, expiresAt: new Date(exp).toISOString(), name: n };
}

export type Session = { name: string };

export function verify(req: Request): Session | null {
  const h = req.headers.get("authorization") || "";
  const token = h.startsWith("Bearer ") ? h.slice(7) : "";
  const [payload, sig] = token.split(".");
  if (!payload || !sig) return null;
  try {
    const want = createHmac("sha256", secret()).update(payload).digest();
    const got = Buffer.from(sig, "base64url");
    if (got.length !== want.length || !timingSafeEqual(got, want)) return null;
    const { exp, n } = JSON.parse(Buffer.from(payload, "base64url").toString());
    return typeof exp === "number" && exp > Date.now() ? { name: cleanName(n) } : null;
  } catch {
    return null;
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
