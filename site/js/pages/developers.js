/* Developers: the toys. Uses window.BV from v4.js. Plain-words illustration only: no real endpoints or syntax. */
(() => {
  const { $, $$, still, award } = window.BV;
  const wait = ms => new Promise(r => setTimeout(r, still ? 0 : ms));

  /* ---------- 1. The console: pick an action, send the event, watch the log ---------- */
  const con = $('[data-dv-con]');
  if (con) {
    const EV = [
      { e: 'deposit', v: '₦50,000', rule: 'Deposit reward', c: 500 },
      { e: 'bill payment', v: 'electricity', rule: 'Bill reward', c: 30 },
      { e: 'data purchase', v: '1.5GB bundle', rule: 'Data reward', c: 40 },
      { e: 'referral', v: 'friend verified', rule: 'Referral reward', c: 50 },
    ];
    const picks = $$('[data-ev]', con), out = $('[data-dv-out]', con), send = $('[data-dv-send]', con);
    let cur = 0, tok = 0; // a new send restarts the log, so a click during the intro run is never dropped
    const choose = (i, focus) => { cur = i; picks.forEach((b, j) => { b.setAttribute('aria-checked', i === j); b.tabIndex = i === j ? 0 : -1; }); if (focus) picks[i].focus(); };
    picks.forEach((b, i) => {
      b.addEventListener('click', () => choose(i));
      b.addEventListener('keydown', e => { const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!d) return; e.preventDefault(); choose((i + d + picks.length) % picks.length, true); });
    });
    const line = async (my, sym, key, text, html, ev) => {
      if (my !== tok) return;
      const p = document.createElement('p'); p.className = 'dv-ln is-new';
      p.innerHTML = `<span class="dv-ln__s${ev ? ' dv-ln__s--ev' : ''}">${sym}</span><span class="dv-ln__k">${key}</span><span class="dv-ln__v"></span>`;
      out.appendChild(p); const v = $('.dv-ln__v', p);
      if (still) { v.innerHTML = html || text; return; }
      const cur = document.createElement('i'); cur.className = 'dv-cursor';
      for (let k = 1; k <= text.length; k++) { if (my !== tok) return; v.textContent = text.slice(0, k); v.appendChild(cur); await wait(14); }
      v.innerHTML = html || text;
    };
    const run = async () => {
      const my = ++tok, d = EV[cur]; out.innerHTML = '';
      await line(my, '›', 'event', `${d.e} · ${d.v} · @ada.okafor`, null, true); await wait(320);
      await line(my, '✓', 'tag', '@ada.okafor found'); await wait(260);
      await line(my, '✓', 'rule', `"${d.rule}" matched`); await wait(260);
      await line(my, '✓', 'ledger', `+${d.c} Coins issued`, `<b>+${d.c} Coins</b> issued`); await wait(260);
      await line(my, '✓', 'wallet', 'ready to spend at merchants');
    };
    send.addEventListener('click', () => { run(); award(30, 'you sent an event', 'dv-send'); });
    new IntersectionObserver((es, o) => { if (es[0].isIntersecting) { o.disconnect(); setTimeout(() => { if (!tok) run(); }, still ? 0 : 500); } }, { threshold: .4 }).observe(con);
  }

  /* ---------- 2. The sequence diagram: step through ---------- */
  const seq = $('[data-dv-seq]');
  if (seq) {
    const msgs = $$('.dv-msg', seq), next = $('[data-dv-next]', seq), all = $('[data-dv-all]', seq), cnt = $('[data-dv-n]', seq), lbl = $('span', next), N = msgs.length;
    let n = 0;
    const set = (k, user) => {
      n = Math.max(0, Math.min(N, k));
      msgs.forEach((m, i) => { m.classList.toggle('is-on', i < n); m.classList.toggle('is-now', i === n - 1 && n < N); });
      cnt.textContent = `${n} / ${N}`;
      lbl.textContent = n === N ? 'Start again' : n === 0 ? 'Send the first step' : 'Next step';
      $('i', next).className = n === N ? 'ph ph-arrow-counter-clockwise' : 'ph ph-play';
      if (n === N && user) award(40, 'you followed an event to a reward', 'dv-seq');
    };
    next.addEventListener('click', () => set(n === N ? 0 : n + 1, true));
    all.addEventListener('click', () => set(N, true));
    seq.addEventListener('keydown', e => {
      if (e.target !== seq) return;
      const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!d) return; e.preventDefault(); set(n + d, true);
    });
    set(still ? N : 0);
    // play it once when it comes into view
    new IntersectionObserver((es, o) => {
      if (!es[0].isIntersecting) return; o.disconnect(); if (still) return;
      const t = setInterval(() => { if (n >= N) return clearInterval(t); set(n + 1); }, 700);
      seq.addEventListener('pointerdown', () => clearInterval(t), { once: true }); seq.addEventListener('keydown', () => clearInterval(t), { once: true });
    }, { threshold: .35 }).observe(seq);
  }

  /* ---------- 3. The docs tree ---------- */
  const tree = $('[data-dv-tree]');
  if (tree) {
    const DOCS = [
      ['authentication', 'Authentication', 'Secure connection.'],
      ['customer-identity', 'Customer identity', 'Linking the Bvndle Tag.'],
      ['reward-issuance', 'Reward issuance', 'Crediting Coins.'],
      ['redemption', 'Redemption', 'Spending Coins.'],
      ['reporting', 'Reporting', 'Activity and settlement.'],
      ['challenges', 'Challenges', 'Missions and streaks.'],
    ];
    const W = [[92, 76, 84, 60, 70], [80, 94, 66, 72, 58], [88, 70, 90, 54, 78], [74, 86, 62, 66, 82], [90, 64, 78, 58, 72], [70, 88, 80, 62, 66]];
    const tabs = $$('[role="tab"]', tree), page = $('[data-dv-page]'), path = $('[data-dv-path]'), title = $('[data-dv-title]'), lead = $('[data-dv-lead]'), bars = $$('[data-dv-redact] i');
    const open = (i, focus) => {
      tabs.forEach((t, j) => { t.setAttribute('aria-selected', i === j); t.tabIndex = i === j ? 0 : -1; });
      const [f, t, l] = DOCS[i]; path.textContent = `docs / ${f}`; title.textContent = t; lead.textContent = l;
      page.setAttribute('aria-labelledby', tabs[i].id);
      bars.forEach((b, k) => b.style.setProperty('--w', W[i][k] + '%'));
      if (!still) { page.classList.remove('is-in'); void page.offsetWidth; page.classList.add('is-in'); }
      if (focus) tabs[i].focus();
    };
    tabs.forEach((t, i) => {
      t.addEventListener('click', () => { open(i); award(10, 'you opened the docs', 'dv-docs'); });
      t.addEventListener('keydown', e => {
        const d = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1, Home: -i, End: tabs.length - 1 - i }[e.key]; if (d === undefined) return;
        e.preventDefault(); open((i + d + tabs.length) % tabs.length, true);
      });
    });
  }

  /* ---------- 4. The Y/n prompt ---------- */
  const prompt = $('[data-dv-prompt]');
  if (prompt) {
    prompt.addEventListener('keydown', e => {
      const k = e.key.toLowerCase(); const a = $(`[data-key="${k}"]`, prompt); if (!a || e.ctrlKey || e.metaKey || e.altKey) return;
      e.preventDefault(); a.classList.add('is-press'); setTimeout(() => { location.href = a.href; }, still ? 0 : 160);
    });
    $$('.dv-key', prompt).forEach(a => a.addEventListener('pointerenter', () => award(10, 'you nearly pressed Y', 'dv-key')));
  }
})();
