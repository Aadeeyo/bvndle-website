// Removes comments from the files that get deployed, so internal notes
// (names, client feedback, TODOs) never reach visitors. The source files in
// site/ keep their comments for whoever maintains the site.
import { parse } from "parse5";
import * as acorn from "acorn";

// Cut [start, end) ranges out of a string, replacing each with `fill(range)`.
function cut(src, ranges, fill) {
  ranges.sort((a, b) => a.start - b.start);
  let out = "", pos = 0;
  for (const r of ranges) {
    if (r.start < pos) continue;
    out += src.slice(pos, r.start) + fill(r);
    pos = r.end;
  }
  return out + src.slice(pos);
}

export function stripHtml(html) {
  const doc = parse(html, { sourceCodeLocationInfo: true });
  const ranges = [];
  (function walk(n) {
    if (n.nodeName === "#comment" && n.sourceCodeLocation) {
      ranges.push({ start: n.sourceCodeLocation.startOffset, end: n.sourceCodeLocation.endOffset });
    }
    (n.childNodes || []).forEach(walk);
    if (n.content) walk(n.content);
  })(doc);
  // a comment alone on its line takes the whole line with it
  for (const r of ranges) {
    let a = r.start, b = r.end;
    while (a > 0 && (html[a - 1] === " " || html[a - 1] === "\t")) a--;
    while (b < html.length && (html[b] === " " || html[b] === "\t")) b++;
    if ((a === 0 || html[a - 1] === "\n") && html[b] === "\n") { r.start = a; r.end = b + 1; }
  }
  return cut(html, ranges, () => "");
}

export function stripJs(code) {
  const ranges = [];
  acorn.parse(code, {
    ecmaVersion: "latest", sourceType: "script", allowHashBang: true,
    onComment: (block, text, start, end) => ranges.push({ start, end, block, nl: /[\n\r\u2028\u2029]/.test(text) }),
  });
  // keep line breaks so automatic semicolon insertion behaves exactly as before
  return cut(code, ranges, (r) => (r.block ? (r.nl ? "\n" : " ") : ""))
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n");
}

export function stripCss(css) {
  const ranges = [];
  for (let i = 0; i < css.length; i++) {
    const ch = css[i];
    if (ch === '"' || ch === "'") { // skip strings, e.g. data: URLs
      for (i++; i < css.length && css[i] !== ch; i++) if (css[i] === "\\") i++;
    } else if (ch === "/" && css[i + 1] === "*") {
      const end = css.indexOf("*/", i + 2);
      const stop = end === -1 ? css.length : end + 2;
      ranges.push({ start: i, end: stop });
      i = stop - 1;
    }
  }
  return cut(css, ranges, () => "").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n");
}
