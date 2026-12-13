// Sign-in for the copy admin.
//
// Each person has their own account (username + password), stored in Netlify
// Blobs (store "site-users", one entry per username). Passwords are kept only
// as scrypt hashes with a random salt.
//
// The ADMIN_PASSWORD environment variable is the built-in owner account,
// username "admin". It always works, so the owner can never be locked out,
// and it is how the first people get added.
//
// Roles: "owner" can add, change and remove people; "editor" can edit copy.
// Sessions are 12-hour HMAC-signed tokens. Every request re-checks the
// account, so removing someone or resetting their password signs them out.
import { createHash, createHmac, randomBytes, scrypt as scryptCb, timingSafeEqual } from "node:crypto";
import { getStore } from "@netlify/blobs";

const SESSION_HOURS = 12;
export const AUTH_VERSION = "6";
export const ADMIN_USER = "admin";

export type Role = "owner" | "editor";
export type User = {
  username: string;
  name: string;
  role: Role;
  hash: string; // scrypt, base64url
  salt: string;
  sv: number; // session version: bumped on reset/role change to end old sessions
  mustChange: boolean; // signed in with a temporary password
  createdAt: string;
  createdBy: string;
  lastLogin?: string;
};
export type Session = { username: string; name: string; role: Role; mustChange: boolean };

const secret = () => {
  const s = Netlify.env.get("SESSION_SECRET") || Netlify.env.get("ADMIN_PASSWORD");
  if (!s) throw new Error("ADMIN_PASSWORD is not set");
  return s;
};
const b64 = (b: Buffer | string) => Buffer.from(b).toString("base64url");
const sha = (s: string) => createHash("sha256").update(s).digest();

export const users = () => getStore({ name: "site-users", consistency: "strong" });
export const passwordConfigured = () => Boolean(Netlify.env.get("ADMIN_PASSWORD"));

// Forgive the usual copy-paste slips for the environment password: invisible
// characters, curly quotes, stray spaces, quotes or "NAME=" around the value.
const tidy = (s: string) =>
  s
    .normalize("NFKC")
    .replace(/[​-‍⁠﻿­]/g, "")
    .replace(/[‘’‚′]/g, "'")
    .replace(/[“”„″]/g, '"')
    .trim()
    .replace(/^ADMIN_PASSWORD\s*[=:]\s*/i, "")
    .replace(/^(["'])(.*)\1$/s, "$2")
    .trim();

export const cleanName = (s: unknown) =>
  String(s ?? "").normalize("NFKC").replace(/[\u0000-\u001F\u007F]/g, "").replace(/\s+/g, " ").trim().slice(0, 60);
export const cleanUsername = (s: unknown) => String(s ?? "").normalize("NFKC").trim().toLowerCase();
export const validUsername = (u: string) => /^[a-z0-9][a-z0-9._-]{1,31}$/.test(u) && u !== ADMIN_USER;

export function passwordProblem(p: unknown): string | null {
  if (typeof p !== "string" || !p) return "Enter a password.";
  if ([...p].length < 10) return "Use at least 10 characters.";
  if (p.length > 200) return "That password is too long.";
  return null;
}

const scrypt = (pw: string, salt: string) =>
  new Promise<Buffer>((res, rej) => scryptCb(pw.normalize("NFKC"), salt, 32, { N: 16384, r: 8, p: 1 }, (e, k) => (e ? rej(e) : res(k))));

export async function hashPassword(pw: string) {
  const salt = b64(randomBytes(16));
  return { salt, hash: b64(await scrypt(pw, salt)) };
}

export async function checkUserPassword(u: User | null, pw: unknown): Promise<boolean> {
  // Always do the work, so an unknown username takes as long as a wrong password.
  const got = await scrypt(typeof pw === "string" ? pw : "", u?.salt ?? "no-such-user-salt");
  if (!u || typeof pw !== "string") return false;
  const want = Buffer.from(u.hash, "base64url");
  return want.length === got.length && timingSafeEqual(got, want);
}

export function checkAdminPassword(given: unknown): boolean {
  const real = Netlify.env.get("ADMIN_PASSWORD");
  if (!real || typeof given !== "string") return false;
  return timingSafeEqual(sha(tidy(given)), sha(tidy(real)));
}

// Readable temporary password, e.g. "kite-4821-moss-7390".
const WORDS = "amber,brisk,cedar,delta,ember,fable,grove,harbor,iris,jade,kite,lumen,maple,nova,orbit,pearl,quill,river,sage,tide,umber,velvet,willow,zest,moss,coral,flint,heron,lotus,mango,olive,plume".split(",");
export function tempPassword() {
  const r = randomBytes(8);
  const n = (i: number) => String(r.readUInt16BE(i) % 10000).padStart(4, "0");
  return `${WORDS[r[0] % WORDS.length]}-${n(1)}-${WORDS[r[3] % WORDS.length]}-${n(4)}`;
}

export async function getUser(username: string): Promise<User | null> {
  if (!username || username === ADMIN_USER) return null;
  return ((await users().get(username, { type: "json" })) as User | null) ?? null;
}

export function issueToken(username: string, sv: number) {
  const exp = Date.now() + SESSION_HOURS * 3600_000;
  const payload = b64(JSON.stringify({ exp, u: username, sv }));
  const sig = b64(createHmac("sha256", secret()).update(payload).digest());
  return { token: `${payload}.${sig}`, expiresAt: new Date(exp).toISOString() };
}

export async function verify(req: Request): Promise<Session | null> {
  const h = req.headers.get("authorization") || "";
  const token = h.startsWith("Bearer ") ? h.slice(7) : "";
  const [payload, sig] = token.split(".");
  if (!payload || !sig) return null;
  try {
    const want = createHmac("sha256", secret()).update(payload).digest();
    const got = Buffer.from(sig, "base64url");
    if (got.length !== want.length || !timingSafeEqual(got, want)) return null;
    const { exp, u, sv } = JSON.parse(Buffer.from(payload, "base64url").toString());
    if (typeof exp !== "number" || exp <= Date.now() || typeof u !== "string") return null;
    if (u === ADMIN_USER) return { username: ADMIN_USER, name: "Admin", role: "owner", mustChange: false };
    const user = await getUser(u);
    if (!user || user.sv !== sv) return null; // removed, or password reset since
    return { username: user.username, name: user.name, role: user.role, mustChange: user.mustChange };
  } catch {
    return null;
  }
}

export const publicUser = (u: User) => ({
  username: u.username, name: u.name, role: u.role, mustChange: u.mustChange,
  createdAt: u.createdAt, createdBy: u.createdBy, lastLogin: u.lastLogin || "",
});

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
