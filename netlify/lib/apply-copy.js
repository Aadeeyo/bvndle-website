// Splices edited copy into a file's source. Shared by the edge function and tests.
//
// entries: [key, start, end, raw, kind] from copy-index.json
//   kind: "text"         HTML text node
//         "attr:<name>"  whole HTML attribute (name="value")
//         "js:<q>"       JS string/template text, q = ' " or `
//         "jsh:<q>"      text between HTML tags inside a JS string
// values: { key: newText }

const escHtml = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const escAttr = (s) => escHtml(s).replace(/"/g, "&quot;");
const escJs = (s, q) => {
  let out = s.replace(/\\/g, "\\\\").replace(/\r?\n/g, "\\n").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
  if (q === "`") out = out.replace(/`/g, "\\`").replace(/\$\{/g, "\\${");
  else out = out.split(q).join("\\" + q);
  return out;
};

function encode(kind, raw, value) {
  if (kind === "text") return escHtml(value);
  if (kind.startsWith("attr:")) return `${kind.slice(5)}="${escAttr(value)}"`;
  const [type, q] = kind.split(":");
  const body = escJs(type === "jsh" ? escHtml(value) : value, q);
  // a whole string literal includes its quotes; text inside a template or markup does not
  const wrapped = type === "js" && q !== "`" && raw.length >= 2 && raw[0] === q && raw[raw.length - 1] === q;
  return wrapped ? q + body + q : body;
}

export function hasEdits(entries, values) {
  if (!entries) return false;
  for (const e of entries) if (Object.prototype.hasOwnProperty.call(values, e[0])) return true;
  return false;
}

export function applyCopy(source, entries, values) {
  const todo = entries
    .filter((e) => Object.prototype.hasOwnProperty.call(values, e[0]) && typeof values[e[0]] === "string")
    .sort((a, b) => a[1] - b[1]);
  if (!todo.length) return { body: source, applied: 0, skipped: 0 };
  let out = "", pos = 0, applied = 0, skipped = 0;
  for (const [key, start, end, raw, kind] of todo) {
    // the file changed since the index was built, or ranges overlap: leave it alone
    if (start < pos || source.slice(start, end) !== raw) { skipped++; continue; }
    out += source.slice(pos, start) + encode(kind, raw, values[key]);
    pos = end;
    applied++;
  }
  return { body: out + source.slice(pos), applied, skipped };
}
