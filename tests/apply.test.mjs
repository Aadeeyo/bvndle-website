// Every piece of copy is replaced with hostile text; the result must still be
// valid JS / HTML and show exactly the new text.
import fs from "node:fs";
import assert from "node:assert/strict";
import * as acorn from "acorn";
import { parse } from "parse5";
import INDEX from "../netlify/generated/copy-index.js";
import { applyCopy } from "../netlify/lib/apply-copy.js";
import { extractHtml, extractJs } from "../scripts/extract.mjs";

const NASTY = `He said "hi" & it's \`${"$"}{x}\` <b>bold</b> \\ done\nline2`;
let files = 0, edits = 0;
for (const [file, entries] of Object.entries(INDEX)) {
  const src = fs.readFileSync(new URL(`../site/${file}`, import.meta.url), "utf8");
  const values = Object.fromEntries(entries.map((e) => [e[0], NASTY]));
  const { body, applied, skipped } = applyCopy(src, entries, values);
  assert.equal(skipped, 0, `${file}: skipped edits`);
  edits += applied; files++;
  if (file.endsWith(".js")) {
    const ast = acorn.parse(body, { ecmaVersion: "latest", sourceType: "script" }); // still valid JS
    // every edited string now holds exactly the new text
    const strings = [];
    (function walk(n) {
      if (!n || typeof n.type !== "string") return;
      if (n.type === "Literal" && typeof n.value === "string") strings.push(n.value);
      if (n.type === "TemplateElement") strings.push(n.value.cooked);
      for (const k in n) { const v = n[k]; if (Array.isArray(v)) v.forEach(walk); else if (v && typeof v.type === "string") walk(v); }
    })(ast);
    const escaped = NASTY.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    const occurrences = (needle) => strings.reduce((n, str) => n + str.split(needle).length - 1, 0);
    const plain = entries.filter((e) => e[4].startsWith("js:")).length;
    const inHtml = entries.filter((e) => e[4].startsWith("jsh:")).length;
    assert.equal(occurrences(NASTY), plain, `${file}: plain JS strings read back`);
    assert.equal(occurrences(escaped), inHtml, `${file}: JS HTML text read back`);
  } else {
    parse(body);
    // text nodes read back as the new text (whitespace-normalised)
    const items = extractHtml(body, file).filter((i) => i.kind === "text");
    const want = NASTY.replace(/\s+/g, " ").trim();
    const hits = items.filter((i) => i.text === want).length;
    const textEntries = entries.filter((e) => e[4] === "text").length;
    assert.equal(hits, textEntries, `${file}: ${hits}/${textEntries} text nodes read back`);
  }
  // no edits -> byte-identical
  assert.equal(applyCopy(src, entries, {}).body, src);
}
// a stale index entry is skipped, not applied
const [k, s, e, raw, kind] = INDEX["for-you/index.html"][5];
const out = applyCopy("x".repeat(e + 10), [[k, s, e, raw, kind]], { [k]: "new" });
assert.equal(out.skipped, 1);
console.log(`ok: ${edits} edits across ${files} files, all valid`);
