/* Stories: the toys. Uses window.BV from v4.js. */
(() => {
  const { $, $$, still, award } = window.BV;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  /* ---------- 1. Polaroids: pick one up, drag it round the table ---------- */
  const table = $('[data-table]');
  if (table) {
    const pols = $$('[data-pol]', table); let top = pols.length + 1;
    pols.forEach((p, i) => { p.style.zIndex = i + 1; p._dx = 0; p._dy = 0; });
    const lift = (p) => { p.style.zIndex = ++top; };
    const move = (p, dx, dy) => {
      const tb = table.getBoundingClientRect(), x0 = p.offsetLeft, y0 = p.offsetTop;
      p._dx = clamp(dx, -x0 - 20, tb.width - x0 - p.offsetWidth + 20);
      p._dy = clamp(dy, -y0 - 20, tb.height - y0 - p.offsetHeight + 10);
      p.style.setProperty('--dx', p._dx + 'px'); p.style.setProperty('--dy', p._dy + 'px');
    };
    pols.forEach(p => {
      let sx, sy, bx, by, moved = false, on = false;
      p.addEventListener('pointerdown', e => {
        on = true; moved = false; sx = e.clientX; sy = e.clientY; bx = p._dx; by = p._dy;
        lift(p); p.classList.add('is-up'); try { p.setPointerCapture(e.pointerId); } catch (_) {}
      });
      p.addEventListener('pointermove', e => {
        if (!on) return; const dx = e.clientX - sx, dy = e.clientY - sy;
        if (Math.abs(dx) + Math.abs(dy) > 4) moved = true;
        move(p, bx + dx, by + dy);
      });
      const up = () => { if (!on) return; on = false; p.classList.remove('is-up'); if (moved) award(20, 'you picked up a photo', 'st-pol'); };
      p.addEventListener('pointerup', up); p.addEventListener('pointercancel', up);
      p.addEventListener('click', () => lift(p));
      p.addEventListener('keydown', e => {
        const d = { ArrowLeft: [-24, 0], ArrowRight: [24, 0], ArrowUp: [0, -24], ArrowDown: [0, 24] }[e.key]; if (!d) return;
        e.preventDefault(); lift(p); move(p, p._dx + d[0], p._dy + d[1]); award(20, 'you picked up a photo', 'st-pol');
      });
    });
  }

  /* ---------- 2. The zine: turn the pages ---------- */
  const zine = $('[data-zine]');
  if (zine) {
    const J = $$('[data-zine-src] li', zine).map(li => ({ img: li.dataset.img, earn: li.dataset.earn, spend: li.dataset.spend, h: $('h3', li).textContent, p: $('p', li).textContent }));
    const book = $('[data-book]', zine), count = $('[data-zine-count]', zine), prev = $('[data-zine-prev]', zine), next = $('[data-zine-next]', zine);
    const cover = () => `<div class="pg pg--cover"><span class="mono">BVNDLE STORIES · ISSUE 01</span><b>Where the Coins <em>went.</em></b><span>Four example journeys <i class="ph ph-arrow-right"></i></span></div>`;
    const intro = () => `<div class="pg pg--intro"><i class="ph ph-notebook"></i><p>Not real members, yet.</p><small>These examples show how Coins move. Real stories publish only with written permission.</small></div>`;
    const photo = (j, tag = true) => `<div class="pg pg--photo"><img src="/assets/img/${j.img}.webp" alt="" loading="lazy">${tag ? '<span class="pg__ex">Example</span>' : ''}</div>`;
    const text = (j, i) => `<div class="pg pg--text"><span class="pg__no">${String(i + 1).padStart(2, '0')} / 04</span><h3>${j.h}</h3><p>${j.p}</p>
      <div class="ledger"><div class="is-in"><span>EARNED</span><b>${j.earn}</b></div><div class="is-out"><span>SPENT</span><b>${j.spend}</b></div><div><span>COINS</span><small>Example</small></div></div></div>`;
    const end = () => `<div class="pg pg--end"><b>Yours could be next.</b><a class="btn btn--dark" href="#share">Share your story <i class="ph ph-arrow-right"></i></a></div>`;
    const LABELS = ['Cover', ...J.map((_, i) => `Journey ${i + 1} of ${J.length}`), 'The end'];
    let f = 0, leaves = [], mode = '';
    const build = () => {
      const m = innerWidth < 700 ? 'single' : 'spread'; if (m === mode) return; mode = m;
      let base, L;
      if (m === 'spread') {
        base = `<div class="book__base"><div>${intro()}</div><div>${end()}</div></div>`;
        L = [[cover(), photo(J[0])], ...J.map((j, i) => [text(j, i), i < J.length - 1 ? photo(J[i + 1]) : photo({ img: 'friends-park' }, false)])];
      } else {
        base = `<div class="book__base"><div></div><div>${end()}</div></div>`;
        L = [[cover(), ''], ...J.map((j, i) => [`<div class="pg pg--single">${photo(j)}${text(j, i)}</div>`, ''])];
      }
      book.innerHTML = base + L.map(([a, b]) => `<div class="leaf"><div class="leaf__front">${a}</div><div class="leaf__back">${b || '<div class="pg"></div>'}</div></div>`).join('');
      leaves = $$('.leaf', book); f = Math.min(f, leaves.length); lay(true);
    };
    const lay = (quiet) => {
      leaves.forEach((l, i) => {
        const was = l.classList.contains('is-flipped'), now = i < f;
        l.classList.toggle('is-flipped', now);
        l.style.zIndex = now ? i + 1 : leaves.length * 2 - i;
        if (was !== now && !quiet && !still) { l.classList.add('is-moving'); setTimeout(() => l.classList.remove('is-moving'), 900); }
        $$('a, button', l).forEach(x => x.tabIndex = -1);
      });
      // only the end page's button is reachable, and only when it shows
      $$('.book__base a', book).forEach(a => a.tabIndex = f === leaves.length ? 0 : -1);
      count.textContent = LABELS[f]; prev.disabled = f === 0; next.disabled = f === leaves.length;
    };
    const go = (d) => { const n = clamp(f + d, 0, leaves.length); if (n === f) return; f = n; lay(); if (f === leaves.length) award(40, 'you read the whole zine', 'st-zine'); };
    prev.addEventListener('click', () => go(-1)); next.addEventListener('click', () => go(1));
    book.addEventListener('keydown', e => { if (e.key === 'ArrowRight') { e.preventDefault(); go(1); } if (e.key === 'ArrowLeft') { e.preventDefault(); go(-1); } });
    let sx = null;
    book.addEventListener('pointerdown', e => { sx = e.clientX; });
    book.addEventListener('pointercancel', () => { sx = null; });   // the browser took the gesture (vertical scroll)
    book.addEventListener('pointerup', e => {
      if (sx === null || e.target.closest('a, button')) { sx = null; return; }
      const dx = e.clientX - sx; sx = null;
      if (Math.abs(dx) > 50) { go(dx < 0 ? 1 : -1); return; }
      const b = book.getBoundingClientRect();
      if (mode === 'single') go(1); else go(e.clientX > b.left + b.width / 2 ? 1 : -1);
    });
    zine.classList.add('is-ready');
    build(); addEventListener('resize', build);
  }

  /* ---------- 3. Film strip and loupe ---------- */
  const FR = [
    { t: 'The situation', p: 'Who they are.', i: 'ph-map-pin' },
    { t: 'How they earned', p: 'The everyday action.', i: 'ph-arrows-left-right' },
    { t: 'The Coins', p: 'How many, and from whom.', i: 'ph-coins' },
    { t: 'The redemption', p: 'What they got, and where.', i: 'ph-fork-knife' },
    { t: 'In their words', p: 'A quote and photo, with permission.', i: 'ph-chat-circle-text' },
  ];
  const frames = $$('[data-frame]');
  if (frames.length) {
    const ic = $('[data-loupe-ic]'), n = $('[data-loupe-n]'), t = $('[data-loupe-t]'), pp = $('[data-loupe-p]');
    const seen = new Set([0]);
    const pick = (k, focus) => {
      frames.forEach((b, i) => { b.setAttribute('aria-selected', i === k); b.tabIndex = i === k ? 0 : -1; });
      frames[k].classList.add('is-seen'); if (focus) frames[k].focus();
      const d = FR[k]; ic.className = `ph ${d.i}`; n.textContent = `Frame ${k + 1} of 5`; t.textContent = d.t; pp.textContent = d.p;
      if (!still) { void ic.offsetWidth; ic.classList.add('is-in'); }
      seen.add(k); if (seen.size === FR.length) award(30, 'you checked every frame', 'st-film');
    };
    frames.forEach((b, i) => {
      b.addEventListener('click', () => pick(i));
      b.addEventListener('keydown', e => {
        const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!d) return;
        e.preventDefault(); pick((i + d + FR.length) % FR.length, true);
      });
    });
    frames[0].classList.add('is-seen');
  }

  /* ---------- 4. The postcard: fill it in, post it ---------- */
  const form = $('[data-pform]');
  if (form) {
    const card = $('[data-pcard]'), err = $('[data-perr]'), back = $('.pcard__back', card);
    form.addEventListener('submit', e => {
      e.preventDefault(); let ok = true, first = null;
      $$('input, textarea', form).forEach(x => {
        const bad = x.type === 'checkbox' ? !x.checked : !x.value.trim();
        x.closest('.pf, .pcheck').classList.toggle('is-bad', bad); x.setAttribute('aria-invalid', bad);
        if (bad) { ok = false; first = first || x; }
      });
      err.hidden = ok;
      if (!ok) { first.focus(); return; }
      // TODO: send to the content team inbox. Prototype: nothing leaves the page.
      card.classList.add('is-sent'); form.inert = true; back.inert = false;
      setTimeout(() => $('[data-pagain]').focus({ preventScroll: true }), still ? 0 : 600);
      award(50, 'you posted a story', 'st-post');
    });
    form.addEventListener('input', e => { const w = e.target.closest('.pf, .pcheck'); if (w) w.classList.remove('is-bad'); });
    back.inert = true;
    $('[data-pagain]').addEventListener('click', () => { form.reset(); card.classList.remove('is-sent'); form.inert = false; back.inert = true; $('input', form).focus(); });
  }
})();
