/* Case studies: the toys. Uses window.BV from v4.js. */
(() => {
  const { $, $$, still, award } = window.BV;

  /* ---------- 1. The draft: peek under a redaction, press the stamp ---------- */
  const draft = $('[data-draft]');
  if (draft) {
    const marks = $('[data-marks]', draft), stamper = $('[data-stamper]', draft), note = $('[data-stamp-note]', draft);
    $$('[data-redact]', draft).forEach(r => r.addEventListener('click', () => { r.classList.toggle('is-peek'); award(10, 'you peeked under a redaction', 'cs-redact'); }));
    // the bar is 30px tall; let a tap anywhere on its 48px row count too
    $$('.sheet__rows li', draft).forEach(li => li.addEventListener('click', e => { const r = $('[data-redact]', li); if (r && !r.contains(e.target)) r.click(); }));
    const SPOTS = [[58, 56], [40, 74], [66, 34]]; let n = 0;
    stamper.addEventListener('click', () => {
      if (!still) { stamper.classList.add('is-press'); setTimeout(() => stamper.classList.remove('is-press'), 160); }
      const [x, y] = SPOTS[n % SPOTS.length]; n++;
      const m = document.createElement('span');
      m.className = 'imprint' + (still ? '' : ' is-new'); m.textContent = 'Awaiting partner sign-off';
      m.style.left = x + '%'; m.style.top = y + '%'; m.style.setProperty('--r', `${-14 + Math.round(Math.random() * 18)}deg`);
      marks.appendChild(m); if (marks.children.length > 3) marks.firstElementChild.remove();
      note.textContent = 'Stamped. No figure goes out until the partner signs it off.';
      award(20, 'you stamped a draft', 'cs-stamp');
    });
  }

  /* ---------- 2. The drawer: pull a folder ---------- */
  const F = [
    { cat: 'V Bank, banking', t: 'VBank: rewards beyond the bank.', p: "V Bank's rewards programme, built with Bvndle, lets customers spend Coins outside the bank.", s: 'Live programme', soon: "The partner's quote and figures, after V Bank signs them off.", c: 'var(--purple)', tc: '#fff' },
    { cat: 'A food and drink merchant', t: 'Filling quiet weekday lunches.', p: "The offer, redemptions and repeat visits, in the owner's words.", s: 'Example study in progress', soon: 'Published once the partner signs it off.', c: 'var(--pink-card)', tc: 'var(--ink)' },
    { cat: 'A telecoms brand', t: 'Rewarding recharge instead of discounting it.', p: 'Which recharge rules changed behaviour, over a stated period.', s: 'Example study in progress', soon: 'Published once the partner signs it off.', c: 'var(--yellow)', tc: 'var(--ink)' },
    { cat: 'An employer', t: 'Recognition staff actually spend.', p: "How Coin gifts compare with vouchers, from HR's view.", s: 'Example study in progress', soon: 'Published once the partner signs it off.', c: 'var(--green)', tc: 'var(--ink)' },
    { cat: 'A retail brand', t: 'From one visit to a habit.', p: 'Visits, referrals and redemptions across the network.', s: 'Example study in progress', soon: 'Published once the partner signs it off.', c: 'var(--blue)', tc: '#fff' },
  ];
  const drawer = $('[data-drawer]');
  if (drawer) {
    const tabs = $$('[data-ftab]', drawer), folder = $('[data-folder]', drawer); let cur = 0;
    const set = (k, focus) => {
      if (k === cur) return; cur = k; const d = F[k];
      tabs.forEach((t, i) => { t.setAttribute('aria-selected', i === k); t.tabIndex = i === k ? 0 : -1; });
      if (focus) tabs[k].focus();
      tabs[k].scrollIntoView({ block: 'nearest', inline: 'nearest' });   // on a phone the tab row scrolls: keep the pulled tab whole
      folder.setAttribute('aria-labelledby', tabs[k].id);
      drawer.style.setProperty('--fc', d.c); drawer.style.setProperty('--ft', d.tc);
      $('[data-f-cat]').textContent = d.cat; $('[data-f-t]').textContent = d.t; $('[data-f-p]').textContent = d.p;
      $('[data-f-status]').textContent = d.s; $('[data-f-soon]').textContent = d.soon;
      if (!still) { folder.classList.remove('is-swap'); void folder.offsetWidth; folder.classList.add('is-swap'); }
      award(15, 'you pulled a folder', 'cs-folder');
    };
    tabs.forEach((t, i) => {
      t.addEventListener('click', () => set(i));
      t.addEventListener('keydown', e => {
        const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
        if (d) { e.preventDefault(); set((cur + d + F.length) % F.length, true); }
        if (e.key === 'Home') { e.preventDefault(); set(0, true); }
        if (e.key === 'End') { e.preventDefault(); set(F.length - 1, true); }
      });
    });
  }

  /* ---------- 3. The clipboard: tick off the five parts ---------- */
  const ck = $('[data-ck]');
  if (ck) {
    const boxes = $$('input', ck), count = $('[data-ck-count]'), done = $('[data-ck-done]');
    const upd = () => {
      const n = boxes.filter(b => b.checked).length;
      count.textContent = `${n} of 5 ready`; done.classList.toggle('is-on', n === 5);
      if (n === 5) award(30, 'you ticked off a whole study', 'cs-ck');
    };
    boxes.forEach(b => b.addEventListener('change', upd)); upd();
  }
})();
