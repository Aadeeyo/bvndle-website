/* Help centre: the desk search, the file tabs, the bell. Uses window.BV from v4.js. */
(() => {
  const { $, $$, still, award } = window.BV;
  const esc = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const STOP = new Set('a an and are as at be can could do does for from get go how i if in into is it its me my of on or our the their there this to was we what when where which who why will with you your'.split(' '));
  const SYN = { points: 'coins', point: 'coin', cash: 'coins', shop: 'merchant', store: 'merchant', stores: 'merchant', login: 'dashboard', signup: 'join', register: 'join', api: 'developers', dev: 'developers' };
  const words = s => s.toLowerCase().replace(/['’]/g, '').split(/[^a-z0-9]+/).filter(Boolean);

  const input = $('[data-q]'), ask = $('[data-ask]'), chips = $('[data-chips]'), peek = $('[data-peek]'), count = $('[data-count]'), clear = $('[data-clear]');
  const drawer = $('[data-drawer]'), empty = $('[data-empty]'), tabs = $$('[data-topic]');
  if (!input || !drawer) return;

  const items = $$('[data-qa]').map((el, i) => {
    const qEl = $('.hp-qa__q', el), aEl = $('.hp-qa__a p', el), topic = el.closest('[data-group]').dataset.group;
    const q = qEl.textContent, a = aEl.textContent, group = $('.hp-group__h', el.closest('[data-group]')).lastChild.textContent;
    return { el, i, qEl, aEl, q, a, topic, hay: words(`${q} ${a} ${group}`) };
  });
  let topic = 'all';

  const hit = (it, t) => it.hay.some(w => w.startsWith(t) || (t.length >= 4 && w.includes(t)));
  const mark = (text, toks) => {
    if (!toks.length) return esc(text);
    const re = new RegExp(`\\b(${toks.map(t => t.replace(/[^a-z0-9]/g, '')).filter(Boolean).join('|')})[a-z0-9]*`, 'gi');
    return esc(text).replace(re, m => `<mark>${m}</mark>`);
  };

  const run = (from = 'type') => {
    const raw = words(input.value);
    const toks = raw.map(w => ({ w, stop: STOP.has(w) || w.length < 2, t: SYN[w] || w }));
    const live = [...new Set(toks.filter(x => !x.stop).map(x => x.t))];
    const match = it => live.every(t => hit(it, t));

    // chips: one per typed word, with how many answers it finds
    chips.innerHTML = toks.map((x, k) => {
      const n = x.stop ? 0 : items.filter(it => hit(it, x.t)).length;
      const cls = x.stop ? ' hp-chip--stop' : n ? '' : ' hp-chip--none';
      const note = x.stop ? 'skipped' : `${n}`;
      return `<li class="hp-chip${cls}"><span>${esc(x.w)}</span><small>${note}</small><button type="button" data-drop="${k}" aria-label="Remove ${esc(x.w)}"><i class="ph ph-x" aria-hidden="true"></i></button></li>`;
    }).join('');
    ask.classList.toggle('is-typing', raw.length > 0);
    clear.hidden = !input.value;

    // tabs show how many answers each topic holds for this search
    const per = { all: 0 }; items.forEach(it => { if (match(it)) { per.all++; per[it.topic] = (per[it.topic] || 0) + 1; } });
    tabs.forEach(b => { const n = per[b.dataset.topic] || 0; $(`[data-n]`, b).textContent = n; b.classList.toggle('is-empty', !n); });

    // the drawer
    let shown = 0;
    const seen = [];
    items.forEach(it => {
      const ok = match(it) && (topic === 'all' || it.topic === topic);
      it.el.hidden = !ok;
      it.qEl.innerHTML = mark(it.q, live); it.aEl.innerHTML = mark(it.a, live);
      if (ok) { shown++; seen.push(it); }
    });
    $$('[data-group]', drawer).forEach(g => { g.hidden = !$$('[data-qa]', g).some(q => !q.hidden); });
    empty.hidden = shown > 0;
    if (live.length && shown && shown <= 2 && from === 'type') seen.forEach(it => { if (!it.el.open) open(it.el); });

    const old = count.dataset.n; count.dataset.n = shown;
    count.innerHTML = `<b>${shown}</b> answer${shown === 1 ? '' : 's'}${topic !== 'all' ? ' in this topic' : ''}`;
    if (old !== String(shown) && !still) { count.classList.remove('is-bump'); void count.offsetWidth; count.classList.add('is-bump'); }

    // the top matches slide into the desk
    const top = live.length ? items.filter(match).slice(0, 3) : [];
    peek.innerHTML = top.map(it => `<li><button type="button" data-peek-go="${it.i}"><span><b>${mark(it.q, live)}</b><small>${mark(it.a, live)}</small></span><i class="ph ph-arrow-down-right" aria-hidden="true"></i></button></li>`).join('');
    if (live.length) award(20, 'you asked the desk', 'help-search');
  };

  const open = el => { el.open = true; };
  const go = (it) => {
    if (topic !== 'all' && it.topic !== topic) setTopic('all', true);
    open(it.el);
    it.el.scrollIntoView({ behavior: still ? 'auto' : 'smooth', block: 'center' });
    it.el.classList.remove('is-flash'); void it.el.offsetWidth; if (!still) it.el.classList.add('is-flash');
    setTimeout(() => $('summary', it.el).focus({ preventScroll: true }), still ? 0 : 450);
  };

  const setTopic = (t, quiet) => {
    topic = t;
    const strip = $('[data-tabs]');
    tabs.forEach(b => {
      b.setAttribute('aria-pressed', b.dataset.topic === t);
      // on narrow screens the tabs scroll sideways: bring the picked one into view without moving the page
      if (b.dataset.topic === t && strip.scrollWidth > strip.clientWidth) {
        const l = b.offsetLeft, pad = parseFloat(getComputedStyle(strip).paddingLeft) || 0;
        if (l < strip.scrollLeft + pad || l + b.offsetWidth > strip.scrollLeft + strip.clientWidth - pad) strip.scrollTo({ left: l - pad, behavior: still || quiet ? 'instant' : 'smooth' });
      }
    });
    drawer.dataset.on = t;
    drawer.classList.toggle('is-one', t !== 'all');
    run('tab');
    if (!quiet) award(10, 'you pulled a tab', 'help-tab');
  };

  input.addEventListener('input', () => run());
  input.addEventListener('keydown', e => {
    if (e.key === 'Escape' && input.value) { e.preventDefault(); input.value = ''; run(); }
    if (e.key === 'Enter') { e.preventDefault(); const first = $('button', peek); if (first) first.click(); }
  });
  clear.addEventListener('click', () => { input.value = ''; run(); input.focus(); });
  $('[data-reset]').addEventListener('click', () => { input.value = ''; setTopic('all', true); input.focus(); });
  chips.addEventListener('click', e => {
    const b = e.target.closest('[data-drop]'); if (!b) return;
    const raw = words(input.value); raw.splice(+b.dataset.drop, 1);
    input.value = raw.join(' '); run(); input.focus();
  });
  $$('[data-try]').forEach(b => b.addEventListener('click', () => { input.value = b.dataset.try; run(); input.focus(); }));
  peek.addEventListener('click', e => { const b = e.target.closest('[data-peek-go]'); if (b) go(items[+b.dataset.peekGo]); });
  tabs.forEach(b => b.addEventListener('click', () => setTopic(b.dataset.topic)));

  items.forEach(it => it.el.addEventListener('toggle', () => {
    if (!it.el.open) return;
    it.el.classList.remove('is-opening'); void it.el.offsetWidth; it.el.classList.add('is-opening');
    award(10, 'you opened an answer', 'help-open');
  }));

  // links like /help/#g-business open that topic
  const fromHash = () => {
    const g = location.hash.match(/^#g-(\w+)/);
    if (!g || !tabs.some(b => b.dataset.topic === g[1])) return;
    setTopic(g[1], true);
    // 'instant': the page has smooth scroll-behavior, and the browser's own jump to #g-… would otherwise win and hide the tabs
    const toFiles = () => $('.hp-files').scrollIntoView({ behavior: 'instant', block: 'start' });
    toFiles(); requestAnimationFrame(toFiles);
  };
  addEventListener('hashchange', fromHash);
  if (/^#g-/.test(location.hash)) addEventListener('load', () => fromHash(), { once: true });
  const q = new URLSearchParams(location.search).get('q');
  if (q) input.value = q.slice(0, 80);
  run('init'); fromHash();

  /* ---------- the desk bell ---------- */
  const bell = $('[data-bell]'), note = $('[data-bell-note]'), goRow = $('[data-bell-go]');
  if (bell) {
    const LINES = ['Ding! Ada is on WhatsApp, any time.', 'Ding! Or write to the team. We reply by email.', 'Ding! Someone will be right with you.'];
    let n = 0;
    bell.addEventListener('click', () => {
      note.textContent = LINES[n++ % LINES.length];
      if (!still) {
        bell.classList.remove('is-ding'); void bell.offsetWidth; bell.classList.add('is-ding');
        goRow.classList.remove('is-called'); void goRow.offsetWidth; goRow.classList.add('is-called');
      }
      award(15, 'you rang for help', 'help-bell');
    });
  }
})();

/* Live chat: the client's team will add the 24/7 widget; until then the button says so. */
(() => {
  const b = document.querySelector('[data-livechat]'), n = document.querySelector('[data-livechat-note]');
  if (b && n) b.addEventListener('click', () => { n.hidden = false; b.setAttribute('aria-describedby', 'lc-note'); n.id = 'lc-note'; });
})();
