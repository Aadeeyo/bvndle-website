// Serves the site with copy edited in the admin panel.
//
// Static files are served exactly as deployed. When a page or script has
// edited copy, this swaps the new text into the exact byte ranges recorded at
// build time. If anything here fails, Netlify bypasses the function and the
// original page is served (onError: "bypass").
import type { Config, Context } from "@netlify/edge-functions";
import { getStore } from "@netlify/blobs";
import INDEX from "../generated/copy-index.js";
import { applyCopy, hasEdits } from "../lib/apply-copy.js";
import { SECURITY_HEADERS } from "../lib/security-headers.js";

type Entry = [string, number, number, string, string];
const index = INDEX as unknown as Record<string, Entry[]>;

type Published = { version: number; updatedAt: string; values: Record<string, string> };
const EMPTY: Published = { version: 0, updatedAt: "", values: {} };

// Overrides are cached per edge instance for a few seconds.
const TTL_MS = 5000;
let cached: { at: number; etag?: string; data: Published } = { at: 0, data: EMPTY };

async function published(): Promise<Published> {
  if (Date.now() - cached.at < TTL_MS) return cached.data;
  try {
    const store = getStore({ name: "site-copy", consistency: "strong" });
    const res = await store.getWithMetadata("published", { type: "json", etag: cached.etag });
    if (res === null) cached = { at: Date.now(), data: EMPTY };
    else if (res.data === null) cached.at = Date.now(); // unchanged since last read
    else cached = { at: Date.now(), etag: res.etag, data: res.data as Published };
  } catch (err) {
    console.error("could not read copy overrides", err);
    cached.at = Date.now(); // keep serving the last good copy
  }
  return cached.data;
}

function fileFor(pathname: string): string {
  let p = decodeURIComponent(pathname).replace(/^\/+/, "");
  if (p === "" || p.endsWith("/")) return p + "index.html";
  if (/\.(html|js)$/.test(p)) return p;
  return p + "/index.html";
}

// small memo so busy pages are not re-spliced on every request
const memo = new Map<string, string>();

export default async (req: Request, context: Context) => {
  if (req.method !== "GET") return;
  const url = new URL(req.url);

  const { values, version } = await published();
  let file = fileFor(url.pathname);
  if (index[file] ? !hasEdits(index[file], values) : !hasEdits(index["404.html"], values)) return;

  const res = await context.next();
  if (res.status === 404) file = "404.html";
  else if (res.status !== 200) return res;
  const entries = index[file];
  if (!hasEdits(entries, values)) return res;
  const type = res.headers.get("content-type") || "";
  if (!/html|javascript/.test(type)) return res;

  const source = await res.text();
  const memoKey = `${context.deploy?.id}|${file}|${version}|${source.length}`;
  let body = memo.get(memoKey);
  if (body === undefined) {
    const out = applyCopy(source, entries, values);
    if (out.skipped) console.warn(`${file}: ${out.skipped} edit(s) skipped because the source changed`);
    body = out.body;
    if (memo.size > 100) memo.clear();
    memo.set(memoKey, body);
  }

  const headers = new Headers(res.headers);
  headers.delete("content-length");
  headers.delete("etag");
  headers.set("cache-control", "public, max-age=0, must-revalidate");
  headers.set("x-copy-version", String(version));
  for (const [k, v] of Object.entries(SECURITY_HEADERS)) headers.set(k, v);
  return new Response(body, { status: res.status, headers });
};

export const config: Config = {
  path: "/*",
  excludedPath: ["/assets/*", "/css/*", "/admin", "/admin/*", "/api/*", "/.netlify/*", "/favicon.ico"],
  onError: "bypass",
};
