// Finds every piece of editable copy in the site's HTML and JS files.
//
// Each piece of copy gets a stable key built from where it lives (a page, the
// shared chrome, or a script), a hash of its original text, and an occurrence
// counter. Keys survive unrelated edits to the files: they only change when the
// original text itself changes, and then the old override simply stops applying.
//
// For every file we record the exact byte range of each piece of copy, so the
// edge function can splice in replacements without re-parsing anything.
import { parse } from "parse5";
import * as acorn from "acorn";

// ---------- helpers ----------
export function hash(str) {
  // cyrb53: small, fast, stable, good enough for keys
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}
const norm = (s) => s.replace(/\s+/g, " ").trim();
const attr = (el, name) => el.attrs?.find((a) => a.name === name)?.value;
const hasClass = (el, c) => (attr(el, "class") || "").split(/\s+/).includes(c);

function keyMaker() {
  const seen = new Map();
  return (scope, kind, text) => {
    const base = `${scope}|${kind}|${hash(norm(text))}`;
    const n = seen.get(base) || 0;
    seen.set(base, n + 1);
    return `${base}|${n}`;
  };
}

// ---------- HTML ----------
// Text inside these blocks is identical on every page, so it is edited once.
const isGlobalChrome = (el) =>
  (el.tagName === "header" && hasClass(el, "nav")) ||
  (el.tagName === "div" && hasClass(el, "menu") && attr(el, "data-menu") !== undefined) ||
  (el.tagName === "footer" && hasClass(el, "foot")) ||
  (el.tagName === "dialog" && hasClass(el, "chooser")) ||
  (el.tagName === "a" && hasClass(el, "skip"));

const SKIP_TEXT_IN = new Set(["script", "style", "noscript", "template", "svg"]);
const COPY_ATTRS = ["alt", "placeholder", "title", "aria-label", "data-flap"];

function textOf(node) {
  if (node.nodeName === "#text") return node.value;
  return (node.childNodes || []).map(textOf).join("");
}

export function extractHtml(html, pageScope) {
  const doc = parse(html, { sourceCodeLocationInfo: true });
  const makeKey = keyMaker();
  const items = [];
  let section = "";

  const walk = (node, scope, skip) => {
    if (node.tagName) {
      if (isGlobalChrome(node)) scope = "global";
      if (SKIP_TEXT_IN.has(node.tagName)) skip = true;
      if (node.tagName === "section" || node.tagName === "header" || node.tagName === "footer" || node.tagName === "dialog") {
        const h = findHeading(node);
        section = node.tagName === "header" ? "Navigation" : node.tagName === "footer" ? "Footer" : h ? norm(textOf(h)) : section;
      }
      const loc = node.sourceCodeLocation;
      // copy that lives in attributes
      for (const name of COPY_ATTRS) {
        const v = attr(node, name);
        if (!v || !/[A-Za-z0-9₦]/.test(v) || !loc?.attrs?.[name]) continue;
        if (name === "title" && node.tagName === "link") continue;
        pushAttr(node, name, v, scope);
      }
      if (node.tagName === "meta") {
        const n = attr(node, "name") || attr(node, "property") || "";
        if (/^(description|og:title|og:description|twitter:title|twitter:description)$/.test(n) && attr(node, "content")) {
          pushAttr(node, "content", attr(node, "content"), scope, `meta ${n}`);
        }
      }
    }
    if (node.nodeName === "#text" && !skip) {
      const v = node.value;
      if (v.trim() && /[A-Za-z0-9₦&@©]/.test(v)) {
        const { startOffset: s, endOffset: e } = node.sourceCodeLocation;
        const raw = html.slice(s, e);
        const lead = raw.length - raw.trimStart().length;
        const trail = raw.length - raw.trimEnd().length;
        const parent = node.parentNode;
        const isTitle = parent?.tagName === "title";
        items.push({
          key: makeKey(isTitle ? pageScope : scope, "text", v),
          kind: "text",
          start: s + lead,
          end: e - trail,
          raw: raw.slice(lead, raw.length - trail),
          text: norm(v),
          tag: parent?.tagName || "",
          section: isTitle ? "Page title (browser tab)" : section,
          context: parent && norm(textOf(parent)) !== norm(v) ? norm(textOf(parent)).slice(0, 160) : "",
          scope: isTitle ? pageScope : scope,
        });
      }
    }
    for (const c of node.childNodes || []) walk(c, scope, skip);
    if (node.tagName === "template" && node.content) walk(node.content, scope, skip);
  };

  function pushAttr(node, name, value, scope, label) {
    const { startOffset: s, endOffset: e } = node.sourceCodeLocation.attrs[name];
    items.push({
      key: makeKey(scope, `attr:${name}`, value),
      kind: "attr",
      attr: name,
      start: s,
      end: e,
      raw: html.slice(s, e),
      text: norm(value),
      tag: node.tagName,
      section: node.tagName === "meta" ? "Search and social previews" : section,
      context: label || `${name} on <${node.tagName}>`,
      scope,
    });
  }

  walk(doc, pageScope, false);
  return items;
}

function findHeading(node) {
  for (const c of node.childNodes || []) {
    if (/^h[1-3]$/.test(c.tagName || "")) return c;
    const f = c.tagName ? findHeading(c) : null;
    if (f) return f;
  }
  return null;
}

// ---------- JS ----------
// Calls whose string arguments are code (selectors, attribute names, events...)
const CODE_CALLS = new Set([
  "$", "$$", "querySelector", "querySelectorAll", "getElementById", "closest", "matches", "matchMedia",
  "getAttribute", "setAttribute", "removeAttribute", "hasAttribute", "toggleAttribute",
  "addEventListener", "removeEventListener", "dispatchEvent", "add", "remove", "toggle", "contains",
  "replace", "replaceAll", "setProperty", "getPropertyValue", "removeProperty", "createElement",
  "createElementNS", "getItem", "setItem", "removeItem", "split", "join", "padStart", "padEnd",
  "insertAdjacentHTML", "insertAdjacentElement", "startsWith", "endsWith", "includes", "indexOf",
  "fetch", "postMessage", "scrollTo", "scrollIntoView", "animate", "toLocaleString", "Intl",
  "NumberFormat", "DateTimeFormat", "observe", "Event", "CustomEvent", "A", "img", "test", "match",
]);
const CODE_PROPS = new Set([
  "cat", "id", "type", "key", "ic", "icon", "img", "logo", "color", "c", "bg", "tone", "cls", "class",
  "className", "href", "src", "url", "tab", "filter", "kind", "slug", "variant", "dir", "align", "accent",
]);

function looksLikeCopy(s) {
  const t = s.trim();
  if (!t) return false;
  if (/^(https?:|\/|\.\/|#|mailto:|tel:|data:)/.test(t)) return false;
  if (/^[.#\[:@>~*]/.test(t)) return false; // selectors
  if (/\.(png|svg|webp|jpe?g|gif|js|css|json|mp4)$/i.test(t)) return false;
  if (/^#[0-9a-f]{3,8}$/i.test(t)) return false;
  if (/\b\d+(\.\d+)?(px|deg|rem|em|vh|vw|ms|s|%)\b/.test(t) && !/[a-z]{3,} [a-z]{3,}/i.test(t.replace(/\b\d+(px|deg|ms)\b/g, ""))) return false;
  if (/\b(translate|rotate|scale|rgba?|hsla?|calc|var|cubic-bezier)\(/.test(t)) return false;
  if (/^[a-z0-9]+([-_][a-z0-9]+)+$/.test(t)) return false; // kebab/snake identifiers
  if (/^(ph|is|has|data|aria|js|u)-/.test(t)) return false;
  if (/--|__|[{}=;]|=>/.test(t)) return false; // class names (BEM), code
  if (/^[a-z0-9-]+( [a-z0-9-]+)*$/.test(t) && /[a-z0-9]-[a-z0-9]/.test(t)) return false; // class lists
  if (/(px|deg|ms|%|em)\)|[a-z][XYZ]?\(\s*$/.test(t)) return false; // css fragments
  if (/^[a-z ]+$/.test(t) && t.split(" ").length > 25) return false; // word lists (e.g. stopwords)
  if (/^(Arrow(Up|Down|Left|Right)|Enter|Escape|Esc|Tab|Home|End|PageUp|PageDown|Backspace|Delete|Space|Shift|Control|Meta|Alt)$/.test(t)) return false;
  if (/^[a-z][a-zA-Z0-9]*$/.test(t)) return false; // single lowercase identifier-ish word
  if (/^[+₦]?[\d,.]+[kKmM]?$/.test(t)) return /^[+₦]/.test(t); // "+250", "₦5,000" are shown; "12" is not
  const words = t.replace(/<[^>]*>?/g, " ").replace(/^[^<]*?>/, " ").match(/[A-Za-z₦]{2,}/g);
  if (!words) return false;
  return /\s/.test(t) || /^[A-Z₦]/.test(t) || /[₦·…]/.test(t);
}

function calleeName(call) {
  const c = call.callee;
  if (!c) return "";
  if (c.type === "Identifier") return c.name;
  if (c.type === "MemberExpression" && !c.computed) return c.property.name;
  return "";
}

export function extractJs(code, scope) {
  const ast = acorn.parse(code, { ecmaVersion: "latest", sourceType: "script", allowHashBang: true });
  const makeKey = keyMaker();
  const items = [];
  const walk = (node, parent, grand) => {
    if (!node || typeof node.type !== "string") return;
    if (node.type === "Literal" && typeof node.value === "string") {
      consider(node, parent, grand, node.value, node.start, node.end, "string", false);
    } else if (node.type === "TemplateLiteral") {
      // quasis share tag state: a quasi can start in the middle of an HTML tag
      let inTag = false;
      for (const q of node.quasis) {
        inTag = considerTemplate(q, node, parent, inTag);
      }
    }
    for (const k in node) {
      if (k === "start" || k === "end" || k === "loc" || (node.type === "TemplateLiteral" && k === "quasis")) continue;
      const v = node[k];
      if (Array.isArray(v)) v.forEach((c) => c && typeof c.type === "string" && walk(c, node, parent));
      else if (v && typeof v.type === "string") walk(v, node, parent);
    }
  };

  const isCodeContext = (node, parent, grand) => {
    if (parent?.type === "Property" && parent.key === node) return true;
    if (parent?.type === "Property" && !parent.computed && CODE_PROPS.has(parent.key.name ?? parent.key.value)) return true;
    if (parent?.type === "BinaryExpression" && /^[!=]==?$/.test(parent.operator)) return true;
    if (parent?.type === "SwitchCase" || parent?.type === "ImportDeclaration") return true;
    if (parent?.type === "TaggedTemplateExpression") return true;
    const call = parent?.type === "CallExpression" || parent?.type === "NewExpression" ? parent : null;
    return !!(call && CODE_CALLS.has(calleeName(call)));
  };

  function push(value, start, end, quote, inHtml = false) {
    items.push({
      key: makeKey(scope, "js", value),
      kind: "js",
      quote,               // ' " or ` — how to escape the replacement
      inHtml,              // a text run inside HTML markup: escape < and & too
      start, end,
      raw: code.slice(start, end),
      text: norm(value),
      section: "Interactive text (script)",
      context: "",
      scope,
    });
  }

  // Text runs between HTML tags inside a piece of string source (no quotes).
  // Returns the tag state at the end so template quasis can chain.
  function htmlRuns(src, offset, inTag, quote) {
    let i = 0, runStart = inTag ? -1 : 0;
    const flush = (endIdx) => {
      if (runStart < 0 || endIdx <= runStart) return;
      const seg = src.slice(runStart, endIdx);
      const lead = seg.length - seg.trimStart().length, trail = seg.length - seg.trimEnd().length;
      const t = seg.trim();
      if (!t || /\\/.test(t) || !looksLikeCopy(t) && !/^[A-Z][A-Z #]+$/.test(t)) return;
      push(t, offset + runStart + lead, offset + endIdx - trail, quote, true);
    };
    for (; i < src.length; i++) {
      const ch = src[i];
      if (!inTag && ch === "<" && /[a-zA-Z\/!]/.test(src[i + 1] || "")) { flush(i); inTag = true; runStart = -1; }
      else if (inTag && ch === ">") { inTag = false; runStart = i + 1; }
    }
    if (!inTag) flush(src.length);
    return inTag;
  }

  function consider(node, parent, grand, value, start, end) {
    if (isCodeContext(node, parent, grand)) return;
    const raw = code.slice(start, end), quote = raw[0];
    if (/<[a-z\/][^>]*>/i.test(value)) { htmlRuns(raw.slice(1, -1), start + 1, false, quote); return; }
    if (!looksLikeCopy(value) || /^[A-Z]{12,}$/.test(value)) return;
    push(value, start, end, quote);
  }

  function considerTemplate(q, tpl, parent, inTag) {
    const src = code.slice(q.start, q.end); // raw quasi text, no backticks / ${ }
    if (parent?.type === "TaggedTemplateExpression") return inTag;
    if (parent && (parent.type === "CallExpression" || parent.type === "NewExpression") && CODE_CALLS.has(calleeName(parent))) return inTag;
    if (inTag || /<[a-z\/]/i.test(src) || /^[^<]*>/.test(src) && /</.test(code.slice(tpl.start, q.start))) {
      // decide tag state at start of this quasi
      return htmlRuns(src, q.start, inTag, "`");
    }
    const value = q.value.cooked ?? src;
    if (looksLikeCopy(value) && !/\\/.test(src)) {
      const lead = src.length - src.trimStart().length, trail = src.length - src.trimEnd().length;
      push(src.trim(), q.start + lead, q.end - trail, "`");
    }
    return inTag;
  }

  walk(ast, null, null);
  return items;
}
