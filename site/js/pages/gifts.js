/* Gifts: the toys. Uses window.BV from v4.js. */
(() => {
  const { $, $$, still, award } = window.BV;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  /* four colours only: purple, pink, yellow, teal green (plus tints) */
  const OCC = {
    birthday: { n: 'Birthday', ic: 'ph-cake', c: 'var(--pink-card)', msg: "Happy birthday! Dinner's on me." },
    thanks:   { n: 'Thank you', ic: 'ph-hand-heart', c: 'var(--yellow)', msg: 'Thank you, properly this time.' },
    date:     { n: 'Date night', ic: 'ph-fork-knife', c: 'var(--purple-card)', msg: 'Dinner for two, on me.' },
    relax:    { n: 'Relax', ic: 'ph-flower-lotus', c: 'var(--green)', msg: 'Take a breather. You earned it.' },
    work:     { n: 'Great work', ic: 'ph-trophy', c: 'var(--purple)', dark: true, msg: 'Great work this quarter.' },
    any:      { n: 'Just because', ic: 'ph-heart', c: 'var(--pink)', msg: 'No reason. Just because.' },
  };
  const ORDER = Object.keys(OCC);
  const NONE = { n: 'Gift card', ic: 'ph-gift', c: 'var(--pink-card)', msg: 'Made you something.' };

  /* ---------- 1. The envelope: pull the card out ---------- */
  const env = $('[data-gf-env]');
  if (env) {
    const card = $('[data-gf-card]', env), stage = $('[data-gf-env-stage]', env), hint = $('[data-gf-env-hint]', env);
    const REST = 16, OUT = 72;
    let pull = REST;
    env.classList.add('is-open');
    const set = (v, snap) => {
      pull = clamp(v, REST, OUT); card.classList.toggle('is-drag', !snap); card.style.setProperty('--pull', pull);
      const out = pull > 40; env.classList.toggle('is-pulled', out); card.setAttribute('aria-pressed', out);
      hint.textContent = out ? 'Tuck it back in' : 'Pull the card out';
      card.setAttribute('aria-label', out ? 'A Birthday gift card, 20,000 naira, example. For Tolu, from Ada. Press to tuck it back.' : 'A gift card in an envelope. Press to pull it out.');
      if (out) award(20, 'you opened a gift', 'gf-env');
    };
    let sy = null, sp = 0, moved = false;
    card.addEventListener('pointerdown', e => { sy = e.clientY; sp = pull; moved = false; card.setPointerCapture(e.pointerId); });
    card.addEventListener('pointermove', e => { if (sy === null) return; const dy = sy - e.clientY; if (Math.abs(dy) > 5) moved = true; if (moved) set(sp + dy / card.offsetHeight * 100); });
    const up = () => { if (sy === null) return; sy = null; if (moved) set(pull > 34 ? OUT : REST, true); };
    card.addEventListener('pointerup', up); card.addEventListener('pointercancel', up);
    card.addEventListener('click', () => { if (moved) { moved = false; return; } set(pull > 40 ? REST : OUT, true); });
    set(REST, true);
    stage.addEventListener('dragstart', e => e.preventDefault());
    // on touch the envelope front takes taps (so a swipe on it scrolls the page): pass them to the card
    $('.gf-env__front', env).addEventListener('click', () => set(pull > 40 ? REST : OUT, true));
  }

  /* ---------- 2 + 3. Occasions: one shared, ordered selection ----------
     Stickers on the sheet and the builder's occasion boxes both toggle the same list.
     The first picked is the primary: it sets the card colour and message. */
  const picked = ['birthday'];  // Birthday preselected so the preview is never blank (1 Dec fix)
  const sheet = $('[data-gf-stickers]'), form = $('[data-gf-form]'), gstage = $('[data-gf-stage]');
  const listeners = [];
  const toggleOcc = (k, on) => {
    const i = picked.indexOf(k);
    if (on === undefined) on = i < 0;
    if (on && i < 0) picked.push(k); else if (!on && i >= 0) picked.splice(i, 1); else return false;
    listeners.forEach(f => f(on ? k : null));
    return true;
  };
  const clearOcc = () => { picked.length = 0; listeners.forEach(f => f(null)); };
  const occLabel = () => !picked.length ? NONE.n : picked.length === 1 ? OCC[picked[0]].n : `${OCC[picked[0]].n} + ${picked.length - 1} more`;
  const dot = (k, cls) => { const o = OCC[k]; return `<span class="${cls}" style="--c:${o.c};${o.dark ? 'color:#fff;' : ''}"><i class="ph-fill ${o.ic}"></i></span>`; };

  /* the wrapping table */
  if (form && gstage) {
    const gc = $('[data-gf-gc]', gstage), to = $('[data-gf-to]'), from = $('[data-gf-from]'), msg = $('[data-gf-msg]'), left = $('[data-gf-left]');
    const wrapB = $('[data-gf-wrap]'), sendB = $('[data-gf-sendbtn]'), unB = $('[data-gf-unwrap]'), note = $('[data-gf-note]'), tag = $('[data-gf-tag]'), stks = $('[data-gf-box-stks]');
    const box = $('.gf-box', gstage), ics = $('[data-gf-gc-ics]', gc);
    const prim = () => picked.length ? OCC[picked[0]] : NONE;
    let wrapT = 0;   // the delayed reveal of Send / Unwrap; cleared if the gift is unwrapped first
    const unwrap = () => { clearTimeout(wrapT); gstage.classList.remove('is-wrapped'); wrapB.hidden = false; sendB.hidden = true; unB.hidden = true; note.textContent = 'A preview. You pay and send real gifts in the app.'; };
    const draw = (bump = true, added = null) => {
      const o = prim(), val = $('input[name="gf-val"]:checked', form).value;
      gc.style.setProperty('--c', o.c); gc.classList.toggle('is-dark', !!o.dark);
      ics.innerHTML = picked.length ? picked.map(k => dot(k, 'gf-gc__ic')).join('') : `<span class="gf-gc__ic gf-gc__ic--none"><i class="ph-fill ${NONE.ic}"></i></span>`;
      $('[data-gf-gc-occ]', gc).textContent = occLabel();
      $('[data-gf-gc-amt]', gc).textContent = val;
      const t = to.value.trim() || 'Tolu', f = from.value.trim() || 'Ada';
      $('[data-gf-gc-for]', gc).textContent = `For ${t}, from ${f}`; tag.textContent = `To ${t}`;
      msg.placeholder = o.msg; $('[data-gf-gc-msg]', gc).textContent = msg.value.trim() || o.msg;
      left.textContent = `${80 - msg.value.length} left`;
      // the box: a tidy fan of every sticker, in the order picked
      stks.innerHTML = picked.map((k, i) => dot(k, 'gf-box__sticker' + (k === added && !still ? ' is-slap' : '')).replace('style="', `style="--i:${i};`)).join('');
      stks.dataset.n = picked.length;
      $$('input[name="gf-occ"]', form).forEach(x => { x.checked = picked.includes(x.value); });
      if (gstage.classList.contains('is-wrapped')) unwrap();
      if (bump && !still) { gc.classList.remove('is-bump'); void gc.offsetWidth; gc.classList.add('is-bump'); }
    };
    listeners.push(k => draw(true, k));
    form.addEventListener('input', e => { if (e.target.name !== 'gf-occ') draw(false); });
    form.addEventListener('change', e => {
      if (e.target.name === 'gf-occ') toggleOcc(e.target.value, e.target.checked);
      else if (e.target.type === 'radio') draw();
    });
    form.addEventListener('submit', e => e.preventDefault());
    const drop = () => { const g = gc.getBoundingClientRect(), b = box.getBoundingClientRect(); gstage.style.setProperty('--drop', `${Math.round(b.top + b.height * .55 - g.top - g.height / 2)}px`); gstage.style.setProperty('--lift', `${-Math.round((b.top - g.top) * .5)}px`); };
    wrapB.addEventListener('click', () => {
      drop(); gstage.classList.add('is-wrapped'); wrapB.hidden = true;
      clearTimeout(wrapT); wrapT = setTimeout(() => { sendB.hidden = false; unB.hidden = false; sendB.focus({ preventScroll: true }); }, still ? 0 : 1300);
      const occ = picked.length ? picked.map(k => OCC[k].n).join(', ') : 'Gift card';
      note.textContent = `Wrapped. ${occ}, ${$('input[name="gf-val"]:checked', form).value}, example. Send it from the app.`;
      award(30, 'you wrapped a gift', 'gf-wrap');
    });
    unB.addEventListener('click', () => { unwrap(); wrapB.focus({ preventScroll: true }); });
    draw(false);
  }

  /* the sticker sheet: peel as many as you like; each one toggles */
  if (sheet) {
    const out = $('[data-gf-peeled]'), chips = $('[data-gf-chips]'), act = $('[data-gf-tray-act]'), count = $('[data-gf-count]');
    const btns = $$('[data-occ]', sheet);
    const draw = (added) => {
      btns.forEach(b => { const on = picked.includes(b.dataset.occ); b.closest('.gf-st').classList.toggle('is-used', on); b.setAttribute('aria-pressed', on); });
      count.textContent = `${picked.length} OF ${btns.length} PEELED`;
      chips.innerHTML = picked.map(k => `<li><button class="gf-tchip" type="button" data-rm="${k}" aria-label="Remove ${OCC[k].n}">${dot(k, 'gf-tchip__dot')}<span>${OCC[k].n}</span><i class="ph ph-x" aria-hidden="true"></i></button></li>`).join('');
      chips.hidden = act.hidden = !picked.length;
      if (!picked.length) out.innerHTML = '<i class="ph ph-arrow-down" aria-hidden="true"></i>Peel one or more. They stick to your gift below.';
      else {
        const n = picked.length, what = n === 1 ? `${OCC[picked[0]].n} is` : `${n} stickers are`;
        out.innerHTML = added === 'work'
          ? `<i class="ph ph-check" aria-hidden="true"></i>${what} on your gift. Gifting a whole team? <a href="/corporate-gifts/">Send to a group</a>`
          : `<i class="ph ph-check" aria-hidden="true"></i>${what} on your gift.`;
      }
    };
    listeners.push(draw);
    btns.forEach(b => b.addEventListener('click', () => { if (toggleOcc(b.dataset.occ) && picked.includes(b.dataset.occ)) award(15, 'you peeled a sticker', 'gf-sticker'); }));
    chips.addEventListener('click', e => {
      const b = e.target.closest('[data-rm]'); if (!b) return;
      const k = b.dataset.rm, i = picked.indexOf(k);
      toggleOcc(k, false);
      const rest = $$('[data-rm]', chips);
      (rest[Math.min(i, rest.length - 1)] || $(`[data-occ="${k}"]`, sheet)).focus({ preventScroll: true });
    });
    $('[data-gf-clear]').addEventListener('click', () => { clearOcc(); btns[0].focus({ preventScroll: true }); });
    draw();
  }

  /* ---------- 4. Group gifting: pick one gift, set how many, send to all ---------- */
  const grp = $('[data-gf-group]');
  if (grp) {
    const MIN = 2, MAX = 200, SHOW = 50;
    const TYPES = {
      card:  { vals: [2000, 5000, 10000], def: 1, fmt: v => `₦${v.toLocaleString('en-NG')}`, short: v => `₦${v / 1000}k`, unit: n => n === 1 ? 'gift card' : 'gift cards' },
      coins: { vals: [1000, 2500, 5000], def: 1, fmt: v => `${v.toLocaleString('en-NG')} Coins`, short: v => `${v / 1000}k`, unit: () => 'Coins' },
    };
    const valsBox = $('[data-gf-vals]', grp), nI = $('[data-gf-n]', grp), dec = $('[data-gf-dec]', grp), inc = $('[data-gf-inc]', grp), nH = $('[data-gf-n-h]', grp);
    const presets = $$('[data-gf-presets] [data-n]', grp), seats = $('[data-gf-seats]', grp), sum = $('[data-gf-sum]', grp);
    const pick = $('[data-gf-pick]', grp), bar = $('[data-gf-bar]', grp), sendB = $('[data-gf-sendall]', grp);
    const rc = $('[data-gf-receipt]', grp), rh = $('[data-gf-rh]', grp), rp = $('[data-gf-rp]', grp), rt = $('[data-gf-rt]', grp), again = $('[data-gf-again]', grp), live = $('[data-gf-live]', grp);
    let type = 'card', val = 5000, n = 48, timers = [], busy = false;
    const T = () => TYPES[type];
    const num = v => v.toLocaleString('en-NG');
    const totalLine = () => type === 'card'
      ? `${num(n)} × ${T().fmt(val)} = ${T().fmt(n * val)}`
      : `${num(n)} × ${num(val)} Coins = ${num(n * val)} Coins`;

    const drawVals = () => {
      valsBox.innerHTML = T().vals.map(v => `<label><input type="radio" name="gf-gval" value="${v}"${v === val ? ' checked' : ''}><span class="mono">${type === 'card' ? T().fmt(v) : num(v)}</span></label>`).join('')
        + (type === 'coins' ? '<span class="gf-each__u mono">Coins each</span>' : '<span class="gf-each__u mono">each</span>');
    };
    const drawSeats = () => {
      const more = n > SHOW, shown = more ? SHOW - 1 : n, lab = T().short(val);
      let h = '';
      for (let i = 0; i < shown; i++) h += `<span class="gf-seat"><i class="gf-seat__a ph-fill ph-user"></i><i class="gf-seat__b"><b>${lab}</b></i></span>`;
      if (more) h += `<span class="gf-seat gf-seat--more"><i class="gf-seat__a">+${n - shown}</i><i class="gf-seat__b"><b>+${n - shown}</b></i></span>`;
      seats.innerHTML = h;
    };
    const draw = () => {
      grp.dataset.type = type; nI.value = n; dec.disabled = n <= MIN; inc.disabled = n >= MAX;
      presets.forEach(b => b.setAttribute('aria-pressed', +b.dataset.n === n));
      sum.textContent = totalLine();
      $('span', sendB).textContent = `Send to all ${num(n)}`;
      drawSeats();
    };
    const setN = (v, from) => {
      if (!Number.isFinite(v)) return;
      const c = clamp(Math.round(v), MIN, MAX);
      nH.textContent = c !== Math.round(v) ? `From ${MIN} to ${MAX} people. Set to ${c}.` : `From ${MIN} to ${MAX} people.`;
      n = c; draw();
      if (from !== 'type') nI.value = n;
    };

    grp.addEventListener('change', e => {
      if (e.target.name === 'gf-type') { type = e.target.value; val = T().vals[T().def]; drawVals(); draw(); }
      else if (e.target.name === 'gf-gval') { val = +e.target.value; draw(); }
    });
    dec.addEventListener('click', () => setN(n - 1));
    inc.addEventListener('click', () => setN(n + 1));
    presets.forEach(b => b.addEventListener('click', () => setN(+b.dataset.n)));
    // typing: update live when the number is in range; fix it up on blur / Enter
    nI.addEventListener('input', () => {
      const v = parseInt(nI.value, 10);
      if (v >= MIN && v <= MAX) { n = v; nH.textContent = `From ${MIN} to ${MAX} people.`; dec.disabled = n <= MIN; inc.disabled = n >= MAX; presets.forEach(b => b.setAttribute('aria-pressed', +b.dataset.n === n)); sum.textContent = totalLine(); $('span', sendB).textContent = `Send to all ${num(n)}`; drawSeats(); }
    });
    const fix = () => { const v = parseInt(nI.value, 10); setN(Number.isFinite(v) ? v : n); };
    nI.addEventListener('change', fix); nI.addEventListener('blur', fix);
    nI.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); fix(); } });

    const receipt = () => {
      busy = false;
      if (type === 'card') { rh.textContent = `${num(n)} gift cards sent by SMS and email.`; rp.textContent = 'Each person picks where to spend it.'; }
      else { rh.textContent = `${num(n)} people got ${num(val)} Coins each, in their Bvndle wallet.`; rp.textContent = 'They can spend them across the Bvndle network.'; }
      rt.textContent = `Total: ${totalLine()}`;
      pick.hidden = true; bar.hidden = true; rc.hidden = false;
      live.textContent = `${rh.textContent} Total ${totalLine()}. Example: nothing was sent.`;
      rh.focus({ preventScroll: true });
      award(30, 'you gifted a group', 'gf-corp');
    };
    sendB.addEventListener('click', () => {
      if (busy) return; busy = true; sendB.disabled = true;
      grp.classList.add('is-sending'); pick.inert = true;
      const ss = $$('.gf-seat', seats), cols = getComputedStyle(seats).gridTemplateColumns.split(' ').length;
      if (still) { ss.forEach(s => s.classList.add('is-sent')); receipt(); return; }
      let last = 0;
      ss.forEach((s, k) => { const d = (Math.floor(k / cols) + k % cols) * 55; last = Math.max(last, d); timers.push(setTimeout(() => s.classList.add('is-sent'), d)); });
      timers.push(setTimeout(receipt, last + 650));
    });
    again.addEventListener('click', () => {
      timers.forEach(clearTimeout); timers = []; busy = false;
      grp.classList.remove('is-sending'); pick.inert = false; sendB.disabled = false;
      rc.hidden = true; pick.hidden = false; bar.hidden = false; live.textContent = '';
      drawSeats();
      $('input[name="gf-type"]:checked', grp).focus({ preventScroll: true });
    });
    drawVals(); draw();

    // Use-case list (restored 1 Dec): picks the example batch shown on the panel
    const batch = $('[data-gf-batch]', grp), uses = $$('[data-gf-uses] [data-use]');
    const USES = ['Milestones, 48 staff', '48 loyal customers', 'Targets hit, 48 people', 'Year-end thank you, 48 staff'];
    const pickUse = i => { uses.forEach((t, j) => { t.setAttribute('aria-selected', j === i); t.tabIndex = j === i ? 0 : -1; }); if (batch) batch.textContent = USES[i]; };
    uses.forEach((t, i) => {
      t.addEventListener('click', () => pickUse(i));
      t.addEventListener('keydown', e => { const d = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key]; if (!d) return; e.preventDefault(); const j = (i + d + uses.length) % uses.length; uses[j].focus(); pickUse(j); });
    });
  }

  /* ---------- 5. The gift tag swings as you move past it ----------
     Client video, 4 Dec: the tag kept "dancing up and down" while they aimed at "Find a gift".
     So it only swings from movement beside it and from scrolling; once the pointer (or keyboard
     focus) is on the tag it settles in a moment and holds still, so the buttons are easy to hit. */
  const swing = $('[data-gf-swing]');
  if (swing && !still) {
    const tagEl = $('.gf-tag', swing);
    let a = 0, v = 0, lastX = null, lastY = scrollY, vis = false, raf = 0, hold = false;
    const tick = () => {
      if (hold) { v = 0; a *= .55; } else { v += -a * .02; v *= .96; }
      a += v;
      swing.style.transform = `rotate(${a.toFixed(3)}deg)`;
      raf = (vis && (Math.abs(a) > .01 || Math.abs(v) > .01)) ? requestAnimationFrame(tick) : 0;
    };
    const start = () => { if (!raf && vis) raf = requestAnimationFrame(tick); };
    const kick = f => { if (hold) return; v = clamp(v + f, -1.6, 1.6); start(); };
    const settle = on => { hold = on; if (on) start(); };
    new IntersectionObserver(([e]) => { vis = e.isIntersecting; if (vis) kick(1.2); }).observe(swing);
    swing.parentElement.addEventListener('pointermove', e => { if (!tagEl.contains(e.target) && lastX !== null) kick((e.clientX - lastX) * .015); lastX = e.clientX; });
    swing.parentElement.addEventListener('pointerleave', () => { lastX = null; });
    tagEl.addEventListener('pointerenter', () => settle(true));
    tagEl.addEventListener('pointerleave', () => settle(false));
    tagEl.addEventListener('focusin', () => settle(true));
    tagEl.addEventListener('focusout', () => settle(false));
    addEventListener('scroll', () => { const d = scrollY - lastY; lastY = scrollY; if (vis) kick(clamp(d * .01, -.6, .6)); }, { passive: true });
  }
})();
