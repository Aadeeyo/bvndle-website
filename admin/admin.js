// Bvndle copy editor
const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const TOKEN_KEY = "bvndle-copy-token";
const USER_KEY = "bvndle-copy-user";
const MANIFEST_ID = "__MANIFEST_ID__"; // filled in at build time

const state = {
  token: sessionStorage.getItem(TOKEN_KEY),
  me: null,              // { username, name, role, mustChange }
  manifest: null,
  original: new Map(),   // key -> original text
  where: new Map(),      // key -> group
  published: { version: 0, updatedAt: "", values: {} },
  draft: {},             // key -> text (edits that differ from the original)
  group: "global",
  lastChange: new Map(), // key -> { at, by, version } latest published change
  query: "",
};

// ---------- api ----------
async function api(path, opts = {}) {
  const res = await fetch(path, {
    ...opts,
    headers: { "content-type": "application/json", authorization: `Bearer ${state.token}`, ...(opts.headers || {}) },
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && path !== "/api/login") {
    signOut(state.manifest && dirtyCount()
      ? "Your session ended. Sign in again: your unpublished changes are saved as a draft and will come back."
      : "Your session ended. Please sign in again.");
    throw new Error("signed out");
  }
  if (!res.ok) { const e = new Error(data.error || `Request failed (${res.status})`); e.status = res.status; e.data = data; throw e; }
  return data;
}

// ---------- toast ----------
let toastT;
function toast(msg, bad = false) {
  const t = $("#toast");
  t.textContent = msg; t.classList.toggle("is-bad", bad); t.classList.add("is-on");
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove("is-on"), bad ? 6000 : 3000);
}

// ---------- auth ----------
let tempPw = "";
function showLogin(msg = "") {
  $("#app").hidden = true; $("#login").hidden = false;
  $("#login-form").hidden = false; $("#setpw-form").hidden = true;
  $("#login-err").textContent = msg;
  $("#who").value = localStorage.getItem(USER_KEY) || "";
  ($("#who").value ? $("#pw") : $("#who")).focus();
}
function showSetPassword() {
  $("#app").hidden = true; $("#login").hidden = false;
  $("#login-form").hidden = true; $("#setpw-form").hidden = false;
  $("#setpw-err").textContent = ""; $("#setpw-1").focus();
}
function signOut(msg) {
  sessionStorage.removeItem(TOKEN_KEY); state.token = null; state.me = null; tempPw = "";
  state.published = { version: 0, updatedAt: "", values: {} }; state.draft = {}; state.lastChange = new Map();
  $("#main").innerHTML = ""; $("#groups").innerHTML = "";
  document.querySelectorAll("dialog[open]").forEach((d) => d.close());
  showLogin(msg);
}
function signedIn({ token, user }) {
  state.token = token; state.me = user; sessionStorage.setItem(TOKEN_KEY, token);
}
$("#login-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  $("#login-err").textContent = "";
  const btn = e.submitter; btn.disabled = true;
  try {
    const username = $("#who").value.trim().toLowerCase();
    const password = $("#pw").value;
    signedIn(await api("/api/login", { method: "POST", body: JSON.stringify({ username, password }) }));
    localStorage.setItem(USER_KEY, username); $("#pw").value = "";
    if (state.me.mustChange) { tempPw = password; showSetPassword(); }
    else await start();
  } catch (err) {
    $("#login-err").textContent = err.status === 429 ? "Too many tries. Wait a minute and try again." : err.message;
  } finally { btn.disabled = false; }
});
$("#setpw-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const a = $("#setpw-1").value, b = $("#setpw-2").value;
  if (a !== b) { $("#setpw-err").textContent = "The two passwords don't match."; return; }
  const btn = e.submitter; btn.disabled = true;
  try {
    signedIn(await api("/api/me/password", { method: "POST", body: JSON.stringify({ current: tempPw, next: a }) }));
    tempPw = ""; $("#setpw-1").value = $("#setpw-2").value = "";
    await start();
    toast("Password saved. Welcome!");
  } catch (err) { if (err.message !== "signed out") $("#setpw-err").textContent = err.message; }
  finally { btn.disabled = false; }
});
$("#btn-logout").addEventListener("click", async () => {
  if (state.manifest && dirtyCount()) await saveDraftNow(); // keep them as a draft for next time
  signOut("");
});

// ---------- data ----------
const current = (key) => (key in state.draft ? state.draft[key] : state.original.get(key));
const liveValue = (key) => (key in state.published.values ? state.published.values[key] : state.original.get(key));
const isLive = (key) => key in state.published.values;
function dirtyKeys() {
  const keys = new Set([...Object.keys(state.draft), ...Object.keys(state.published.values)]);
  return [...keys].filter((k) => state.draft[k] !== state.published.values[k]);
}
const dirtyCount = () => dirtyKeys().length;

function setValue(key, text) {
  if (text === state.original.get(key)) delete state.draft[key];
  else state.draft[key] = text;
}

async function start() {
  // Load everything at once rather than one after another. The copy list is
  // cached by the browser until the site's text changes.
  const [me, manifest, published, serverDraft] = await Promise.all([
    state.me || api("/api/me"),
    state.manifest || api(`/api/copy/manifest?id=${MANIFEST_ID}`),
    api("/api/copy").catch((e) => e),
    api("/api/copy/draft").catch(() => null),
  ]);
  state.me = me;
  if (state.me.mustChange) { signOut("Sign in with your temporary password to choose your own."); return; }
  if (published instanceof Error) throw published;
  if (!state.manifest) {
    state.manifest = manifest;
    for (const g of state.manifest.groups) for (const it of g.items) { state.original.set(it.key, it.text); state.where.set(it.key, g); }
  }
  state.published = published;
  state.draft = { ...state.published.values };
  restoreDraft(serverDraft);
  const fromHash = decodeURIComponent(location.hash.slice(1));
  if (state.manifest.groups.some((g) => g.id === fromHash)) state.group = fromHash;
  $("#login").hidden = true; $("#app").hidden = false;
  renderMe(); renderAll();
  loadChanges().then(renderMain).catch(() => {});
}

// ---------- render ----------
function renderAll() { renderBar(); renderGroups(); renderMain(); }

function ago(iso) {
  if (!iso) return "";
  const s = (Date.now() - new Date(iso)) / 1000;
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  return new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
}

function renderBar() {
  const n = dirtyCount();
  const p = state.published;
  const live = p.version ? `Live: version ${p.version}, published ${ago(p.updatedAt)} · ${Object.keys(p.values).length} edited` : "No edits published yet";
  const ds = { saving: "saving draft…", saved: "draft saved", local: "draft kept in this browser (couldn't reach the server, will retry)" }[draftStatus];
  $("#status").innerHTML = esc(live) + (n ? ` · <b>${n} unpublished change${n > 1 ? "s" : ""}</b>${ds ? ` <span class="bar__draft">(${esc(ds)})</span>` : ""}` : "");
  $("#btn-publish").disabled = !n;
  $("#btn-discard").disabled = !n;
  $("#btn-publish").textContent = n ? `Publish ${n}` : "Publish";
}

function groupCounts(g) {
  let live = 0, dirty = 0;
  for (const it of g.items) {
    if (isLive(it.key)) live++;
    if (state.draft[it.key] !== state.published.values[it.key]) dirty++;
  }
  return { live, dirty };
}

function renderGroups() {
  const nav = $("#groups");
  const shared = state.manifest.groups.filter((g) => g.id === "global" || g.id === "js/v4.js");
  const pages = state.manifest.groups.filter((g) => !shared.includes(g));
  const btn = (g) => {
    const { live, dirty } = groupCounts(g);
    return `<button class="gbtn" data-g="${esc(g.id)}" aria-current="${!state.query && g.id === state.group}">
      <span>${esc(g.label)}</span>${dirty ? `<i class="dot" title="Unpublished changes">${dirty}</i>` : live ? `<small>${live} edited</small>` : ""}</button>`;
  };
  nav.innerHTML = `<p class="gsep">Every page</p>${shared.map(btn).join("")}<p class="gsep">Pages</p>${pages.map(btn).join("")}`;
}
$("#groups").addEventListener("click", (e) => {
  const b = e.target.closest("[data-g]"); if (!b) return;
  state.group = b.dataset.g; state.query = ""; $("#search").value = "";
  history.replaceState(null, "", "#" + encodeURIComponent(state.group));
  renderGroups(); renderMain(); $("#main").scrollTop = 0; $("#main").focus({ preventScroll: true });
});

function itemHtml(it, showWhere) {
  const key = it.key, val = current(key), orig = state.original.get(key);
  const changed = state.draft[key] !== state.published.values[key];
  const kind = it.kind === "attr" ? (it.attr === "content" ? it.context : `${it.attr}`) : it.kind === "js" ? "shown by script" : it.tag ? `<${it.tag}>` : "text";
  const ctx = it.context && it.kind === "text" ? `<span class="ctx">in “${esc(it.context.length > 90 ? it.context.slice(0, 90) + "…" : it.context)}”</span>` : "";
  const where = showWhere ? `<span class="tag tag--where">${esc(state.where.get(key).label)}</span>` : "";
  const lc = state.lastChange.get(key);
  const last = lc ? `<button type="button" class="last" data-act="log" title="${esc(new Date(lc.at).toLocaleString())}">Changed ${esc(ago(lc.at))}${lc.by ? " by " + esc(lc.by) : ""}</button>` : "";
  return `<div class="item${changed ? " is-changed" : ""}${isLive(key) ? " is-live" : ""}" data-k="${esc(key)}">
    <div class="item__meta">${where}<span class="tag">${esc(kind)}</span>${isLive(key) ? '<span class="tag tag--live">edited</span>' : ""}${changed ? '<span class="tag tag--new">unpublished</span>' : ""}${ctx}${last}</div>
    <textarea rows="1" spellcheck="true" aria-label="${esc(orig)}">${esc(val)}</textarea>
    <div class="item__side">
      ${val !== orig ? '<button type="button" data-act="original">Use original</button>' : ""}
      ${changed ? '<button type="button" data-act="undo">Undo</button>' : ""}
    </div>
    ${val !== orig ? `<p class="item__orig">Original: ${esc(orig)}</p>` : ""}
  </div>`;
}

function renderMain() {
  const main = $("#main");
  if (state.query) {
    const q = state.query.toLowerCase();
    const hits = [];
    for (const g of state.manifest.groups) for (const it of g.items) {
      if (current(it.key).toLowerCase().includes(q) || state.original.get(it.key).toLowerCase().includes(q)) hits.push(it);
    }
    main.innerHTML = `<div class="ghead"><h1>Search: “${esc(state.query)}”</h1><p>${hits.length} match${hits.length === 1 ? "" : "es"}${hits.length > 300 ? ", showing the first 300" : ""}.</p></div>` +
      (hits.length ? hits.slice(0, 300).map((it) => itemHtml(it, true)).join("") : `<p class="empty">No copy matches.</p>`);
  } else {
    const g = state.manifest.groups.find((x) => x.id === state.group) || state.manifest.groups[0];
    const intro = g.id === "global" ? "The navigation bar, mobile menu, footer and “Open Bvndle” dialog. They are the same on every page, so edit them once here."
      : g.id === "js/v4.js" ? "Text written by the site's shared script: toasts, the hero reels, ticket stubs, Ada's answers and more."
      : "Text on this page, top to bottom. Text in the navigation and footer is under “Shared: navigation, menu, footer”.";
    let html = `<div class="ghead"><h1>${esc(g.label)}</h1><a href="${esc(g.url)}" target="_blank" rel="noopener">Open page ↗</a><p>${intro}</p></div>`;
    let sec = null;
    for (const it of g.items) {
      if (it.section !== sec) { sec = it.section; html += `<h2 class="sec">${esc(sec || "Page")}</h2>`; }
      html += itemHtml(it, false);
    }
    main.innerHTML = html;
  }
  main.querySelectorAll("textarea").forEach(autosize);
}

function autosize(t) { t.style.height = "auto"; t.style.height = t.scrollHeight + "px"; }

function refreshItem(el) {
  const it = state.manifest.groups.flatMap((g) => g.items).find((x) => x.key === el.dataset.k);
  const tmp = document.createElement("div");
  tmp.innerHTML = itemHtml(it, !!state.query);
  const fresh = tmp.firstElementChild;
  // Update everything around the textarea in place. The textarea itself is
  // never moved, so it keeps focus and the caret while the person types.
  el.className = fresh.className;
  const ta = el.querySelector("textarea");
  [...el.children].forEach((c) => { if (c !== ta) c.remove(); });
  for (const c of [...fresh.children]) {
    if (c.tagName === "TEXTAREA") continue;
    if (c.classList.contains("item__meta")) el.insertBefore(c, ta); else el.appendChild(c);
  }
  return el;
}

$("#main").addEventListener("input", (e) => {
  const ta = e.target.closest("textarea"); if (!ta) return;
  const el = ta.closest(".item");
  setValue(el.dataset.k, ta.value);
  autosize(ta);
  refreshItem(el); renderBar(); renderGroups(); draftChanged();
});
$("#main").addEventListener("click", (e) => {
  const b = e.target.closest("[data-act]"); if (!b) return;
  const el = b.closest(".item"), key = el.dataset.k;
  if (b.dataset.act === "log") { openChanges(state.original.get(key)); return; }
  if (b.dataset.act === "original") delete state.draft[key];
  if (b.dataset.act === "undo") { if (key in state.published.values) state.draft[key] = state.published.values[key]; else delete state.draft[key]; }
  const ta = el.querySelector("textarea"); ta.value = current(key); autosize(ta);
  refreshItem(el); renderBar(); renderGroups(); draftChanged();
});

let searchT;
$("#search").addEventListener("input", (e) => {
  clearTimeout(searchT);
  searchT = setTimeout(() => { state.query = e.target.value.trim(); renderGroups(); renderMain(); }, 150);
});

// ---------- publish ----------
$("#btn-discard").addEventListener("click", () => {
  if (!confirm(`Discard ${dirtyCount()} unpublished change(s)? Your draft will be deleted.`)) return;
  state.draft = { ...state.published.values }; renderAll(); draftChanged(true);
});

$("#btn-publish").addEventListener("click", () => {
  const n = dirtyCount();
  $("#pub-count").textContent = `${n} change${n > 1 ? "s" : ""}`;
  $("#pub-note").value = "";
  $("#publish").showModal();
});
$("#publish").addEventListener("close", async () => {
  if ($("#publish").returnValue !== "ok") return;
  const btn = $("#btn-publish"); btn.disabled = true; btn.textContent = "Publishing…";
  clearTimeout(saveT); // the publish replaces the draft; don't save it again afterwards
  try {
    state.published = await api("/api/copy", {
      method: "PUT",
      body: JSON.stringify({ baseVersion: state.published.version, values: state.draft, note: $("#pub-note").value }),
    });
    state.draft = { ...state.published.values };
    clearDraft(false); // the server deletes it as part of the publish
    toast(`Published version ${state.published.version}. It's live within a few seconds.`);
    loadChanges().then(renderMain).catch(() => {});
  } catch (err) {
    if (err.status === 409) {
      toast("Someone else published while you were editing. Your changes are kept: check them, then publish again.", true);
      // keep the user's draft on top of the newer published version
      const mine = state.draft, base = state.published.values;
      state.published = err.data.current;
      const merged = { ...state.published.values };
      for (const k of new Set([...Object.keys(mine), ...Object.keys(base)])) if (mine[k] !== base[k]) { if (k in mine) merged[k] = mine[k]; else delete merged[k]; }
      state.draft = merged;
      draftChanged();
    } else if (err.message !== "signed out") { toast(err.message, true); draftChanged(); }
  }
  renderAll();
});

// ---------- drafts ----------
// Unpublished edits are saved as a draft as you type: straight away in this
// browser, and on the server a moment later. If a session ends, or the browser
// closes, signing in again brings the draft back. Drafts are stored as changes
// against the live copy (null = back to the original), so they still apply if
// someone else publishes in the meantime.
let saveT = null, draftStatus = "", retryT = null;
const localKey = () => `bvndle-draft:${state.me?.username}`;
function draftChanges() {
  const out = {};
  for (const k of dirtyKeys()) out[k] = k in state.draft ? state.draft[k] : null;
  return out;
}
function setDraftStatus(s) { draftStatus = s; renderBar(); }
function draftChanged(now = false) {
  if (!state.me) return;
  const changes = draftChanges();
  const empty = !Object.keys(changes).length;
  try {
    if (empty) localStorage.removeItem(localKey());
    else localStorage.setItem(localKey(), JSON.stringify({ baseVersion: state.published.version, updatedAt: new Date().toISOString(), changes }));
  } catch { /* storage full or blocked: the server copy still works */ }
  draftStatus = empty ? "" : "saving";
  clearTimeout(saveT); saveT = setTimeout(saveDraftNow, now ? 0 : 1200);
}
async function saveDraftNow() {
  clearTimeout(saveT); saveT = null; clearTimeout(retryT);
  if (!state.token || !state.me) return;
  const changes = draftChanges();
  try {
    await api("/api/copy/draft", { method: "PUT", body: JSON.stringify({ baseVersion: state.published.version, changes }) });
    setDraftStatus(Object.keys(changes).length ? "saved" : "");
  } catch (err) {
    if (err.message === "signed out") return;
    setDraftStatus("local");
    retryT = setTimeout(saveDraftNow, 15000);
  }
}
function clearDraft(server = true) {
  clearTimeout(saveT); saveT = null; clearTimeout(retryT);
  try { localStorage.removeItem(localKey()); } catch {}
  draftStatus = "";
  if (server) api("/api/copy/draft", { method: "DELETE" }).catch(() => {});
}
function applyDraft(d) {
  state.draft = { ...state.published.values };
  for (const [k, v] of Object.entries(d.changes || {})) {
    if (!state.original.has(k)) continue; // that text is no longer on the site
    if (v === null) delete state.draft[k]; else state.draft[k] = v;
  }
}
// Pick the newest of the server draft and the copy kept in this browser.
function restoreDraft(serverDraft) {
  let local = null;
  try { local = JSON.parse(localStorage.getItem(localKey()) || "null"); } catch {}
  const has = (d) => d && d.changes && Object.keys(d.changes).length;
  const pick = [serverDraft, local].filter(has).sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)))[0];
  if (!pick) return;
  applyDraft(pick);
  const n = dirtyCount();
  if (!n) { clearDraft(); return; }
  const moved = pick.baseVersion !== state.published.version ? " The live site has changed since, so check them before publishing." : "";
  setTimeout(() => toast(`Restored your draft: ${n} unpublished change${n > 1 ? "s" : ""} from ${ago(pick.updatedAt)}.${moved}`), 300);
  if (pick === local && (!has(serverDraft) || serverDraft.updatedAt !== local.updatedAt)) draftChanged(true); // send the newer browser copy up
  else draftStatus = "saved";
}

let drafts = [];
function renderDrafts() {
  const list = $("#drafts-list");
  list.innerHTML = drafts.length ? drafts.map((d) => {
    const mine = d.username === state.me.username;
    const canDiscard = mine || state.me.role === "owner";
    return `<section class="chg__pub" data-u="${esc(d.username)}">
      <div class="chg__head"><b>${esc(mine ? "Your draft" : d.name)}</b><span>saved ${esc(ago(d.updatedAt))}</span>
        <small>${d.changes.length} change${d.changes.length === 1 ? "" : "s"} not published yet</small></div>
      ${d.changes.map((c) => `<div class="chg__row">
        <span class="tag tag--where">${esc(c.page)}</span>
        <span class="chg__from">${esc(c.from) || "<i>(empty)</i>"}</span>
        <span class="chg__to">${esc(c.to) || "<i>(empty)</i>"}</span>
        ${mine && c.group ? `<button type="button" class="chg__open" data-key="${esc(c.key)}">Edit this copy</button>` : ""}
      </div>`).join("")}
      <div class="sheet__actions">
        ${canDiscard ? `<button class="btn btn--ghost btn--danger" type="button" data-draft="discard">Discard draft</button>` : ""}
        ${mine ? `<button class="btn btn--pink" type="button" data-draft="publish">Publish ${d.changes.length}</button>` : ""}
      </div>
    </section>`;
  }).join("") : '<p class="empty">No drafts. Edits you haven\'t published yet show up here.</p>';
}
async function openDrafts() {
  $("#drafts-list").innerHTML = '<p class="empty">Loading…</p>';
  $("#drafts").showModal();
  try {
    if (saveT) await saveDraftNow(); // so "your draft" is up to date
    drafts = await api("/api/copy/drafts");
    renderDrafts();
  } catch (err) { if (err.message !== "signed out") $("#drafts-list").innerHTML = `<p class="empty">${esc(err.message)}</p>`; }
}
$("#btn-drafts").addEventListener("click", openDrafts);
$("#drafts-list").addEventListener("click", async (e) => {
  const open = e.target.closest("[data-key]");
  if (open) { $("#drafts").close(); jumpTo(open.dataset.key); return; }
  const b = e.target.closest("[data-draft]"); if (!b) return;
  const sec = b.closest("[data-u]"), u = sec.dataset.u, d = drafts.find((x) => x.username === u);
  const mine = u === state.me.username;
  if (b.dataset.draft === "publish") { $("#drafts").close(); $("#btn-publish").click(); return; }
  if (b.dataset.draft === "discard") {
    if (!confirm(mine ? "Discard your draft? Your unpublished changes will be lost." : `Discard ${d.name}'s draft? Their unpublished changes will be lost.`)) return;
    try {
      await api(`/api/copy/drafts/${encodeURIComponent(u)}`, { method: "DELETE" });
      if (mine) { state.draft = { ...state.published.values }; clearDraft(false); renderAll(); }
      drafts = drafts.filter((x) => x.username !== u); renderDrafts();
      toast(mine ? "Draft discarded." : `${d.name}'s draft was discarded.`);
    } catch (err) { if (err.message !== "signed out") toast(err.message, true); }
  }
});

// ---------- history ----------
$("#btn-history").addEventListener("click", async () => {
  const list = $("#hist-list");
  list.innerHTML = "<li>Loading…</li>";
  $("#history").showModal();
  try {
    const items = await api("/api/copy/history");
    list.innerHTML = items.length ? items.map((h) => `<li><div><b>Version ${h.version}</b>${h.version === state.published.version ? " (live)" : ""}
      <small>${esc(new Date(h.updatedAt).toLocaleString())}${h.by ? " · by " + esc(h.by) : ""}${h.changed != null ? ` · ${h.changed} changed` : ""} · ${h.count} edited in total${h.note ? " · " + esc(h.note) : ""}</small></div>
      ${h.version === state.published.version ? "" : `<button class="btn btn--ghost" data-restore="${h.version}">Restore</button>`}</li>`).join("")
      : "<li>Nothing published yet.</li>";
  } catch (err) { list.innerHTML = `<li>${esc(err.message)}</li>`; }
});
$("#hist-list").addEventListener("click", async (e) => {
  const b = e.target.closest("[data-restore]"); if (!b) return;
  const v = Number(b.dataset.restore);
  if (dirtyCount() && !confirm("Restoring replaces your unpublished changes. Continue?")) return;
  if (!confirm(`Publish version ${v} again? The website will show that version's copy.`)) return;
  b.disabled = true;
  try {
    state.published = await api("/api/copy/restore", { method: "POST", body: JSON.stringify({ version: v, baseVersion: state.published.version }) });
    state.draft = { ...state.published.values };
    clearDraft(false);
    $("#history").close(); renderAll();
    toast(`Restored version ${v} as version ${state.published.version}.`);
    loadChanges().then(renderMain).catch(() => {});
  } catch (err) { b.disabled = false; if (err.message !== "signed out") toast(err.status === 409 ? "Someone else just published. Close and reopen History, then try again." : err.message, true); }
});

// ---------- account ----------
const initials = (n) => n.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join("") || "?";
function renderMe() {
  $("#me-name").textContent = state.me.name;
  $("#me-avatar").textContent = initials(state.me.name);
  $("#btn-people").hidden = state.me.role !== "owner";
}
$("#btn-me").addEventListener("click", () => {
  const admin = state.me.username === "admin";
  $("#acct-title").textContent = state.me.name;
  $("#acct-note").textContent = admin
    ? "You're signed in with the built-in admin account. Its password is ADMIN_PASSWORD in Netlify. Add yourself under People to get your own login."
    : `Username: ${state.me.username} · ${state.me.role === "owner" ? "Owner" : "Editor"}`;
  $("#acct-pw").hidden = admin;
  $("#acct-err").textContent = ""; $("#acct-cur").value = $("#acct-new").value = "";
  $("#account").showModal();
});
$("#acct-pw").addEventListener("submit", async (e) => {
  e.preventDefault();
  const btn = e.submitter; btn.disabled = true; $("#acct-err").textContent = "";
  try {
    signedIn(await api("/api/me/password", { method: "POST", body: JSON.stringify({ current: $("#acct-cur").value, next: $("#acct-new").value }) }));
    $("#account").close(); toast("Password changed.");
  } catch (err) { if (err.message !== "signed out") $("#acct-err").textContent = err.message; }
  finally { btn.disabled = false; }
});

// ---------- people (owners) ----------
let people = [];
function renderPeople() {
  $("#ppl-list").innerHTML = people.length ? people.map((p) => `<li data-u="${esc(p.username)}">
    <span class="avatar">${esc(initials(p.name))}</span>
    <div><b>${esc(p.name)}</b>${p.username === state.me.username ? " (you)" : ""}
      <small>${esc(p.username)} · ${p.lastLogin ? "last signed in " + esc(ago(p.lastLogin)) : p.mustChange ? "hasn't signed in yet" : "never signed in"}${p.mustChange && p.lastLogin ? " · still on a temporary password" : ""}</small></div>
    <select data-act="role" aria-label="Role for ${esc(p.name)}" ${p.username === state.me.username ? "disabled" : ""}>
      <option value="editor"${p.role === "editor" ? " selected" : ""}>Editor</option>
      <option value="owner"${p.role === "owner" ? " selected" : ""}>Owner</option></select>
    <button class="btn btn--ghost" type="button" data-act="reset">Reset password</button>
    ${p.username === state.me.username ? "" : '<button class="btn btn--ghost btn--danger" type="button" data-act="remove">Remove</button>'}
  </li>`).join("") : '<li>No one yet. Add the first person below. Until then, only the built-in admin login works.</li>';
}
function showTempPassword(name, pw, why) {
  const box = $("#ppl-pw");
  box.hidden = false;
  box.innerHTML = `<b>${esc(why)}</b><br>Give ${esc(name)} this temporary password privately. It is shown only once; they'll choose their own when they sign in.<br>
    <code>${esc(pw)}</code><button class="btn btn--ghost" type="button" data-copy="${esc(pw)}">Copy</button>`;
}
$("#ppl-pw").addEventListener("click", async (e) => {
  const b = e.target.closest("[data-copy]"); if (!b) return;
  try { await navigator.clipboard.writeText(b.dataset.copy); b.textContent = "Copied"; } catch { b.textContent = "Select and copy it"; }
});
$("#btn-people").addEventListener("click", async () => {
  $("#ppl-pw").hidden = true; $("#add-err").textContent = "";
  $("#ppl-list").innerHTML = "<li>Loading…</li>";
  $("#people").showModal();
  try { people = await api("/api/people"); renderPeople(); }
  catch (err) { if (err.message !== "signed out") $("#ppl-list").innerHTML = `<li>${esc(err.message)}</li>`; }
});
$("#ppl-add").addEventListener("submit", async (e) => {
  e.preventDefault();
  const btn = e.submitter; btn.disabled = true; $("#add-err").textContent = "";
  try {
    const res = await api("/api/people", { method: "POST", body: JSON.stringify({
      name: $("#add-name").value, username: $("#add-user").value.trim().toLowerCase(), role: $("#add-role").value }) });
    people = [...people, res.user].sort((a, b) => a.name.localeCompare(b.name)); renderPeople();
    showTempPassword(res.user.name, res.password, `${res.user.name} can now sign in as “${res.user.username}”.`);
    $("#add-name").value = $("#add-user").value = ""; $("#add-role").value = "editor";
  } catch (err) { if (err.message !== "signed out") $("#add-err").textContent = err.message; }
  finally { btn.disabled = false; }
});
$("#add-name").addEventListener("input", (e) => {
  // suggest a username from the first name
  const u = $("#add-user");
  if (!u.dataset.touched) u.value = (e.target.value.trim().split(/\s+/)[0] || "").toLowerCase().normalize("NFKD").replace(/[^a-z0-9._-]/g, "");
});
$("#add-user").addEventListener("input", (e) => { e.target.dataset.touched = e.target.value ? "1" : ""; });
async function changePerson(li, body, done) {
  const u = li.dataset.u;
  try {
    const res = await api(`/api/people/${encodeURIComponent(u)}`, { method: body ? "PATCH" : "DELETE", body: body ? JSON.stringify(body) : undefined });
    if (body) people = people.map((p) => (p.username === u ? res.user : p)); else people = people.filter((p) => p.username !== u);
    renderPeople(); done?.(res);
  } catch (err) { if (err.message !== "signed out") toast(err.message, true); renderPeople(); }
}
$("#ppl-list").addEventListener("change", (e) => {
  const sel = e.target.closest('[data-act="role"]'); if (!sel) return;
  const li = sel.closest("li"), p = people.find((x) => x.username === li.dataset.u);
  if (!confirm(`Make ${p.name} ${sel.value === "owner" ? "an owner (can add and remove people)" : "an editor"}? They'll need to sign in again.`)) { sel.value = p.role; return; }
  changePerson(li, { role: sel.value }, () => toast(`${p.name} is now ${sel.value === "owner" ? "an owner" : "an editor"}.`));
});
$("#ppl-list").addEventListener("click", (e) => {
  const b = e.target.closest("button[data-act]"); if (!b) return;
  const li = b.closest("li"), p = people.find((x) => x.username === li.dataset.u);
  if (b.dataset.act === "reset") {
    if (!confirm(`Reset ${p.name}'s password? They'll be signed out and get a new temporary password.`)) return;
    changePerson(li, { resetPassword: true }, (res) => showTempPassword(p.name, res.password, `${p.name}'s password was reset.`));
  }
  if (b.dataset.act === "remove") {
    if (!confirm(`Remove ${p.name}? They won't be able to sign in any more. Their past changes stay in the change log.`)) return;
    changePerson(li, null, () => toast(`${p.name} was removed.`));
  }
});

// ---------- change log ----------
let changeLog = null;
async function loadChanges() {
  changeLog = await api("/api/copy/changes");
  state.lastChange = new Map();
  for (const pub of changeLog) for (const c of pub.changes) {   // newest first
    if (!state.lastChange.has(c.key)) state.lastChange.set(c.key, { at: pub.updatedAt, by: pub.by, version: pub.version });
  }
}

function renderChanges() {
  const list = $("#chg-list");
  const q = $("#chg-filter").value.trim().toLowerCase();
  const match = (pub, c) => !q || [pub.by, pub.note, c.page, c.from, c.to, `version ${pub.version}`].some((x) => String(x || "").toLowerCase().includes(q));
  let shown = 0;
  const html = changeLog.map((pub) => {
    const rows = pub.changes.filter((c) => match(pub, c));
    if (!rows.length && (q || pub.changes.length)) return "";
    shown += rows.length;
    return `<section class="chg__pub">
      <div class="chg__head"><b>${esc(pub.by || "Someone")}</b><span>${esc(new Date(pub.updatedAt).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" }))}</span>
        <small>version ${pub.version} · ${pub.changes.length} change${pub.changes.length === 1 ? "" : "s"}${pub.note ? " · " + esc(pub.note) : ""}</small></div>
      ${rows.length ? rows.map((c) => `<div class="chg__row">
        <span class="tag tag--where">${esc(c.page)}</span>
        <span class="chg__from">${esc(c.from) || "<i>(empty)</i>"}</span>
        <span class="chg__to">${esc(c.to) || "<i>(empty)</i>"}</span>
        ${c.group ? `<button type="button" class="chg__open" data-key="${esc(c.key)}">Edit this copy</button>` : ""}
      </div>`).join("") : '<p class="ctx">No text changed in this version.</p>'}
    </section>`;
  }).join("");
  list.innerHTML = html || `<p class="empty">${q ? "No changes match." : "Nothing published yet."}</p>`;
}

async function openChanges(filter = "") {
  $("#chg-filter").value = filter;
  $("#chg-list").innerHTML = '<p class="empty">Loading…</p>';
  $("#changes").showModal();
  try { await loadChanges(); renderChanges(); renderMain(); }
  catch (err) { if (err.message !== "signed out") $("#chg-list").innerHTML = `<p class="empty">${esc(err.message)}</p>`; }
}
$("#btn-changes").addEventListener("click", () => openChanges());
let chgT;
$("#chg-filter").addEventListener("input", () => { clearTimeout(chgT); chgT = setTimeout(() => changeLog && renderChanges(), 120); });
$("#chg-list").addEventListener("click", (e) => {
  const b = e.target.closest("[data-key]"); if (!b) return;
  $("#changes").close();
  jumpTo(b.dataset.key);
});
function jumpTo(key) {
  const g = state.where.get(key); if (!g) return;
  state.group = g.id; state.query = ""; $("#search").value = "";
  history.replaceState(null, "", "#" + encodeURIComponent(g.id));
  renderGroups(); renderMain();
  const el = [...document.querySelectorAll(".item")].find((x) => x.dataset.k === key);
  if (el) { el.scrollIntoView({ block: "center" }); el.querySelector("textarea").focus({ preventScroll: true }); }
}

// Leaving with a save still waiting: send it anyway (keepalive lets it finish
// after the page closes). The copy kept in this browser is there regardless.
window.addEventListener("pagehide", () => {
  if (!saveT || !state.token || !state.me) return;
  clearTimeout(saveT); saveT = null;
  fetch("/api/copy/draft", {
    method: "PUT", keepalive: true,
    headers: { "content-type": "application/json", authorization: `Bearer ${state.token}` },
    body: JSON.stringify({ baseVersion: state.published.version, changes: draftChanges() }),
  });
});

// ---------- boot ----------
if (state.token) start().catch((err) => { if (err.message !== "signed out") showLogin(err.message); });
else showLogin();
