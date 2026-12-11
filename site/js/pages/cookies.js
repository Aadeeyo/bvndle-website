/* Legal long-read (privacy, terms, cookies share this file; keep the three copies identical).
   Reading progress, scroll-spy on the contents rail, mobile contents bar, cookie preferences (cookies page only). Uses window.BV. */
(() => {
  const { $, $$, still, award } = window.BV;
  const prose = $('[data-lg-prose]');
  if (!prose) return;

  // reading time from the real word count
  const words = prose.textContent.trim().split(/\s+/).length, mins = Math.max(1, Math.round(words / 220));
  const t = $('[data-lg-time]'); if (t) t.textContent = `${mins} min`;

  // the stack deals itself in
  const stack = $('[data-lg-stack]'); if (stack && !still) stack.classList.add('is-in');

  const bar = $('[data-lg-bar]'), rail = $('[data-lg-rail]'), links = $$('[data-lg-link]'), dot = $('[data-lg-dot]');
  const heads = links.map(a => document.getElementById(a.getAttribute('href').slice(1))).filter(Boolean);
  const curN = $('[data-lg-n]'), cur = $('[data-lg-cur]'), toggle = $('[data-lg-toggle]');
  let on = -1, finished = false;

  const spy = () => {
    // progress through the prose only
    const r = prose.getBoundingClientRect(), total = r.height - innerHeight * .5;
    const p = Math.max(0, Math.min(1, (innerHeight * .35 - r.top) / Math.max(1, total)));
    bar.style.setProperty('--p', p.toFixed(4));
    if (p > .97 && !finished) { finished = true; award(25, 'you read the small print', 'lg-' + document.body.className); }

    const line = innerHeight * .3; let k = 0;
    heads.forEach((h, i) => { if (h.getBoundingClientRect().top <= line) k = i; });
    if (k === on) return; on = k;
    links.forEach((a, i) => { a.classList.toggle('is-on', i === k); a.classList.toggle('is-read', i < k); if (i === k) a.setAttribute('aria-current', 'location'); else a.removeAttribute('aria-current'); });
    const a = links[k];
    if (dot && a) { dot.style.setProperty('--dy', `${a.offsetTop + 7}px`); dot.style.height = `${a.offsetHeight - 14}px`; }
    if (curN && a) { curN.textContent = String(k + 1).padStart(2, '0'); cur.textContent = a.lastChild.textContent; }
  };
  addEventListener('scroll', spy, { passive: true }); addEventListener('resize', () => { on = -1; spy(); });
  if (document.fonts) document.fonts.ready.then(() => { on = -1; spy(); });
  spy();

  // mobile: the contents bar opens and closes
  const setOpen = v => { rail.classList.toggle('is-open', v); toggle.setAttribute('aria-expanded', v); if (v) { on = -1; spy(); } };
  toggle.addEventListener('click', () => setOpen(!rail.classList.contains('is-open')));
  rail.addEventListener('keydown', e => { if (e.key === 'Escape' && rail.classList.contains('is-open')) { setOpen(false); toggle.focus(); } });
  document.addEventListener('click', e => { if (!rail.contains(e.target)) setOpen(false); });

  links.forEach((a, i) => a.addEventListener('click', () => {
    setOpen(false);
    const h = heads[i]; if (!h) return;
    h.setAttribute('tabindex', '-1'); setTimeout(() => h.focus({ preventScroll: true }), still ? 0 : 500);
    if (!still) { h.classList.remove('is-flash'); void h.offsetWidth; h.classList.add('is-flash'); }
  }));

  /* ---------- cookie preferences (cookies page): stored in this browser only ---------- */
  // TODO: hand this to the real consent manager once the analytics tool is chosen.
  const prefs = $('[data-lg-prefs]');
  if (prefs) {
    const store = { get() { try { return localStorage.getItem('bv4-cookie-analytics'); } catch (_) { return null; } }, set(v) { try { localStorage.setItem('bv4-cookie-analytics', v); } catch (_) {} } };
    const box = $('[data-lg-analytics]', prefs), note = $('[data-lg-saved]', prefs);
    $$('[data-cookie-prefs]').forEach(b => b.addEventListener('click', () => { box.checked = store.get() === 'yes'; note.textContent = ''; prefs.showModal(); }));
    const save = (yes) => (e) => {
      e.preventDefault(); if (yes === false) box.checked = false;
      store.set(box.checked ? 'yes' : 'no');
      note.textContent = box.checked ? 'Saved: analytics allowed (in this browser).' : 'Saved: essential only (in this browser).';
      award(10, 'you set your cookie choice', 'lg-cookie');
      setTimeout(() => prefs.close(), still ? 300 : 900);
    };
    $('[data-lg-save]', prefs).addEventListener('click', save());
    $('[data-lg-ess]', prefs).addEventListener('click', save(false));
    prefs.addEventListener('click', e => { if (e.target === prefs) prefs.close(); });
  }
})();
