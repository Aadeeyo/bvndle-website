// Run: deno run --allow-read --import-map=tests/import_map.json tests/edge.test.ts (after npm run build)
import handler from "../netlify/edge-functions/copy.ts";
import { state } from "./mock-blobs.js";
import INDEX from "../netlify/generated/copy-index.js";
const SITE = new URL("../dist/", import.meta.url).pathname;
(globalThis as any).Netlify = { env: { get: () => undefined } };
const ctx = (file: string, status = 200) => ({
  deploy: { id: "d1" },
  next: async () => new Response(Deno.readTextFileSync(SITE + file), { status, headers: { "content-type": file.endsWith(".js") ? "application/javascript" : "text/html; charset=UTF-8", etag: '"abc"' } }),
});
const assert = (c: unknown, m: string) => { if (!c) throw new Error("FAIL " + m); console.log("ok", m); };
const find = (file: string, text: string) => (INDEX as any)[file].find((e: any) => e[3] === text || e[3].includes(text))[0];

// 1. no edits: function steps aside
let r = await handler(new Request("https://x/for-you/"), ctx("for-you/index.html") as any);
assert(r === undefined, "no edits -> untouched (undefined)");

// 2. publish edits to a page, a shared nav item and a script
const kH1 = find("for-you/index.html", "Do what you love.");
const kNav = find("for-you/index.html", "Where to spend");
const kJs = find("js/pages/for-you.js", "Not enough yet. Keep earning.");
state.value = { version: 7, updatedAt: "", values: { [kH1]: "Live your life & <smile>.", [kNav]: "Spend here", [kJs]: "Almost! Keep 'earning'." } };
await new Promise((res) => setTimeout(res, 5100)); // let the 5s cache expire
r = await handler(new Request("https://x/for-you/"), ctx("for-you/index.html") as any) as Response;
const html = await r.text();
assert(html.includes('class="fy-h1">Live your life &amp; &lt;smile&gt;. <em>'), "page text replaced + escaped");
assert(html.includes(">Spend here</a>"), "shared nav item replaced");
assert(r.headers.get("x-copy-version") === "7" && !r.headers.get("etag"), "headers: version set, etag dropped");
// shared nav applies on other pages too
r = await handler(new Request("https://x/about/"), ctx("about/index.html") as any) as Response;
assert((await r.text()).includes(">Spend here</a>"), "shared nav edit applies on /about/");
// script
r = await handler(new Request("https://x/js/pages/for-you.js?v=1"), ctx("js/pages/for-you.js") as any) as Response;
const js = await r.text();
assert(js.includes("'Almost! Keep \\'earning\\'.'"), "script string replaced + escaped");
new Function(js); // still valid JS
assert(true, "script still parses");
// ?original bypass
r = await handler(new Request("https://x/for-you/?original"), ctx("for-you/index.html") as any) as Response;
assert((await r.text()).includes(">Spend here</a>"), "?original no longer reveals the pre-edit page");
assert(r.headers.get("content-security-policy")?.includes("frame-ancestors 'none'") && r.headers.get("x-frame-options") === "DENY", "edited pages carry security headers");
// page without edits after edits elsewhere: returns origin response unchanged
r = await handler(new Request("https://x/js/v4.js"), ctx("js/v4.js") as any) as any;
assert(r === undefined, "file without edits is not touched");
// cache: many requests, few blob reads
const before = state.reads;
for (let i = 0; i < 20; i++) await handler(new Request("https://x/for-you/"), ctx("for-you/index.html") as any);
assert(state.reads - before <= 1, `blob reads cached (${state.reads - before} reads for 20 requests)`);
// unknown path -> 404 page gets shared edits
r = await handler(new Request("https://x/nope/"), ctx("404.html", 404) as any) as Response;
assert(r.status === 404 && (await r.text()).includes(">Spend here</a>"), "404 page gets shared edits");
// stale index (file changed after build): edit skipped, page still served
r = await handler(new Request("https://x/for-you/"), { deploy: { id: "d2" }, next: async () => new Response("<html>changed</html>", { headers: { "content-type": "text/html" } }) } as any) as Response;
assert((await r.text()) === "<html>changed</html>", "stale source served unchanged");
