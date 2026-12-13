// Copy API for the admin panel.
//
//   GET  /api/copy                    current published copy edits
//   GET  /api/copy/manifest           every editable piece of copy (original text)
//   PUT  /api/copy                    publish a new set of edits { baseVersion, values, note }
//   GET  /api/copy/history            past versions (newest first)
//   GET  /api/copy/history?version=N  the edits in one past version
//   POST /api/copy/restore            publish a past version again { version, baseVersion }
//
// Storage (Netlify Blobs, store "site-copy"):
//   published          { version, updatedAt, note, values: { key: text } }
//   history/00000012   a copy of each published version
import type { Config } from "@netlify/functions";
import { getStore } from "@netlify/blobs";
import { json, verify } from "../lib/auth.mts";
import MANIFEST from "../generated/copy-manifest.js";

type Published = { version: number; updatedAt: string; note: string; values: Record<string, string> };
const EMPTY: Published = { version: 0, updatedAt: "", note: "", values: {} };
const HISTORY_KEEP = 200;

const store = () => getStore({ name: "site-copy", consistency: "strong" });
const hkey = (v: number) => `history/${String(v).padStart(8, "0")}`;

async function current() {
  const res = await store().getWithMetadata("published", { type: "json" });
  return { data: (res?.data as Published) || EMPTY, etag: res?.etag };
}

function cleanValues(input: unknown): Record<string, string> | null {
  if (!input || typeof input !== "object" || Array.isArray(input)) return null;
  const out: Record<string, string> = {};
  const entries = Object.entries(input as Record<string, unknown>);
  if (entries.length > 20000) return null;
  for (const [k, v] of entries) {
    if (typeof v !== "string" || k.length > 400 || v.length > 10000) return null;
    out[k] = v;
  }
  return out;
}

async function publish(values: Record<string, string>, note: string, baseVersion: number) {
  const { data: cur, etag } = await current();
  if (cur.version !== baseVersion) return json({ error: "conflict", current: cur }, 409);
  const next: Published = {
    version: cur.version + 1,
    updatedAt: new Date().toISOString(),
    note: String(note || "").slice(0, 200),
    values,
  };
  const s = store();
  const meta = { metadata: { version: next.version, updatedAt: next.updatedAt, note: next.note, count: Object.keys(values).length } };
  const res = etag
    ? await s.setJSON("published", next, { ...meta, onlyIfMatch: etag })
    : await s.setJSON("published", next, { ...meta, onlyIfNew: true });
  if (!res.modified) return json({ error: "conflict", current: (await current()).data }, 409);
  await s.setJSON(hkey(next.version), next, meta);
  // trim old history
  const { blobs } = await s.list({ prefix: "history/" });
  const old = blobs.map((b) => b.key).sort().slice(0, Math.max(0, blobs.length - HISTORY_KEEP));
  await Promise.all(old.map((k) => s.delete(k)));
  return json(next);
}

export default async (req: Request) => {
  if (!verify(req)) return json({ error: "Please sign in again." }, 401);
  const url = new URL(req.url);
  const route = url.pathname.replace(/\/+$/, "");

  try {
    if (route === "/api/copy" && req.method === "GET") return json((await current()).data);
    if (route === "/api/copy/manifest" && req.method === "GET") return json(MANIFEST);

    if (route === "/api/copy" && req.method === "PUT") {
      const body = await req.json().catch(() => null);
      const values = cleanValues(body?.values);
      if (!values || typeof body?.baseVersion !== "number") return json({ error: "Bad request" }, 400);
      return await publish(values, body.note, body.baseVersion);
    }

    if (route === "/api/copy/history" && req.method === "GET") {
      const s = store();
      const v = url.searchParams.get("version");
      if (v) {
        const data = await s.get(hkey(Number(v)), { type: "json" });
        return data ? json(data) : json({ error: "Not found" }, 404);
      }
      const { blobs } = await s.list({ prefix: "history/" });
      const keys = blobs.map((b) => b.key).sort().reverse().slice(0, 50);
      const items = await Promise.all(keys.map(async (k) => (await s.getMetadata(k))?.metadata));
      return json(items.filter(Boolean));
    }

    if (route === "/api/copy/restore" && req.method === "POST") {
      const body = await req.json().catch(() => null);
      if (typeof body?.version !== "number" || typeof body?.baseVersion !== "number") return json({ error: "Bad request" }, 400);
      const old = (await store().get(hkey(body.version), { type: "json" })) as Published | null;
      if (!old) return json({ error: "That version no longer exists." }, 404);
      return await publish(old.values, `Restored version ${body.version}`, body.baseVersion);
    }
  } catch (err) {
    console.error(err);
    return json({ error: "Something went wrong saving the copy. Try again." }, 500);
  }
  return json({ error: "Not found" }, 404);
};

export const config: Config = {
  path: ["/api/copy", "/api/copy/manifest", "/api/copy/history", "/api/copy/restore"],
};
