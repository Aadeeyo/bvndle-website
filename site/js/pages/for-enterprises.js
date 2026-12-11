/* For enterprises: the toys. Uses window.BV from v4.js. */
(() => {
  const { $, $$, still, award } = window.BV;

  /* ---------- 1. The switch: rewards on, actions start paying out ----------
     Until someone touches it, the knob does a half-slide "tease" (CSS, .is-tease) so the
     board reads as interactive. Customer actions are buttons too: tapping one while
     rewards are off switches them on, then pays out that action. */
  const board = $('[data-fe-board]');
  if (board) {
    const sw = $('[data-fe-switch]', board), acts = $$('.fe-act', board), issued = $('[data-fe-issued]', board), wallet = $('.fe-board__wallet', board), say = $('[data-fe-say]', board);
    const demo = board.closest('.fe-demo');
    let on = false, total = 0, timer = null, seen = false, last = -1;
    const untease = () => { board.classList.remove('is-tease'); if (demo) demo.classList.add('is-tried'); };
    const pay = a => {
      const n = +a.dataset.n;
      a.classList.remove('is-ping'); void a.offsetWidth; a.classList.add('is-ping');
      const f = document.createElement('span'); f.className = 'fe-act__fly'; f.textContent = `+${n} Coins`; f.setAttribute('aria-hidden', 'true');
      a.appendChild(f); f.addEventListener('animationend', () => f.remove());
      total += n; issued.textContent = total.toLocaleString('en-NG');
      wallet.classList.remove('is-bump'); void wallet.offsetWidth; wallet.classList.add('is-bump');
      say.textContent = `A customer made a ${$('span', a).textContent.toLowerCase()}. ${n} Coins issued.`;
    };
    const fire = () => { let i; do { i = Math.floor(Math.random() * acts.length); } while (i === last && acts.length > 1); last = i; pay(acts[i]); };
    const run = () => { clearInterval(timer); timer = null; if (on && seen && !still) timer = setInterval(fire, 1400); };
    const setOn = v => {
      on = v; untease();
      sw.setAttribute('aria-checked', on); sw.setAttribute('aria-label', on ? 'Turn off rewards' : 'Turn on rewards'); board.classList.toggle('is-on', on);
      say.textContent = on ? 'Rewards are on. Every action earns Coins. Tap an action to try one.' : 'Rewards are off.';
      if (on) award(30, 'you switched rewards on', 'fe-switch');
    };
    sw.addEventListener('click', () => {
      setOn(!on);
      if (on) { if (still) acts.forEach(a => pay(a)); else fire(); }
      run();
    });
    acts.forEach(a => a.addEventListener('click', () => {
      if (!on) setOn(true);
      pay(a); run();   // restart the timer so a tapped action is not followed straight away by a random one
    }));
    new IntersectionObserver(es => { seen = es[0].isIntersecting; run(); }).observe(board);
  }

  /* ---------- 2. The rule sentence ---------- */
  const rule = $('[data-fe-rule]');
  if (rule) {
    const NAME = { 'deposits': 'Deposit reward', 'pays': 'Bill reward', 'makes': 'Purchase reward', 'refers': 'Referral reward' };
    const name = $('[data-fe-name]', rule);
    $$('.fe-slot', rule).forEach(b => {
      const opts = b.dataset.opts.split('|'), span = $('span', b); let k = 0;
      const lbl = () => b.setAttribute('aria-label', `${span.textContent}. Press to change.`); lbl();
      b.addEventListener('click', () => {
        k = (k + 1) % opts.length; span.textContent = opts[k]; lbl();
        if (!still) { b.classList.remove('is-spin'); void b.offsetWidth; b.classList.add('is-spin'); }
        const slot = b.dataset.slot; $(`[data-fe-v="${slot}"]`, rule).textContent = opts[k];
        const row = $(`[data-row="${slot}"]`, rule); row.classList.remove('is-flash'); void row.offsetWidth; row.classList.add('is-flash');
        if (slot === 'act') name.textContent = NAME[opts[k].split(' ')[0]] || 'Your reward';
        award(20, 'you wrote a reward rule', 'fe-rule');
      });
    });
  }

  /* ---------- 3. The rotary card file ---------- */
  const rolo = $('[data-fe-rolo]');
  if (rolo) {
    const stage = $('[data-fe-stage]', rolo), drum = $('[data-fe-drum]', rolo), cards = $$('.fe-rcard', drum), idx = $$('[data-go]'), N = cards.length, STEP = 360 / N;
    let cur = 0, r = 0, drag = 0;
    const lay = () => {
      const h = cards[0].offsetHeight; r = h / 2 / Math.tan(Math.PI / N) + 12;
      cards.forEach((c, i) => { c.style.transform = `rotateX(${-i * STEP}deg) translateZ(${r}px)`; });
      paint();
    };
    const paint = () => {
      drum.style.transform = `translateZ(${-r}px) rotateX(${cur * STEP + drag}deg)`;
      cards.forEach((c, i) => {
        let d = ((i - cur) % N + N) % N; if (d > N / 2) d -= N;
        c.style.opacity = d === 0 ? 1 : Math.abs(d) === 1 ? .5 : 0;
        const front = d === 0; c.setAttribute('aria-hidden', !front); c.inert = !front;
      });
      const at = ((cur % N) + N) % N; idx.forEach((b, i) => b.setAttribute('aria-current', i === at));
    };
    const go = (to) => { cur = to; drag = 0; paint(); award(15, 'you turned the card file', 'fe-rolo'); };
    const at = () => ((cur % N) + N) % N;
    const near = i => { let d = i - at(); if (d > N / 2) d -= N; if (d < -N / 2) d += N; return cur + d; };

    /* Sticky scroll (Paul, 4 Dec: "let it scroll as I move the page"): on big screens the section
       pins and page scroll turns the file, one card per stretch of scroll. Buttons, the index and
       the keys then move the page to that card's stretch, so scroll and card never disagree. */
    const sec = rolo.closest('[data-fe-build]');
    const pinQ = matchMedia('(min-width: 1024px) and (min-height: 760px) and (prefers-reduced-motion: no-preference)');
    const pinned = () => pinQ.matches && !still;
    const span = () => sec.offsetHeight - innerHeight;
    const spotOf = i => sec.getBoundingClientRect().top + scrollY + span() * ((i + .5) / N);
    const onScroll = () => {
      if (!pinned()) return;
      const p = Math.min(.9999, Math.max(0, -sec.getBoundingClientRect().top / span()));
      const i = Math.floor(p * N);
      if (i !== at()) { cur = near(i); drag = 0; paint(); }
    };
    addEventListener('scroll', onScroll, { passive: true }); pinQ.addEventListener('change', onScroll);
    const to = i => {   // i: target card index, 0..N-1 (wraps)
      i = ((i % N) + N) % N;
      if (pinned()) { scrollTo({ top: spotOf(i), behavior: 'smooth' }); award(15, 'you turned the card file', 'fe-rolo'); }
      else go(near(i));
    };
    $('[data-fe-up]', rolo).addEventListener('click', () => pinned() ? to(Math.max(0, at() - 1)) : go(cur - 1));
    $('[data-fe-down]', rolo).addEventListener('click', () => pinned() ? to(Math.min(N - 1, at() + 1)) : go(cur + 1));
    idx.forEach((b, i) => b.addEventListener('click', () => to(i)));
    stage.addEventListener('keydown', e => {
      const d = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key]; if (!d) return; e.preventDefault();
      pinned() ? to(Math.min(N - 1, Math.max(0, at() + d))) : go(cur + d);
    });
    let sx = null, moved = false;
    stage.addEventListener('pointerdown', e => { sx = e.clientX; moved = false; });
    stage.addEventListener('pointermove', e => {
      if (sx === null) return; const dx = e.clientX - sx; if (!moved && Math.abs(dx) < 6) return;
      if (!moved) { moved = true; drum.classList.add('is-drag'); stage.classList.add('is-drag'); try { stage.setPointerCapture(e.pointerId); } catch (_) {} }
      drag = Math.max(-STEP * 1.2, Math.min(STEP * 1.2, dx * .35)); paint();
    });
    const up = () => {
      if (sx === null) return; sx = null; drum.classList.remove('is-drag'); stage.classList.remove('is-drag');
      if (!moved) return; const steps = Math.round(drag / STEP) || (Math.abs(drag) > 14 ? Math.sign(drag) : 0); drag = 0;
      if (pinned()) { paint(); to(Math.min(N - 1, Math.max(0, at() + steps))); } else go(cur + steps);
    };
    stage.addEventListener('pointerup', up); stage.addEventListener('pointercancel', up);
    addEventListener('resize', () => { lay(); onScroll(); }); lay(); onScroll();
  }

  /* ---------- 4. The rack: pull a module out ---------- */
  const rack = $('[data-fe-rack]');
  if (rack) {
    const faces = $$('.fe-unit__face', rack);
    faces.forEach(f => f.addEventListener('click', () => {
      const open = f.getAttribute('aria-expanded') !== 'true';
      faces.forEach(g => { const o = g === f && open; g.setAttribute('aria-expanded', o); const p = $('#' + g.getAttribute('aria-controls')); p.hidden = !o;
        if (o && !still) { p.classList.remove('is-in'); void p.offsetWidth; p.classList.add('is-in'); } });
      if (open) award(15, 'you pulled out a module', 'fe-rack');
    }));
  }

  /* ---------- 5. Peel the notes ---------- */
  $$('.fe-note').forEach(n => {
    const b = $('button', n);
    b.addEventListener('click', () => { b.setAttribute('aria-expanded', b.getAttribute('aria-expanded') !== 'true'); award(10, 'you peeled a note', 'fe-note'); });
    $('.fe-note__a', n).addEventListener('click', e => { if (e.target.closest('a')) return; if (b.getAttribute('aria-expanded') === 'true') b.setAttribute('aria-expanded', 'false'); });
  });

  /* ---------- the enquiry form (demo only: nothing is sent) ---------- */
  const form = $('[data-fe-form]');
  if (form) {
    const err = $('[data-fe-err]', form), done = $('[data-fe-done]', form), fields = $$('input:not([type="radio"]), select', form);
    const head = $('[data-fe-form-h]', form), interest = $('[data-fe-interest-field]', form), phone = $('[data-fe-phone]', form);

    // "Talk to us about gamification" / "Get sandbox access" preselect what the visitor is asking about
    $$('[data-fe-interest]').forEach(a => a.addEventListener('click', () => {
      interest.value = a.dataset.feInterest;
      interest.closest('.fe-field').classList.remove('is-set'); void interest.offsetWidth; interest.closest('.fe-field').classList.add('is-set');
    }));
    // every link into the form lands focus on its heading once the scroll is done, so keyboard users arrive there too
    $$('a[href="#talk"], a[href="#fe-form"]').forEach(a => a.addEventListener('click', () => setTimeout(() => head.focus({ preventScroll: true }), still ? 0 : 600)));

    // Phone call: show an optional phone number field
    const syncPhone = () => {
      const want = $('input[name="contact"]:checked', form).value === 'phone';
      if (want === !phone.hidden) return;
      phone.hidden = !want;
      if (want && !still) { phone.classList.remove('is-in'); void phone.offsetWidth; phone.classList.add('is-in'); }
    };
    $$('input[name="contact"]', form).forEach(r => r.addEventListener('change', syncPhone)); syncPhone();

    form.addEventListener('submit', e => {
      e.preventDefault();
      const bad = fields.filter(f => !f.closest('[hidden]') && !f.checkValidity());
      fields.forEach(f => f.setAttribute('aria-invalid', !f.checkValidity()));
      if (bad.length) { err.textContent = `Please check ${bad.length === 1 ? 'one field' : bad.length + ' fields'}.`; bad[0].focus(); return; }
      err.textContent = ''; done.hidden = false; done.focus();
      award(50, 'you asked to talk', 'fe-form');
    });
    form.addEventListener('input', e => { if (e.target.getAttribute('aria-invalid') === 'true' && e.target.checkValidity()) e.target.setAttribute('aria-invalid', 'false'); });
  }
})();
