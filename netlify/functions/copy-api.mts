// Copy API for the admin panel.
//
//   GET  /api/copy                    current published copy edits
//   GET  /api/copy/manifest           every editable piece of copy (original text)
//   PUT  /api/copy                    publish a new set of edits { baseVersion, values, note }
//   GET  /api/copy/history            past versions (newest first)
//   GET  /api/copy/history?version=N  the edits in one past version
//   POST /api/copy/restore            publish a past version again { version, baseVersion }
//   GET  /api/copy/changes            change log: every piece of copy changed, when and by whom
//   GET  /api/copy/draft              your unpublished draft (or null)
//   PUT  /api/copy/draft              save your draft { baseVersion, changes: { key: text | null } }
//   DELETE /api/copy/draft            throw your draft away
//   GET  /api/copy/drafts             everyone's drafts, with what they change
//   DELETE /api/copy/drafts/:username throw someone's draft away (owners only)
//
// Storage (Netlify Blobs, store "site-copy"):
//   published          { version, updatedAt, note, by, values: { key: text } }
//   history/00000012   a copy of each published version
//   changelog          { upTo, entries }: the change log, ready to serve
//   drafts/<username>  { baseVersion, updatedAt, name, changes }: unpublished edits,
//                      saved as people type. null means "back to the original".
import type { Config } from "@netlify/functions";
import { getStore } from "@netlify/blobs";
import { json, verify, type Session } from "../lib/auth.mts";
import MANIFEST from "../generated/copy-manifest.js";

type Published = { version: number; updatedAt: string; note: string; by?: string; user?: string; values: Record<string, string> };
const EMPTY: Published = { version: 0, updatedAt: "", note: "", by: "", values: {} };
const CHANGE_VERSIONS = 50; // how many publishes the change log looks back over

// key -> original text and where it is, for the change log
const ORIGINAL = new Map<string, { text: string; page: string; group: string }>();
for (const g of (MANIFEST as any).groups) for (const it of g.items) ORIGINAL.set(it.key, { text: it.text, page: g.label, group: g.id });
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

// What changed between two published versions, as before/after text.
function diff(prev: Record<string, string>, next: Record<string, string>) {
  const out: { key: string; page: string; group: string; from: string; to: string }[] = [];
  for (const key of new Set([...Object.keys(prev), ...Object.keys(next)])) {
    if (prev[key] === next[key]) continue;
    const o = ORIGINAL.get(key);
    out.push({
      key,
      page: o?.page ?? "Removed from the site",
      group: o?.group ?? "",
      from: prev[key] ?? o?.text ?? "",
      to: next[key] ?? o?.text ?? "",
    });
  }
  return out;
}

// ---------- drafts ----------
type Draft = { baseVersion: number; updatedAt: string; name: string; username: string; changes: Record<string, string | null> };
const dkey = (u: string) => `drafts/${u}`;

function cleanChanges(input: unknown): Record<string, string | null> | null {
  if (!input || typeof input !== "object" || Array.isArray(input)) return null;
  const out: Record<string, string | null> = {};
  const entries = Object.entries(input as Record<string, unknown>);
  if (entries.length > 20000) return null;
  for (const [k, v] of entries) {
    if (k.length > 400 || (v !== null && (typeof v !== "string" || v.length > 10000))) return null;
    out[k] = v as string | null;
  }
  return out;
}

// A draft as a list of before/after changes against what is live now.
function describeDraft(d: Draft, live: Record<string, string>) {
  const changes = Object.entries(d.changes).map(([key, to]) => {
    const o = ORIGINAL.get(key);
    return { key, page: o?.page ?? "Removed from the site", group: o?.group ?? "", from: live[key] ?? o?.text ?? "", to: to ?? o?.text ?? "" };
  }).filter((c) => c.from !== c.to);
  return { username: d.username, name: d.name, updatedAt: d.updatedAt, baseVersion: d.baseVersion, changes };
}

async function publish(values: Record<string, string>, note: string, baseVersion: number, session: Session) {
  const { data: cur, etag } = await current();
  if (cur.version !== baseVersion) return json({ error: "conflict", current: cur }, 409);
  const next: Published = {
    version: cur.version + 1,
    updatedAt: new Date().toISOString(),
    note: String(note || "").slice(0, 200),
    by: session.name,
    user: session.username,
    values,
  };
  const s = store();
  const changes = diff(cur.values, values);
  const changed = changes.length;
  const meta = { metadata: { version: next.version, updatedAt: next.updatedAt, note: next.note, by: next.by, changed, count: Object.keys(values).length } };
  const res = etag
    ? await s.setJSON("published", next, { ...meta, onlyIfMatch: etag })
    : await s.setJSON("published", next, { ...meta, onlyIfNew: true });
  if (!res.modified) return json({ error: "conflict", current: (await current()).data }, 409);
  const entry: LogEntry = { version: next.version, updatedAt: next.updatedAt, note: next.note, by: next.by || "", changes };
  await Promise.all([
    s.setJSON(hkey(next.version), next, meta),
    next.version > HISTORY_KEEP ? s.delete(hkey(next.version - HISTORY_KEEP)) : null, // trim old history
    addToLog(entry).catch((err) => console.error("change log not updated", err)), // rebuilt on next read if this fails
    s.delete(dkey(session.username)).catch(() => {}), // published, so the draft is done
  ]);
  return json(next);
}

// ---------- change log ----------
type LogEntry = { version: number; updatedAt: string; note: string; by: string; changes: ReturnType<typeof diff> };
type Log = { upTo: number; entries: LogEntry[] };

async function addToLog(entry: LogEntry) {
  const s = store();
  for (let attempt = 0; attempt < 3; attempt++) {
    const res = await s.getWithMetadata("changelog", { type: "json" });
    const log = res?.data as Log | undefined;
    if (!log || log.upTo !== entry.version - 1) return; // out of step: the next read rebuilds it
    const next: Log = { upTo: entry.version, entries: [entry, ...log.entries].slice(0, CHANGE_VERSIONS) };
    if ((await s.setJSON("changelog", next, { onlyIfMatch: res!.etag })).modified) return;
  }
}

// Rebuild the log by comparing each saved version with the one before it.
// Only needed once, or if a publish could not update the log.
async function rebuildLog(upTo: number): Promise<Log> {
  const s = store();
  const keys = [];
  for (let v = Math.max(1, upTo - CHANGE_VERSIONS); v <= upTo; v++) keys.push(hkey(v));
  const versions = (await Promise.all(keys.map((k) => s.get(k, { type: "json" })))).filter(Boolean) as Published[];
  const entries: LogEntry[] = [];
  for (let i = versions.length - 1; i >= 0; i--) {
    const v = versions[i];
    const prev = versions[i - 1];
    if (!prev && v.version !== 1) continue; // no earlier version left to compare with
    entries.push({ version: v.version, updatedAt: v.updatedAt, note: v.note, by: v.by || "", changes: diff(prev?.values ?? {}, v.values) });
  }
  const log = { upTo, entries: entries.slice(0, CHANGE_VERSIONS) };
  await s.setJSON("changelog", log).catch(() => {});
  return log;
}

export default async (req: Request) => {
  const session = await verify(req);
  if (!session) return json({ error: "Please sign in again." }, 401);
  if (session.mustChange) return json({ error: "Choose your own password first." }, 403);
  const url = new URL(req.url);
  const route = url.pathname.replace(/\/+$/, "");

  try {
    if (route === "/api/copy" && req.method === "GET") return json((await current()).data);
    if (route === "/api/copy/manifest" && req.method === "GET") {
      // Asked for by fingerprint: the browser may keep it (privately) for good,
      // since a new fingerprint is used whenever the site's text changes.
      const res = json(MANIFEST);
      if (url.searchParams.get("id") === (MANIFEST as any).id) res.headers.set("cache-control", "private, max-age=31536000, immutable");
      return res;
    }

    if (route === "/api/copy" && req.method === "PUT") {
      const body = await req.json().catch(() => null);
      const values = cleanValues(body?.values);
      if (!values || typeof body?.baseVersion !== "number") return json({ error: "Bad request" }, 400);
      return await publish(values, body.note, body.baseVersion, session);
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

    if (route === "/api/copy/changes" && req.method === "GET") {
      const [log, { data: cur }] = await Promise.all([store().get("changelog", { type: "json" }) as Promise<Log | null>, current()]);
      return json((log && log.upTo === cur.version ? log : await rebuildLog(cur.version)).entries);
    }

    if (route === "/api/copy/draft") {
      const s = store();
      if (req.method === "GET") return json((await s.get(dkey(session.username), { type: "json" })) ?? null);
      if (req.method === "DELETE") { await s.delete(dkey(session.username)); return json({ ok: true }); }
      if (req.method === "PUT") {
        const body = await req.json().catch(() => null);
        const changes = cleanChanges(body?.changes);
        if (!changes || typeof body?.baseVersion !== "number") return json({ error: "Bad request" }, 400);
        if (!Object.keys(changes).length) { await s.delete(dkey(session.username)); return json(null); }
        const draft: Draft = { baseVersion: body.baseVersion, updatedAt: new Date().toISOString(), name: session.name, username: session.username, changes };
        await s.setJSON(dkey(session.username), draft);
        return json({ updatedAt: draft.updatedAt });
      }
    }

    if (route === "/api/copy/drafts" && req.method === "GET") {
      const s = store();
      const [{ blobs }, { data: cur }] = await Promise.all([s.list({ prefix: "drafts/" }), current()]);
      const drafts = (await Promise.all(blobs.map((b) => s.get(b.key, { type: "json" })))).filter(Boolean) as Draft[];
      return json(drafts.map((d) => describeDraft(d, cur.values)).filter((d) => d.changes.length)
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)));
    }

    const dm = route.match(/^\/api\/copy\/drafts\/([^/]+)$/);
    if (dm && req.method === "DELETE") {
      const u = decodeURIComponent(dm[1]).toLowerCase();
      if (u !== session.username && session.role !== "owner") return json({ error: "Only owners can discard someone else's draft." }, 403);
      await store().delete(dkey(u));
      return json({ ok: true });
    }

    if (route === "/api/copy/restore" && req.method === "POST") {
      const body = await req.json().catch(() => null);
      if (typeof body?.version !== "number" || typeof body?.baseVersion !== "number") return json({ error: "Bad request" }, 400);
      const old = (await store().get(hkey(body.version), { type: "json" })) as Published | null;
      if (!old) return json({ error: "That version no longer exists." }, 404);
      return await publish(old.values, `Restored version ${body.version}`, body.baseVersion, session);
    }
  } catch (err) {
    console.error(err);
    return json({ error: "Something went wrong saving the copy. Try again." }, 500);
  }
  return json({ error: "Not found" }, 404);
};

export const config: Config = {
  path: [
    "/api/copy", "/api/copy/manifest", "/api/copy/history", "/api/copy/restore", "/api/copy/changes",
    "/api/copy/draft", "/api/copy/drafts", "/api/copy/drafts/:username",
  ],
};
