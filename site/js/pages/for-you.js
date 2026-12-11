/* For You: the toys. Uses window.BV from v4.js. */
(() => {
  const { $, $$, still, award } = window.BV;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  /* ---------- 1. Claim your Tag: type, tilt, flip ---------- */
  const tag = $('[data-tag]');
  if (tag) {
    const card = $('[data-tag-card]', tag), input = $('[data-tag-input]', tag), name = $('[data-tag-name]', tag), stage = $('[data-tag-stage]', tag);
    input.addEventListener('input', () => {
      const v = input.value.toLowerCase().replace(/[^a-z0-9._]/g, '').slice(0, 16);
      if (v !== input.value) input.value = v;
      name.textContent = v || 'yourname';
      tag.classList.remove('is-typing'); void tag.offsetWidth; tag.classList.add('is-typing');
      if (card.getAttribute('aria-pressed') === 'true') card.setAttribute('aria-pressed', 'false');
      if (v.length >= 3) award(30, 'you claimed a Tag', 'tag');
    });
    card.addEventListener('click', () => {
      const on = card.getAttribute('aria-pressed') !== 'true';
      card.setAttribute('aria-pressed', on); if (on) award(20, 'you checked your balance', 'flip');
    });
    if (!still && matchMedia('(hover: hover)').matches) {
      stage.addEventListener('pointermove', e => {
        const b = stage.getBoundingClientRect(), x = (e.clientX - b.left) / b.width - .5, y = (e.clientY - b.top) / b.height - .5;
        card.classList.add('is-tilting'); card.style.setProperty('--ry', `${x * 22}deg`); card.style.setProperty('--rx', `${-y * 16}deg`);
      });
      stage.addEventListener('pointerleave', () => { card.classList.remove('is-tilting'); card.style.setProperty('--ry', '0deg'); card.style.setProperty('--rx', '0deg'); });
    }
  }

  /* ---------- 2. The track: a Coin travels the steps as you scroll ---------- */
  const track = $('[data-track]');
  if (track) {
    const svg = $('svg', track), base = $('[data-track-base]', track), done = $('[data-track-done]', track), token = $('[data-track-token]', track), sqs = $$('[data-sq]', track);
    let len = 0, reached = -1;
    const lay = () => {
      const tb = track.getBoundingClientRect(), narrow = innerWidth < 700;
      const pts = sqs.map(s => { const b = s.getBoundingClientRect(); return narrow ? [22, b.top - tb.top + 40] : [b.left - tb.left + b.width / 2, b.top - tb.top]; });
      let d = `M ${pts[0][0]} ${pts[0][1] - (narrow ? 40 : 0)}`;
      if (narrow) { d = `M 22 ${pts[0][1] - 40} L ${pts[0][0]} ${pts[0][1]}`; }
      for (let i = 1; i < pts.length; i++) {
        const [x0, y0] = pts[i - 1], [x1, y1] = pts[i];
        if (narrow) d += ` C ${x0 + 26} ${y0 + (y1 - y0) * .35}, ${x1 - 26} ${y1 - (y1 - y0) * .35}, ${x1} ${y1}`;
        else { const lift = Math.min(y0, y1) - 70; d += ` C ${x0 + (x1 - x0) * .25} ${lift}, ${x1 - (x1 - x0) * .25} ${lift}, ${x1} ${y1}`; }
      }
      base.setAttribute('d', d); done.setAttribute('d', d);
      len = done.getTotalLength(); done.style.strokeDasharray = `${len} ${len}`;
      // where along the path each square sits
      sqs.forEach((s, i) => { s._at = i === 0 ? 0 : nearestAt(pts[i]); });
      tick();
    };
    const nearestAt = ([x, y]) => { let best = 0, bd = 1e9; for (let l = 0; l <= len; l += 4) { const p = done.getPointAtLength(l); const dd = (p.x - x) ** 2 + (p.y - y) ** 2; if (dd < bd) { bd = dd; best = l; } } return best; };
    const tick = () => {
      if (!len) return;
      const r = track.getBoundingClientRect();
      const p = still ? 1 : clamp((innerHeight * .62 - r.top) / (r.height * .9), 0, 1);
      const at = p * len, pt = done.getPointAtLength(at);
      token.style.transform = `translate(${pt.x}px, ${pt.y}px) rotate(${at * .8}deg)`;
      done.style.strokeDashoffset = len - at;
      sqs.forEach((s, i) => s.classList.toggle('is-on', at >= s._at - 6));
      const last = sqs.filter(s => s.classList.contains('is-on')).length - 1;
      if (last > reached) { reached = last; if (last === sqs.length - 1) award(40, 'you finished the four steps', 'track'); }
    };
    addEventListener('scroll', tick, { passive: true }); addEventListener('resize', lay); addEventListener('load', lay);
    if (document.fonts) document.fonts.ready.then(lay);
    lay();
  }

  /* ---------- 3. The till: press a key, a receipt prints ---------- */
  const TILL = [
    { t: 'Buy airtime or data.', p: 'Pick a network and see your reward before you pay.', i: '2GB data bundle', c: '+40', go: 'Buy data' },
    { t: 'Pay your bills.', p: 'Electricity, TV and more, with eligible Coins on every payment.', i: 'Electricity bill paid', c: '+30', go: 'Pay a bill' },
    { t: 'Bank and get rewarded.', p: 'Transfer or save with a partner bank and earn as you go.', i: 'Transfer with V Bank', c: '+250', go: 'See partner offers' },
    { t: 'Shop or order food.', p: 'Browse merchants near you and pay part, or all, with Coins.', i: 'Weekly groceries', c: '300', go: 'See all offers', spend: true },
    { t: 'Play challenges.', p: 'Live missions, weekly streaks and brand campaigns, with Coins to win.', i: 'Weekly streak', c: '+100', go: 'View challenges' },
    { t: 'Invite someone.', p: 'Share your invite when referrals are live and earn for each friend.', i: 'Friend joined', c: '+50', go: 'Invite friends' },
  ];
  const keys = $$('[data-key]'), receipt = $('[data-receipt]');
  if (receipt) {
    let n = 1;
    const print = (k, quiet) => {
      const d = TILL[k]; n++;
      keys.forEach((b, i) => { b.setAttribute('aria-selected', i === k); b.tabIndex = i === k ? 0 : -1; });
      receipt.setAttribute('aria-label', d.t);
      receipt.innerHTML = `<div class="receipt__h"><span>RECEIPT #${String(n).padStart(4, '0')}</span><span>TODAY</span></div>
        <p class="receipt__t">${d.t}</p><p class="receipt__p">${d.p}</p><hr>
        <div class="receipt__line"><span>ITEM</span><span></span><span>${d.i}</span></div>
        <div class="receipt__tot"><span>${d.spend ? 'COINS USED' : 'COINS EARNED'}</span><b>${d.c}</b></div>
        <span class="receipt__ex">Example</span>
        <button class="btn btn--dark btn--block" type="button" data-receipt-go>${d.go} <i class="ph ph-arrow-right"></i></button>`;
      $('[data-receipt-go]', receipt).addEventListener('click', () => $('[data-chooser]').showModal());
      if (!quiet && !still) { receipt.classList.remove('is-in'); void receipt.offsetWidth; receipt.classList.add('is-in');
        const pr = receipt.closest('.printer'); pr.classList.remove('is-printing'); void pr.offsetWidth; pr.classList.add('is-printing'); }
      if (!quiet) award(15, 'you printed a receipt', 'till-' + k);
    };
    keys.forEach((b, i) => {
      b.addEventListener('click', () => print(i));
      b.addEventListener('keydown', e => {
        const dx = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!dx) return;
        e.preventDefault(); const j = (i + dx + keys.length) % keys.length; keys[j].focus(); print(j);
      });
    });
    print(0, true);
  }

  /* ---------- 4. The board: filter, and the Coins flap into place ---------- */
  const board = $('[data-board]');
  if (board) {
    const DIG = '0123456789+';
    const flaps = $$('[data-flap]', board);
    flaps.forEach(f => { f.setAttribute('aria-label', f.dataset.flap); f.innerHTML = [...f.dataset.flap].map(ch => `<i aria-hidden="true">${ch}</i>`).join(''); });
    const spinFlap = (f) => {
      if (still) return; const target = [...f.dataset.flap], cells = $$('i', f), word = f.classList.contains('flap--word');
      const pool = word ? 'ABCDEFGHIJKLMNOPRSTUVWXYZ' : DIG;
      cells.forEach((c, k) => {
        let steps = 6 + k * 3;
        const go = () => { c.classList.remove('is-flip'); void c.offsetWidth; c.classList.add('is-flip');
          c.textContent = steps-- > 0 ? pool[Math.floor(Math.random() * pool.length)] : target[k]; if (steps >= 0) setTimeout(go, 55); };
        go();
      });
    };
    const rows = $$('[data-cat]', board), count = $('[data-board-count]', board);
    $$('[data-filter]', board).forEach(b => b.addEventListener('click', () => {
      $$('[data-filter]', board).forEach(x => { x.classList.toggle('is-on', x === b); x.setAttribute('aria-pressed', x === b); });
      let shown = 0;
      rows.forEach(r => { const on = b.dataset.filter === 'all' || r.dataset.cat === b.dataset.filter; r.hidden = !on; if (on) { shown++; spinFlap($('[data-flap]', r)); } });
      count.textContent = `${shown} offer${shown === 1 ? '' : 's'}`;
      award(10, 'you sorted the board', 'board');
    }));
    new IntersectionObserver((es, o) => { if (es[0].isIntersecting) { flaps.forEach(spinFlap); o.disconnect(); } }, { threshold: .35 }).observe(board);
  }

  /* ---------- 5. The meter: slide your balance, the shelf answers ---------- */
  const meter = $('[data-meter]');
  if (meter) {
    const out = $('[data-meter-n]'), got = $('[data-meter-got]'), items = $$('.item');
    const upd = () => {
      const v = +meter.value; out.textContent = v.toLocaleString('en-NG');
      meter.style.setProperty('--p', `${(v / +meter.max) * 100}%`);
      let yes = 0;
      items.forEach(it => {
        const c = +it.dataset.cost, ok = v >= c; it.classList.toggle('is-yes', ok); it.classList.toggle('is-no', !ok); if (ok) yes++;
        $('.item__need', it).textContent = ok ? '' : `${(c - v).toLocaleString('en-NG')} more`;
      });
      got.textContent = yes === items.length ? 'You can get all 8. Nice.' : yes === 0 ? 'Not enough yet. Keep earning.' : `You can get ${yes} of ${items.length}.`;
    };
    meter.addEventListener('input', upd); meter.addEventListener('change', () => award(20, 'you checked what Coins get you', 'meter'));
    upd();
  }

  /* ---------- 6. The deck: swipe, tap or use the arrows ---------- */
  const deck = $('[data-deck]');
  if (deck) {
    const cards = $$('.qcard', deck), idx = $$('[data-go]'), N = cards.length; let cur = 0;
    const lay = (dir = 1) => {
      cards.forEach((c, i) => {
        const pos = (i - cur + N) % N;
        if (c.dataset.pos === '0' && pos !== 0) { c.style.setProperty('--out', -dir); c.dataset.pos = 'out'; setTimeout(() => { if (c.dataset.pos === 'out') c.dataset.pos = pos <= 2 ? pos : 'far'; }, still ? 0 : 380); }
        else c.dataset.pos = pos <= 2 ? pos : 'far';
        const front = pos === 0; c.setAttribute('aria-hidden', !front); c.inert = !front;
      });
      idx.forEach((b, i) => b.classList.toggle('is-on', i === cur));
    };
    const go = (i, dir) => { const nx = (i + N) % N; if (nx === cur) return; dir = dir || (nx > cur ? 1 : -1); cur = nx; lay(dir); award(10, 'you flipped a card', 'deck'); };
    $('[data-deck-next]', deck).addEventListener('click', () => go(cur + 1, 1));
    $('[data-deck-prev]', deck).addEventListener('click', () => go(cur - 1, -1));
    idx.forEach((b, i) => b.addEventListener('click', () => go(i)));
    deck.addEventListener('keydown', e => { if (e.key === 'ArrowRight') go(cur + 1, 1); if (e.key === 'ArrowLeft') go(cur - 1, -1); });
    let sx = null, el = null;
    deck.addEventListener('pointerdown', e => { el = e.target.closest('.qcard[data-pos="0"]'); if (!el) return; sx = e.clientX; });
    deck.addEventListener('pointermove', e => {
      if (sx === null) return; const dx = e.clientX - sx; if (Math.abs(dx) < 6) return;
      if (!el.classList.contains('is-drag')) { el.classList.add('is-drag'); try { deck.setPointerCapture(e.pointerId); } catch (_) {} }
      el.style.transform = `translateX(${dx}px) rotate(${dx / 18}deg)`;
    });
    const up = e => {
      if (sx === null) return; const dx = e.clientX - sx; sx = null;
      if (el) { el.classList.remove('is-drag'); el.style.transform = ''; }
      if (Math.abs(dx) > 90) go(cur + (dx < 0 ? 1 : -1), dx < 0 ? 1 : -1);
    };
    deck.addEventListener('pointerup', up); deck.addEventListener('pointercancel', up);
    lay();
  }

  /* ---------- 7. Doors ---------- */
  $$('.door').forEach(d => d.addEventListener('pointerenter', () => award(10, 'you opened a door', 'door')));
})();
