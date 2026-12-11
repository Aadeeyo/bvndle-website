/* Where to spend: the toys. Uses window.BV from v4.js. */
(() => {
  const { $, $$, still, A, award } = window.BV;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  /* Merchant records (example offers, from the content brief). TODO: CMS-backed, verified records. */
  const M = {
    cellar:   { n: 'Cellar Central', logo: 'cellar-central.png', cat: 'food', sub: 'Food and drink, Lagos', where: 'instore', type: 'mixed', offer: 'Lunch for two', c: 'var(--pink-card)',
                // client's exact copy (4 Dec 2026): "you pay 3,500, you earn 300BC, Valid for one year"
                fields: [['You pay', '3,500'], ['You earn', '300BC'], ['Valid for', 'one year']] },
    padrino:  { n: 'El Padrino', logo: 'el-padrino.png', cat: 'food', sub: 'Restaurant, Lagos', where: 'instore', type: 'mixed', offer: 'Dinner offer', coins: 600, cash: '₦5,000', c: 'var(--purple-card)' },
    chowdeck: { n: 'Chowdeck', logo: 'chowdeck.svg', cat: 'food', sub: 'Food delivery, online', where: 'online', type: 'coins', offer: 'Delivery offer', coins: 200, c: 'var(--green)' },
    herel:    { n: 'Herel Play', logo: 'herel-play.png', cat: 'entertainment', sub: 'Entertainment, Lagos', where: 'instore', type: 'mixed', offer: 'Game night', coins: 700, cash: '₦4,000', c: 'var(--yellow)' },
    medplus:  { n: 'Medplus', logo: 'medplus.png', cat: 'health', sub: 'Pharmacy, Lagos', where: 'instore', type: 'coins', offer: 'Wellness voucher', coins: 500, c: 'var(--pink)' },
  };
  const price = m => `${m.coins} Coins${m.cash ? ' + ' + m.cash : ''}`;

  /* ---------- 1. The high street: one category row + search filter the shopfront list (and the map pins) ---------- */
  const state = { cat: 'all', q: [] };   // one category state for the list and the map
  const catHooks = [];                   // other sections subscribe to category changes
  const mktHooks = [];                   // the marketplace follows the category row and search
  let setCat = () => {};
  const track = $('[data-ws-track]');
  if (track) {
    const shops = $$('.ws-shop[data-shop]', track), letCard = $('[data-ws-let]', track);
    const input = $('[data-ws-search]'), open = $('[data-ws-open]'), none = $('[data-ws-street-none]');
    const more = $('[data-ws-more]'), moreL = $('[data-ws-more-l]'), moreN = $('[data-ws-more-n]');
    const cats = $('[data-ws-cats]'), row = $('[data-ws-cats-row]'), chips = $$('button', row);
    const phone = matchMedia('(max-width: 699px)'), SHOW = 4;
    const outT = new Map();
    let expanded = false;
    const catName = () => chips.find(c => c.dataset.v === state.cat).textContent;
    const matches = s => (state.cat === 'all' || s.dataset.cat === state.cat) && state.q.every(w => s.dataset.name.includes(w));

    // shutters roll up one by one the first time the street is seen
    if (!still) {
      shops.forEach(s => s.classList.add('is-shut'));
      new IntersectionObserver((es, o) => {
        if (!es[0].isIntersecting) return; o.disconnect();
        shops.forEach((s, i) => setTimeout(() => { if (!s.classList.contains('is-miss')) s.classList.remove('is-shut'); }, 250 + i * 160));
      }, { threshold: .2 }).observe(track);
    }

    // say what is showing; `reveal` animates cards that just appeared from Expand all
    const layout = (reveal = false) => {
      const hits = shops.filter(matches), small = phone.matches;
      shops.forEach(s => {
        const ok = hits.includes(s), was = !s.classList.contains('is-miss');
        clearTimeout(outT.get(s));
        $('a', s).tabIndex = ok ? 0 : -1;
        if (ok) {
          s.hidden = false; s.classList.remove('is-miss', 'is-shut');
          if (!was && !still) { s.classList.remove('is-hit'); void s.offsetWidth; s.classList.add('is-hit'); }
        } else if (was) {
          // the shutter rolls down, then the shop steps out of the list (straight away on phones / reduced motion)
          s.classList.add('is-miss', 'is-shut');
          if (still || small) s.hidden = true; else outT.set(s, setTimeout(() => { s.hidden = true; }, 650));
        }
      });
      // phones: four boxes at a time; Expand all shows every offer
      const list = [...hits, letCard], cut = small && !expanded;
      list.forEach((s, i) => {
        const over = cut && i >= SHOW, wasOver = s.classList.contains('is-over');
        s.classList.toggle('is-over', over);
        s.classList.toggle('is-reveal', reveal && wasOver && !over && !still);
      });
      const extra = Math.max(0, list.length - SHOW);
      more.hidden = !(small && extra);
      more.setAttribute('aria-expanded', expanded);
      moreL.textContent = expanded ? 'Show fewer' : 'Expand all';
      moreN.textContent = expanded ? '' : `+${extra}`;
      none.hidden = hits.length > 0;
      const n = hits.length, shown = cut ? Math.min(n, SHOW) : n;
      const where = (state.cat !== 'all' ? ` in ${catName()}` : '') + (state.q.length ? ` for "${input.value.trim()}"` : '');
      open.textContent = !n ? `No places open${where}`
        : shown < n ? `Showing ${shown} of ${n} places${where}`
        : small && expanded && extra ? `Showing all ${n} places${where}`
        : `${n} place${n === 1 ? '' : 's'} open${where}`;
      mktHooks.forEach(fn => fn());
    };

    let first = true;
    input.addEventListener('input', () => {
      state.q = input.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
      layout();
      if (first && state.q.length) { first = false; award(15, 'you searched the street', 'ws-search'); }
    });

    // the category row: one straight line, scrolls sideways when it does not fit, with a soft fade on the hidden side
    const edges = () => {
      const max = row.scrollWidth - row.clientWidth;
      cats.classList.toggle('is-l', row.scrollLeft > 2);
      cats.classList.toggle('is-r', max > 2 && row.scrollLeft < max - 2);
    };
    row.addEventListener('scroll', edges, { passive: true });
    addEventListener('resize', edges); edges();
    setCat = (v, fromUser) => {
      state.cat = v;
      chips.forEach(c => { const on = c.dataset.v === v; c.classList.toggle('is-on', on); c.setAttribute('aria-pressed', on); });
      layout(); catHooks.forEach(fn => fn(catName()));
      if (fromUser) award(10, 'you picked a category', 'ws-filter');
    };
    chips.forEach(c => {
      c.addEventListener('click', () => setCat(c.dataset.v, true));
      c.addEventListener('focus', () => {   // keep a keyboard-focused chip in view inside the row
        const l = c.offsetLeft, r = l + c.offsetWidth;
        if (l < row.scrollLeft + 24) row.scrollLeft = l - 24; else if (r > row.scrollLeft + row.clientWidth - 24) row.scrollLeft = r - row.clientWidth + 24;
      });
    });

    more.addEventListener('click', () => {
      expanded = !expanded; layout(expanded);
      if (!expanded) more.scrollIntoView({ block: 'nearest', behavior: still ? 'auto' : 'smooth' });
      else award(10, 'you opened every shop', 'ws-more');
    });
    phone.addEventListener('change', () => layout());

    $('[data-ws-street-reset]').addEventListener('click', () => {
      input.value = ''; state.q = []; setCat('all');
      chips[0].focus({ preventScroll: true });
    });
    $$('[data-ws-cat-jump]').forEach(a => a.addEventListener('click', e => {
      e.preventDefault();
      cats.scrollIntoView({ block: 'center', behavior: still ? 'auto' : 'smooth' });
      chips.find(c => c.dataset.v === state.cat).focus({ preventScroll: true });
    }));
    layout();
  }


  /* ---------- 2. Special offers (8 Dec 2026): the hero's category + search filter this shelf too;
     a shopfront (or a menu row) narrows it to that shop. Replaces the city map and the voucher. ---------- */
  const mkt = $('[data-mkt]');
  if (mkt) {
    const prods = $$('.ws-prod', mkt), count = $('[data-mkt-count]'), none = $('[data-mkt-none]');
    const clear = $('[data-mkt-clear]'), shopOut = $('[data-mkt-shop]');
    let shop = null;
    const run = () => {
      let n = 0;
      prods.forEach(p => {
        const ok = (!shop || p.dataset.shop === shop) && (state.cat === 'all' || p.dataset.cat === state.cat) && state.q.every(w => p.dataset.name.includes(w));
        p.hidden = !ok; if (ok) n++;
      });
      none.hidden = n > 0;
      count.textContent = `${n} product${n === 1 ? '' : 's'}${shop ? ' from ' + M[shop].n : ''}`;
      clear.hidden = !shop; shopOut.textContent = shop ? M[shop].n : '';
    };
    $$('[data-pick]').forEach(a => a.addEventListener('click', () => { if (M[a.dataset.pick]) { shop = a.dataset.pick; run(); } }));
    clear.addEventListener('click', () => { shop = null; run(); count.focus?.(); });
    mktHooks.push(() => { shop = null; run(); });
    run();
  }

  /* ---------- 4. The menu: filter, and a photo peeks out under the cursor ---------- */
  const menu = $('[data-ws-menu]');
  if (menu) {
    const rows = $$('[data-ws-dishes] > li', menu), peek = $('[data-ws-peek]', menu);
    $$('[data-m]', menu).forEach((b, _, all) => b.addEventListener('click', () => {
      all.forEach(x => { x.classList.toggle('is-on', x === b); x.setAttribute('aria-pressed', x === b); });
      rows.forEach(r => { const ok = b.dataset.m === 'all' || r.dataset.cat === b.dataset.m; r.hidden = !ok; r.classList.toggle('is-in', ok && !still); });
      award(10, 'you read the menu', 'ws-menu');
    }));
    const wide = matchMedia('(min-width: 700px)');   // checked live, so a window resized narrow stops the peek
    if (matchMedia('(hover: hover)').matches) {
      let tx = 0, ty = 0, x = 0, y = 0, raf = 0, on = false;
      const loop = () => { x += (tx - x) * (still ? 1 : .2); y += (ty - y) * (still ? 1 : .2);
        peek.style.transform = `translate(${x}px, ${y}px) rotate(${clamp((tx - x) * .08, -10, 10)}deg)`; raf = on ? requestAnimationFrame(loop) : 0; };
      $$('.ws-dish', menu).forEach(d => {
        d.addEventListener('pointerenter', () => { if (!wide.matches) return; peek.src = A('img/' + d.dataset.img + '.webp'); peek.classList.add('is-on'); on = true; if (!raf) raf = requestAnimationFrame(loop); });
        d.addEventListener('pointerleave', () => { peek.classList.remove('is-on'); on = false; });
      });
      menu.addEventListener('pointermove', e => {
        const b = menu.getBoundingClientRect(); tx = e.clientX - b.left + 24; ty = e.clientY - b.top - 130;
        if (tx + 240 > b.width) tx = e.clientX - b.left - 244;
        if (!peek.classList.contains('is-on')) { x = tx; y = ty; }
      });
    }
  }

  /* ---------- 5. The tear-off pad: count down to the festival ---------- */
  const pad = $('[data-ws-pad]');
  if (pad) {
    const box = $('[data-ws-sheets]', pad), tearBtn = $('[data-ws-tear]', pad), skip = $('[data-ws-skip]', pad);
    const DAY = 864e5, fest = new Date(2026, 11, 11), t0 = new Date(); t0.setHours(0, 0, 0, 0);
    const days = Math.round((fest - t0) / DAY);
    const W = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'], MO = ['JANUARY', 'FEBRUARY', 'MARCH', 'APRIL', 'MAY', 'JUNE', 'JULY', 'AUGUST', 'SEPTEMBER', 'OCTOBER', 'NOVEMBER', 'DECEMBER'];
    // sheets: today ... the 11th, then the festival sheet
    const sheets = [];
    for (let i = 0; i < Math.max(0, days); i++) { const d = new Date(t0.getTime() + i * DAY); sheets.push({ w: W[d.getDay()], n: d.getDate(), m: `${MO[d.getMonth()]} ${d.getFullYear()}`, f: `${days - i} day${days - i === 1 ? '' : 's'} to go` }); }
    sheets.push({ fest: true });
    let i = 0, busy = false;
    const html = s => s.fest
      ? `<span class="ws-sheet__w mono">FRI · SAT</span><b class="ws-sheet__n">11<span>&amp;</span>12</b><span class="ws-sheet__m mono">DECEMBER 2026</span><span class="ws-sheet__f">Festival days</span>`
      : `<span class="ws-sheet__w mono">${s.w}</span><b class="ws-sheet__n">${s.n}</b><span class="ws-sheet__m mono">${s.m}</span><span class="ws-sheet__f">${s.f}</span>`;
    const render = () => {
      box.innerHTML = '';
      if (sheets[i + 1]) { const u = document.createElement('div'); u.className = 'ws-sheet ws-sheet--under' + (sheets[i + 1].fest ? ' ws-sheet--fest' : ''); u.innerHTML = html(sheets[i + 1]); u.setAttribute('aria-hidden', 'true'); box.appendChild(u); }
      const t = document.createElement('div'); t.className = 'ws-sheet ws-sheet--top' + (sheets[i].fest ? ' ws-sheet--fest' : ''); t.innerHTML = html(sheets[i]); box.appendChild(t);
      // aria-disabled (not disabled) so keyboard focus is not dropped on the last sheet; tear() is a no-op there
      const last = !sheets[i + 1], hadSkip = document.activeElement === skip; tearBtn.setAttribute('aria-disabled', last); skip.hidden = last || i >= sheets.length - 2;
      if (hadSkip && skip.hidden) tearBtn.focus({ preventScroll: true });
      tearBtn.innerHTML = last ? '<i class="ph ph-confetti"></i>See you there' : '<i class="ph ph-scissors"></i>Tear off a day';
      if (!last) bindDrag(t);
    };
    const tear = (to = i + 1, dx = 0) => {
      if (busy || !sheets[i + 1]) return; busy = true;
      const t = $('.ws-sheet--top', box);
      const go = () => { i = Math.min(to, sheets.length - 1); busy = false; render(); if (!sheets[i + 1]) award(30, 'you counted down to the festival', 'ws-fest'); };
      if (still || !t) return go();
      t.style.setProperty('--tx', `${dx || (Math.random() * 80 - 20)}px`); t.style.setProperty('--tr', `${dx ? dx / 6 : 10 + Math.random() * 10}deg`);
      t.classList.remove('is-pull'); t.style.transform = ''; t.classList.add('is-torn'); setTimeout(go, 480);
    };
    const bindDrag = t => {
      let sy = null, sx = 0;
      t.addEventListener('pointerdown', e => { sy = e.clientY; sx = e.clientX; t.setPointerCapture(e.pointerId); t.classList.add('is-pull'); });
      t.addEventListener('pointermove', e => { if (sy === null) return; const dy = Math.max(0, e.clientY - sy), dx = e.clientX - sx; t.style.transform = `translate(${dx * .3}px, ${dy * .5}px) rotate(${dx * .05 + dy * .04}deg)`; });
      const up = e => { if (sy === null) return; const dy = e.clientY - sy, dx = e.clientX - sx; sy = null;
        if (e.type === 'pointercancel') { t.classList.remove('is-pull'); t.style.transform = ''; return; }   // the page took the gesture (a scroll)
        if (dy > 60 || Math.abs(dx) > 90) tear(i + 1, dx); else { t.classList.remove('is-pull'); t.style.transform = ''; if (Math.abs(dy) < 6 && Math.abs(dx) < 6) tear(); } };
      t.addEventListener('pointerup', up); t.addEventListener('pointercancel', up);
    };
    tearBtn.addEventListener('click', () => tear());
    skip.addEventListener('click', () => tear(sheets.length - 2));
    render();
  }

  /* ---------- 6. The shutter: pull it up to open your shop ---------- */
  const front = $('[data-ws-front]');
  if (front) {
    const sh = $('[data-ws-shutter]', front), hd = $('[data-ws-handle]', front);
    let p = 0;
    const set = (v, snap) => {
      p = clamp(v, 0, 100); sh.classList.toggle('is-snap', !!snap && !still); sh.style.setProperty('--p', p);
      hd.setAttribute('aria-valuenow', Math.round(p)); hd.setAttribute('aria-valuetext', p >= 100 ? 'Open' : p <= 0 ? 'Closed' : `${Math.round(p)}% open`);
      front.classList.toggle('is-open', p >= 100); front.classList.add('is-touched');
      if (p >= 100) award(25, 'you opened your shop', 'ws-shop');
    };
    const settle = () => set(p > 55 ? 100 : 0, true);
    let sy = null, sp = 0, moved = false;
    hd.addEventListener('pointerdown', e => { sy = e.clientY; sp = p; moved = false; hd.setPointerCapture(e.pointerId); });
    hd.addEventListener('pointermove', e => { if (sy === null) return; const dy = sy - e.clientY; if (Math.abs(dy) > 4) moved = true; set(sp + dy / sh.offsetHeight * 100); });
    const up = () => { if (sy === null) return; sy = null; if (moved) settle(); };
    hd.addEventListener('pointerup', up); hd.addEventListener('pointercancel', up);
    hd.addEventListener('click', () => { if (!moved) set(p >= 100 ? 0 : 100, true); moved = false; });
    hd.addEventListener('keydown', e => {
      const d = { ArrowUp: 20, ArrowRight: 20, ArrowDown: -20, ArrowLeft: -20, Home: -100, End: 100 }[e.key]; if (d === undefined) return;
      e.preventDefault(); set(p + d, true);
    });
  }
})();