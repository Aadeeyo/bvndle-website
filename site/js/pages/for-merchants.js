/* For merchants: the toys. Uses window.BV from v4.js. */
(() => {
  const { $, $$, still, award } = window.BV;

  /* ---------- 1. Flip the sign: closed, people walk past; open, they come in ---------- */
  const shop = $('[data-fm-shop]');
  if (shop) {
    const sign = $('[data-fm-sign]', shop), street = $('[data-fm-street]', shop), door = $('[data-fm-door]', shop), walkers = $$('.fm-walker', shop);
    const cnt = $('[data-fm-count]', shop), pop = $('[data-fm-pop]', shop), hint = $('[data-fm-hint]', shop);
    let open = false, n = 0, k = 0, timer = null, popT;
    const geo = () => {
      const s = street.getBoundingClientRect(), d = door.getBoundingClientRect();
      street.style.setProperty('--from', `${s.width + 10}px`);
      street.style.setProperty('--to', `${d.left - s.left + d.width / 2 - 29}px`);
    };
    const flash = () => { pop.classList.add('is-on'); clearTimeout(popT); popT = setTimeout(() => pop.classList.remove('is-on'), 1500); };
    const send = () => {
      const w = walkers[k++ % walkers.length];
      if (w.classList.contains('is-in') || w.classList.contains('is-past')) return;
      w.classList.add(open ? 'is-in' : 'is-past');
    };
    walkers.forEach(w => w.addEventListener('animationend', e => {
      if (e.target !== w) return;
      if (w.classList.contains('is-in')) { n++; cnt.textContent = n; flash(); }
      w.classList.remove('is-in', 'is-past');
    }));
    const run = on => { clearInterval(timer); timer = null; if (on && !still) { send(); timer = setInterval(send, 1500); } };
    if (still) shop.classList.add('is-still');
    sign.addEventListener('click', () => {
      open = !open;
      sign.setAttribute('aria-checked', open);
      shop.classList.toggle('is-open', open);
      hint.innerHTML = open ? '<i class="ph-fill ph-coin"></i>Open for Coins. In they come.' : '<i class="ph ph-hand-tap"></i>Flip the sign. Watch the street.';
      if (still && open) { n += walkers.length; cnt.textContent = n; flash(); }
      if (open) award(30, 'you opened your shop to Coins', 'fm-sign');
    });
    addEventListener('resize', geo); geo();
    if (document.fonts) document.fonts.ready.then(geo);
    new IntersectionObserver(es => run(es[0].isIntersecting)).observe(shop);
  }

  /* ---------- 2. The stamp card ---------- */
  const card = $('[data-fm-card]');
  if (card) {
    const spots = $$('[data-fm-spot]', card), msg = $('[data-fm-card-msg]', card), btn = $('[data-fm-stamp]', card), lbl = $('span', btn);
    const sync = () => {
      const done = spots.filter(s => s.getAttribute('aria-pressed') === 'true').length, full = done === spots.length;
      card.classList.toggle('is-full', full);
      msg.textContent = full ? "Card full. That's a repeat customer." : done ? `${done} of 4 stamped. Keep going.` : 'Tap a circle to stamp it.';
      lbl.textContent = full ? 'Start a new card' : 'Stamp the next one';
      if (full) award(40, 'you filled the stamp card', 'fm-card');
    };
    const stamp = s => { s.setAttribute('aria-pressed', s.getAttribute('aria-pressed') !== 'true'); sync(); };
    spots.forEach(s => s.addEventListener('click', () => stamp(s)));
    btn.addEventListener('click', () => {
      if (card.classList.contains('is-full')) { spots.forEach(s => s.setAttribute('aria-pressed', 'false')); sync(); return; }
      const next = spots.find(s => s.getAttribute('aria-pressed') !== 'true'); if (next) stamp(next);
    });
  }

  /* ---------- 3. Swing tags: pick a tool ---------- */
  const tags = $$('[data-fm-tags] [role="tab"]');
  if (tags.length) {
    const pick = (i, focus) => {
      tags.forEach((t, j) => {
        const on = i === j; t.setAttribute('aria-selected', on); t.tabIndex = on ? 0 : -1;
        const p = $('#' + t.getAttribute('aria-controls')); p.hidden = !on;
        if (on) { p.classList.remove('is-in'); void p.offsetWidth; p.classList.add('is-in'); }
      });
      if (!still) { const t = tags[i]; t.classList.remove('is-swing'); void t.offsetWidth; t.classList.add('is-swing'); }
      if (focus) tags[i].focus();
      award(10, 'you pulled a tag', 'fm-tag');
    };
    tags.forEach((t, i) => {
      t.addEventListener('click', () => pick(i));
      t.addEventListener('keydown', e => {
        const d = { ArrowRight: 1, ArrowLeft: -1, Home: -i, End: tags.length - 1 - i }[e.key]; if (d === undefined) return;
        e.preventDefault(); pick((i + d + tags.length) % tags.length, true);
      });
    });
    // the offer days
    const days = $$('[data-fm-days] button'), out = $('[data-fm-days-out]');
    const NAMES = days.map(b => b.textContent);
    const say = () => {
      const on = days.map(b => b.getAttribute('aria-pressed') === 'true');
      if (!on.some(Boolean)) { out.textContent = 'Pick at least one day'; return; }
      // group runs of consecutive days
      const runs = []; let s = -1;
      on.concat(false).forEach((v, j) => { if (v && s < 0) s = j; if (!v && s >= 0) { runs.push(s === j - 1 ? NAMES[s] : `${NAMES[s]} to ${NAMES[j - 1]}`); s = -1; } });
      out.textContent = on.every(Boolean) ? 'Runs every day' : `Runs ${runs.join(', ')}`;
    };
    days.forEach(b => b.addEventListener('click', () => { b.setAttribute('aria-pressed', b.getAttribute('aria-pressed') !== 'true'); say(); award(10, 'you set up an offer', 'fm-days'); }));
  }

  /* ---------- 4. Tick the steps, cut the ribbon ---------- */
  const open = $('[data-fm-open]');
  if (open) {
    const steps = $$('[data-fm-step]', open), cut = $('[data-fm-cut]', open);
    steps.forEach(s => s.addEventListener('click', () => s.setAttribute('aria-pressed', s.getAttribute('aria-pressed') !== 'true')));
    cut.addEventListener('click', () => {
      if (open.classList.contains('is-cut')) { open.classList.remove('is-cut'); steps.forEach(s => s.setAttribute('aria-pressed', 'false')); cut.innerHTML = '<i class="ph ph-scissors"></i>Cut the ribbon'; return; }
      const left = steps.filter(s => s.getAttribute('aria-pressed') !== 'true');
      const gap = still ? 0 : 160;
      left.forEach((s, j) => setTimeout(() => s.setAttribute('aria-pressed', 'true'), j * gap));
      setTimeout(() => {
        open.classList.add('is-cut'); cut.innerHTML = '<i class="ph-fill ph-confetti"></i>You\'re live';
        award(40, 'you cut the ribbon', 'fm-ribbon');
      }, left.length * gap + 60);
    });
  }

  /* ---------- the form (demo only: nothing is sent) ---------- */
  const form = $('[data-fm-form]');
  if (form) {
    const err = $('[data-fm-err]', form), done = $('[data-fm-done]', form);
    form.addEventListener('submit', e => {
      e.preventDefault();
      const bad = $$('input, select', form).filter(f => !f.checkValidity());
      $$('input, select', form).forEach(f => f.setAttribute('aria-invalid', !f.checkValidity()));
      if (bad.length) { err.textContent = `Please check ${bad.length === 1 ? 'one field' : bad.length + ' fields'}.`; bad[0].focus(); return; }
      err.textContent = ''; done.hidden = false; done.focus();
      award(50, 'you applied as a merchant', 'fm-form');
    });
    form.addEventListener('input', e => { if (e.target.getAttribute('aria-invalid') === 'true' && e.target.checkValidity()) e.target.setAttribute('aria-invalid', 'false'); });
  }

  /* ---------- 5. Tear-off flyer ---------- */
  const flyer = $('[data-fm-flyer]');
  if (flyer) {
    const tabs = $$('.fm-tab', flyer), ans = $('[data-fm-answer]', flyer);
    tabs.forEach(t => t.addEventListener('click', () => {
      tabs.forEach(x => x.setAttribute('aria-expanded', x === t));
      t.classList.add('is-torn');
      ans.innerHTML = `<p class="fm-flyer__q mono">${t.textContent}</p><p class="fm-flyer__t">${t.dataset.a}</p>`;
      if (!still) { ans.classList.remove('is-in'); void ans.offsetWidth; ans.classList.add('is-in'); }
      award(10, 'you tore off a tab', 'fm-tab');
    }));
  }
})();
