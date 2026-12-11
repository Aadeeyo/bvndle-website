/* About: the toys. Uses window.BV from v4.js. */
(() => {
  const { $, $$, still, award } = window.BV;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  /* ---------- 1. The route: tap a stop to follow a Coin from brand to you to merchant and back
     (8 Dec 2026: the draggable coin rail under the stops was removed on the client's note) ---------- */
  const route = $('[data-route]');
  if (route) {
    const STOPS = [
      { t: 'Brands reward', c: 'V Bank rewards a transfer with 250 Coins.', a: '+250' },
      { t: 'People earn', c: 'The Coins land on one Bvndle Tag.', a: '1,450' },
      { t: 'Merchants redeem', c: '200 Coins pay for a Chowdeck delivery.', a: '−200' },
      { t: 'They come back', c: 'Customers come back, and the loop starts again.', a: '+40' },
    ];
    const stops = $$('[data-stop]', route), btns = $$('[data-stop-go]', route);
    const cap = $('[data-route-cap]', route), amt = $('[data-route-amt]', route), ticket = $('.route__ticket', route);
    let cur = -1; const seen = new Set();
    const set = (i) => {
      stops.forEach((s, k) => { s.classList.toggle('is-on', k <= i); s.classList.toggle('is-here', k === i); });
      btns.forEach((b, k) => b.setAttribute('aria-pressed', k === i));
      if (i === cur) return; const first = cur < 0; cur = i; const s = STOPS[i];
      cap.textContent = s.c; amt.textContent = s.a;
      if (!still && !first) { ticket.classList.remove('is-new'); void ticket.offsetWidth; ticket.classList.add('is-new'); }
      seen.add(i); if (seen.size === STOPS.length) award(40, 'you followed a Coin round the network', 'ab-route');
    };
    // big screens: the route pins and page scroll walks it, one stop per stretch of scroll
    const wrap = $('[data-route-scroll]');
    const pinQ = matchMedia('(min-width: 1024px) and (min-height: 700px) and (prefers-reduced-motion: no-preference)');
    const pinned = () => !!wrap && pinQ.matches && !still;
    const span = () => wrap.offsetHeight - innerHeight;
    const startY = () => wrap.getBoundingClientRect().top + scrollY - parseFloat(getComputedStyle(route).top || 0);
    const hintT = $('.route__hint', route).lastChild;
    const onScroll = () => {
      hintT.textContent = pinned() ? 'Scroll or tap a stop to follow the Coin' : 'Tap a stop to follow the Coin';
      if (!pinned()) return;
      const prog = clamp((scrollY - startY()) / Math.max(1, span()), 0, .999);
      set(Math.floor(prog * STOPS.length));
    };
    btns.forEach(b => b.addEventListener('click', () => {
      const i = +b.dataset.stopGo;
      if (pinned()) scrollTo({ top: startY() + (i + .5) / STOPS.length * span(), behavior: 'smooth' });
      set(i);
    }));
    addEventListener('scroll', onScroll, { passive: true }); addEventListener('resize', onScroll); pinQ.addEventListener('change', onScroll);
    set(0); onScroll();
  }

  /* ---------- 2. Manifesto: strikes and highlights shown in full ---------- */
  const mani = $('[data-mani]');
  if (mani) {
    const txt = $('[data-mani-txt]', mani);
    const wrap = (node) => {
      [...node.childNodes].forEach(n => {
        if (n.nodeType === 3) {
          const frag = document.createDocumentFragment();
          n.textContent.split(/(\s+)/).forEach(w => {
            if (!w) return;
            if (/^\s+$/.test(w)) frag.appendChild(document.createTextNode(w));
            else { const s = document.createElement('span'); s.className = 'w'; s.textContent = w; frag.appendChild(s); }
          });
          n.replaceWith(frag);
        } else if (n.nodeType === 1) wrap(n);
      });
    };
    wrap(txt);
    // 8 Dec 2026: the client wants the text shown plainly, without the dim/scroll reveal
    $$('.w', txt).forEach(w => w.classList.add('is-lit'));
  }

  /* ---------- 3. Tokens: flip each value ---------- */
  $$('[data-tk]').forEach(t => t.addEventListener('click', () => {
    const on = t.getAttribute('aria-pressed') !== 'true'; t.setAttribute('aria-pressed', on);
    if (on && $$('[data-tk][aria-pressed="true"]').length === 3) award(30, 'you flipped all three values', 'ab-tk');
  }));

  /* ---------- 4. Fill in the blank: I'm a ___ ---------- */
  const SIDES = [
    { w: 'member', k: 'For members', a: 'Earn from many brands. Spend on what you need.', go: 'How it works', href: '/for-you/', img: 'phone-excited' },
    { w: 'merchant', k: 'For merchants', a: 'New customers who arrive ready to spend.', go: 'For merchants', href: '/for-merchants/', img: 'shop-phone' },
    { w: 'bank or brand', k: 'For banks and brands', a: 'Reward the actions that grow you, and measure them.', go: 'For enterprises', href: '/for-enterprises/', img: 'boardroom' },
  ];
  const word = $('[data-side-word]');
  if (word) {
    const wt = $('[data-side-word-t]'), card = $('[data-side-card]'), radios = $$('[data-side]');
    SIDES.forEach(s => { const i = new Image(); i.src = `/assets/img/${s.img}.webp`; });   // warm the cache so the swap is clean
    let cur = 0, tm;
    const pick = (i, focus) => {
      cur = (i + SIDES.length) % SIDES.length; const s = SIDES[cur];
      radios.forEach((r, k) => { r.setAttribute('aria-checked', k === cur); r.tabIndex = k === cur ? 0 : -1; });
      if (focus) radios[cur].focus();
      wt.textContent = s.w; if (!still) { wt.classList.remove('is-roll'); void wt.offsetWidth; wt.classList.add('is-roll'); }
      const fill = () => {
        $('[data-side-k]').textContent = s.k; $('[data-side-a]').textContent = s.a;
        $('[data-side-go-t]').textContent = s.go; $('[data-side-go]').href = s.href; $('[data-side-img]').src = `/assets/img/${s.img}.webp`;
        card.classList.remove('is-swap');
      };
      clearTimeout(tm);
      if (still) fill(); else { card.classList.add('is-swap'); tm = setTimeout(fill, 220); }
      award(20, 'you saw what each side gets', 'ab-side-' + cur);
    };
    word.addEventListener('click', () => pick(cur + 1));
    radios.forEach((r, i) => {
      r.addEventListener('click', () => pick(i));
      r.addEventListener('keydown', e => {
        const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!d) return;
        e.preventDefault(); pick(cur + d, true);
      });
    });
  }

  /* ---------- 5. Partner board: logos only (8 Dec 2026, filter buttons and tags removed) ---------- */
})();
