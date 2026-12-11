/* Bvndle v4: the toys. Vanilla JS, no libraries. Every toy works with pointer, touch and keyboard, and respects reduced motion. */
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const A = (p) => `/assets/${p}`;

  /* ---------- nav, menu, chooser ---------- */
  const nav = $('[data-nav]');
  addEventListener('scroll', () => nav.classList.toggle('is-scrolled', scrollY > 8), { passive: true });
  const burger = $('[data-burger]'), menu = $('[data-menu]');
  burger.addEventListener('click', () => {
    const open = menu.hidden; menu.hidden = !open; burger.setAttribute('aria-expanded', open);
    burger.setAttribute('aria-label', open ? 'Close menu' : 'Open menu'); document.documentElement.style.overflow = open ? 'hidden' : '';
  });
  // Esc closes the menu and hands focus back to the burger; widening past the burger breakpoint closes it too
  addEventListener('keydown', e => { if (e.key === 'Escape' && !menu.hidden) { burger.click(); burger.focus(); } });
  matchMedia('(max-width: 1180px)').addEventListener('change', e => { if (!e.matches && !menu.hidden) burger.click(); });
  const chooser = $('[data-chooser]');
  let back = null;   // where focus goes when the chooser closes; from inside the menu that's the burger, since the menu closes first
  $$('[data-chooser-open]').forEach(b => b.addEventListener('click', () => { back = menu.contains(b) ? burger : b; if (!menu.hidden) burger.click(); chooser.showModal(); }));
  chooser.addEventListener('close', () => { const t = back; back = null; setTimeout(() => { const a = document.activeElement; if (t && (a === document.body || !a || !a.offsetParent)) t.focus(); }, 0); });
  chooser.addEventListener('click', e => { if (e.target === chooser) chooser.close(); });

  /* ---------- the running game: demo Coins ---------- */
  const ss = { get(k) { try { return sessionStorage.getItem(k); } catch (_) { return null; } }, set(k, v) { try { sessionStorage.setItem(k, v); } catch (_) {} } };
  let coins = +(ss.get('bv4-coins') || 0); const got = new Set(JSON.parse(ss.get('bv4-got') || '[]'));
  const cEl = $('[data-coins]'), cN = $('[data-coins-n]'), toast = $('[data-toast]'); let tT;
  const award = (n, why, once = why) => {
    if (once && got.has(once)) return; if (once) got.add(once);
    const from = coins; coins += n; const t0 = performance.now(); ss.set('bv4-coins', coins); ss.set('bv4-got', JSON.stringify([...got]));
    const step = (t) => { const k = Math.min(1, (t - t0) / 600); cN.textContent = Math.round(from + (coins - from) * k).toLocaleString('en-NG'); if (k < 1) requestAnimationFrame(step); };
    requestAnimationFrame(step);
    cEl.classList.add('is-bump'); setTimeout(() => cEl.classList.remove('is-bump'), 300);
    toast.textContent = `+${n} Demo Coins · ${why}`; toast.classList.add('is-on'); clearTimeout(tT); tT = setTimeout(() => toast.classList.remove('is-on'), 1800);
    const fp = $('[data-finale-p]'); if (fp && !$('[data-slider]').classList.contains('is-done')) fp.textContent = `You've collected ${coins.toLocaleString('en-NG')} Demo Coins on this page. Imagine real ones.`;
  };

  cN.textContent = coins.toLocaleString('en-NG');
  window.BV = { $, $$, still, A, award };
  $$('.nav__links a').forEach(x => { if (x.getAttribute('href') === location.pathname) x.setAttribute('aria-current', 'page'); });

  /* =====================================================================
     1. THE NETWORK SPHERE
     ===================================================================== */
  const sphere = $('[data-sphere]'), world = $('[data-sphere-world]');
  if (sphere) {
    const logos = ['vbank.png', 'chowdeck.svg', 'medplus.png', 'cellar-central.png', 'el-padrino.png', 'herel-play.png', 'mtn.svg'];
    const coinsL = ['+250', '+40', '+100', '+30', '+50', '+20'];
    const words = [['Airtime', 'pink'], ['Lunch', 'green'], ['Bills', 'purple'], ['Data', 'blue'], ['Gift cards', 'pink'], ['Nights out', 'purple'], ['Groceries', 'green'], ['Transfers', 'blue']];
    const photos = ['phone-woman', 'phone-man', 'shopkeeper', 'jollof', 'egusi', 'pharmacy', 'friends-park', 'dinner', 'phone-stall', 'friends-couch', 'friends-home', 'phone-teen', 'phone-point', 'shop-phone', 'shopping', 'night-out', 'gift', 'friends-wall'];
    const items = [];
    logos.forEach(l => items.push({ k: 'logo', w: 112, h: 70, html: `<img src="${A('logos/' + l)}" alt="">` }));
    coinsL.forEach(c => items.push({ k: 'coin', w: 74, h: 74, html: `${c}` }));
    words.forEach(([w, c]) => items.push({ k: `word tile--${c}`, w: 0, h: 44, html: w }));
    if (innerWidth >= 700) items.push(...items.map(o => ({ ...o })));   // big screens: logos, Coins and words go round twice; phones keep it light
    photos.forEach(p => items.push({ k: 'photo', w: 104, h: 104, html: `<img src="${A('img/' + p + '.webp')}" alt="" loading="lazy">` }));   // each photo once
    // shuffle deterministically so kinds mix
    for (let i = items.length - 1, s = 11; i > 0; i--) { s = (s * 9301 + 49297) % 233280; const j = Math.floor(s / 233280 * (i + 1)); [items[i], items[j]] = [items[j], items[i]]; }
    // Points on a sphere, projected flat each frame: tiles always face you, never cut through each other.
    // Front tiles sit above the pale disc; back tiles sit behind it, smaller and faded.
    const N = items.length, G = Math.PI * (3 - Math.sqrt(5)); const tiles = [];
    items.forEach((it, i) => {
      const y = 1 - (i / (N - 1)) * 2, r = Math.sqrt(1 - y * y), th = G * i;
      const el = document.createElement('div'); el.className = `tile tile--${it.k}`; el.innerHTML = it.html;
      if (it.w) el.style.width = it.w + 'px'; el.style.height = it.h + 'px';
      world.appendChild(el); tiles.push({ el, x: Math.cos(th) * r, y, z: Math.sin(th) * r });
    });
    const disc = document.createElement('div'); disc.className = 'sphere__disc'; world.appendChild(disc);
    let R = 300, K = 1;
    const place = () => {
      // the sphere and its outer tiles always fit inside the screen width (Paul: responsiveness)
      const b = sphere.getBoundingClientRect(), tileHalf = 56 * Math.max(.55, Math.min(1, b.width / 900));
      const cx = b.left + b.width / 2, room = Math.min(cx, innerWidth - cx) - tileHalf - 12;
      R = Math.max(110, Math.min(b.width * .41, b.height * .41, room)); K = Math.max(.55, Math.min(1, R / 300));
      disc.style.width = disc.style.height = `${R * 2}px`;
    };
    place(); addEventListener('resize', place);
    let rx = -14, ry = 20, vx = 0, vy = .09, drag = null, visible = true;
    new IntersectionObserver(([e]) => { visible = e.isIntersecting; }).observe(sphere);
    const draw = () => {
      const ay = ry * Math.PI / 180, ax = rx * Math.PI / 180, cy = Math.cos(ay), sy = Math.sin(ay), cx = Math.cos(ax), sx = Math.sin(ax);
      tiles.forEach(t => {
        const x1 = t.x * cy + t.z * sy, z1 = -t.x * sy + t.z * cy;          // turn round Y
        const y2 = t.y * cx - z1 * sx, z2 = t.y * sx + z1 * cx;              // tilt round X
        const d = (z2 + 1) / 2;                                              // 0 at the back, 1 at the front
        const s = K * (.5 + .5 * d);
        t.el.style.transform = `translate(${(x1 * R).toFixed(1)}px, ${(-y2 * R).toFixed(1)}px) translate(-50%, -50%) scale(${s.toFixed(3)})`;
        t.el.style.zIndex = z2 >= 0 ? 200 + Math.round(z2 * 100) : Math.round(d * 100);
        t.el.style.opacity = z2 >= 0 ? 1 : (.18 + .5 * d).toFixed(2);
      });
    };
    const loop = () => {
      if (visible) {
        if (!drag && !still) { ry += vy; rx += vx; vx *= .94; vy = vy * .96 + .09 * .04; rx = Math.max(-40, Math.min(40, rx)); }
        draw();
      }
      requestAnimationFrame(loop);
    };
    draw(); requestAnimationFrame(loop);
    sphere.addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY, t: performance.now() }; sphere.setPointerCapture(e.pointerId); sphere.classList.add('is-drag'); });
    sphere.addEventListener('pointermove', e => {
      if (!drag) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      ry += dx * .3; rx = Math.max(-40, Math.min(40, rx - dy * .3)); vy = dx * .3; vx = -dy * .3; drag.x = e.clientX; drag.y = e.clientY;
      if (Math.abs(dx) + Math.abs(dy) > 2) { sphere.classList.add('has-dragged'); award(50, 'you spun the network', 'sphere'); }
    });
    const end = () => { drag = null; sphere.classList.remove('is-drag'); };
    sphere.addEventListener('pointerup', end); sphere.addEventListener('pointercancel', end);
  }

  /* =====================================================================
     2. REWARD REELS
     ===================================================================== */
  const COMBOS = [
    // the client's own example, always the first pull (1 Dec): pay for weekend drinks, earn +100, spend on the light bill
    { d: ['Pay for weekend drink', 'Cellar Central · VI', `<img src="${A('logos/cellar-central.png')}" alt="">`, '#FFE1F0'], e: 100, s: ['Your light bill', 'Everyday payments', '<i class="ph-fill ph-lightning"></i>', '#FFF1C7'] },
    { d: ['Transfer with V Bank', 'Partner banking', `<img src="${A('logos/v-logo.svg')}" alt="">`, '#FFE1F0'], e: 250, s: ['Delivery offer', 'Chowdeck · online', `<img src="${A('logos/chowdeck.svg')}" alt="">`, '#FFF1C7'] },
    { d: ['Buy a 2GB bundle', 'Any network', `<img src="${A('logos/mtn.svg')}" alt="">`, '#FFC83D'], e: 40, s: ['Pharmacy basics', 'Medplus · Lekki', `<img src="${A('logos/medplus.png')}" alt="">`, '#D9F6F7'] },
    { d: ['Finish a mission', 'Weekly streak', '<i class="ph-fill ph-target"></i>', '#F1E8FF'], e: 100, s: ['An afternoon of games', 'Herel Play · Lagos', `<img src="${A('logos/herel-play.png')}" alt="">`, '#F1E8FF'] },
    { d: ['Invite a friend', 'Referral', '<i class="ph-fill ph-users-three"></i>', '#D9F6F7'], e: 50, s: ['Dinner for two', 'El Padrino · Lagos', `<img src="${A('logos/el-padrino.png')}" alt="">`, '#E2E7FF'] },
  ];
  const machine = $('[data-machine]');
  if (machine) {
    const reels = $$('[data-reel]', machine).map(r => ({ el: r, strip: $('.reel__strip', r), pos: 0 }));
    const item = (i, k) => {
      const c = COMBOS[k];
      if (i === 1) return `<div class="ritem ritem--coins"><span class="ritem__ic" style="background:#FFC83D"><i class="ph-fill ph-coin"></i></span><span><b>+${c.e}</b><small>Bvndle Coins</small></span></div>`;
      const [t, s, ic, bg] = i === 0 ? c.d : c.s;
      return `<div class="ritem"><span class="ritem__ic" style="background:${bg}">${ic}</span><span><b>${t}</b><small>${s}</small></span></div>`;
    };
    const LOOPS = 40;
    reels.forEach((r, i) => { let h = ''; for (let L = 0; L < LOOPS; L++) for (let k = 0; k < COMBOS.length; k++) h += item(i, k); r.strip.innerHTML = h; });
    const H = () => $('.ritem', machine).offsetHeight;   // layout height: the machine is rotated, so the on-screen box is taller
    const set = (r, pos, dur = 0, delay = 0) => { r.strip.style.transition = dur ? `transform ${dur}ms cubic-bezier(.2,.9,.25,1.04) ${delay}ms` : 'none'; r.strip.style.transform = `translateY(${-pos * H()}px)`; r.pos = pos; };
    reels.forEach(r => set(r, COMBOS.length * 2));
    // before the first pull every window is a mystery (Paul: "? or something anonymous")
    const Q = [['?', 'Something you do'], ['+???', 'Bvndle Coins'], ['?', 'Somewhere you spend']];
    reels.forEach((r, i) => r.el.insertAdjacentHTML('beforeend',
      `<div class="reel__q${i === 1 ? ' ritem--coins' : ''}" aria-hidden="true"><span class="ritem__ic"><i class="ph-fill ph-question"></i></span><span><b>${Q[i][0]}</b><small>${Q[i][1]}</small></span></div>`));
    addEventListener('resize', () => reels.forEach(r => set(r, r.pos)));
    let last = -1, spinning = false, pulls = 0;
    const result = $('[data-reel-result]');
    const pull = () => {
      if (spinning) return; spinning = true; machine.classList.add('is-started');
      let k = 0; if (pulls++ > 0) { do { k = Math.floor(Math.random() * COMBOS.length); } while (k === last && COMBOS.length > 1); } last = k;
      result.textContent = 'Spinning...';
      reels.forEach((r, i) => {
        const base = r.pos - (r.pos % COMBOS.length);
        const target = base + COMBOS.length * (still ? 0 : 4 + i) + k;
        set(r, target, still ? 0 : 1300 + i * 380, i * 80);
      });
      setTimeout(() => {
        const c = COMBOS[k];
        result.innerHTML = `You do: <b>${c.d[0].toLowerCase()}</b>. You earn: <b>+${c.e} Bvndle Coins</b>. You spend on: <b>${c.s[0].toLowerCase()}</b>.`;
        machine.classList.add('is-win'); setTimeout(() => machine.classList.remove('is-win'), 520);
        reels.forEach(r => set(r, COMBOS.length * 2 + k));   // reset quietly near the top so the strip never runs out
        award(c.e, 'from the reels', null); spinning = false;
      }, still ? 50 : 1300 + 2 * 380 + 260);
    };
    $('[data-pull]').addEventListener('click', pull);   // 11 Dec 2026: lever removed on the client's note; the button is the only pull
  }

  /* =====================================================================
     3. THE DAY DIAL
     ===================================================================== */
  const ACTIONS = [
    { t: 'Airtime and data', p: 'Top up any network. See the Coins before you pay.', c: '+40 Coins on a 2GB bundle', ic: 'cell-signal-full', go: 'Top up', href: '/for-you/', k: 'You top up', i: '2GB data bundle', w: 'Any network', n: '+40', v: 'Coins earned', col: 'pink' },
    { t: 'Bills', p: 'Light, TV and more. Eligible payments earn Coins.', c: '+30 Coins on a light bill', ic: 'receipt', go: 'Pay a bill', href: '/for-you/', k: 'You pay', i: 'Electricity bill', w: 'Supported discos', n: '+30', v: 'Coins earned', col: 'blue' },
    { t: 'Food', p: 'Order from places that take Coins. Pay the rest in naira.', c: '200 Coins off delivery', ic: 'bowl-food', go: 'Find food', href: '/merchants/', k: 'You order', i: 'Delivery offer', w: 'Chowdeck · online', n: '200', v: 'Coins off', col: 'green' },
    { t: 'Shopping', p: 'Flash sales and offers you can pay for with Coins.', c: '3,500 Coins on a fridge deal', ic: 'bag', go: 'Shop offers', href: '/merchants/', k: 'You buy', i: 'Double door fridge', w: 'Flash sale', n: '3,500', v: 'Coins off', col: 'purple' },
    { t: 'Gifts', p: 'Send a gift card. They pick the treat.', c: 'Gift cards from 1,000 Coins', ic: 'gift', go: 'Send a gift', href: '/gifts/', k: 'You send', i: 'A gift card', w: 'They pick the treat', n: '1,000', v: 'Coins, from', col: 'pink' },
    { t: 'Play and earn', p: 'Missions, streaks and raffles, every week.', c: '+100 Coins for a weekly streak', ic: 'game-controller', go: 'Play now', href: '/for-you/', k: 'You keep', i: 'A weekly streak', w: 'Five days running', n: '+100', v: 'Coins earned', col: 'blue' },
  ];
  const dial = $('[data-dial]');
  if (dial) {
    const wheel = $('[data-dial-wheel]'), ring = $('[data-dial-ring]'), screen = $('[data-dial-screen]'), info = $('[data-dial-info]');
    // a sun behind the phone and an arc of ticks over it. Each action sits on the arc once and slides along it.
    // Ticks turn with the dial; the phone screen and the text slide in from the side you turned towards.
    const n = ACTIONS.length, TOP = -90;
    const phoneMQ = matchMedia('(max-width: 699px)');
    const stepOf = () => (phoneMQ.matches ? 36 : 34);   // phones: wider spacing, neighbours shrink to icons so nothing overlaps or clips
    let cur = 0, shown = -1, spin = 0, moved = false, tw = null;
    ACTIONS.forEach((a, k) => {
      const b = document.createElement('button'); b.className = 'dial__lbl'; b.innerHTML = `<i class="ph ph-${a.ic}"></i><span class="dial__lbl-t">${a.t}</span>`; b.setAttribute('aria-label', a.t); b.tabIndex = -1;
      b.addEventListener('click', e => { e.stopPropagation(); if (moved) return; go(k); }); ring.appendChild(b);
    });
    ACTIONS.forEach(a => {
      const c = document.createElement('article'); c.className = `dcard dcard--${a.col}`; c.setAttribute('aria-hidden', 'true');
      c.innerHTML = `<span class="dcard__ic"><i class="ph ph-${a.ic}"></i></span><span class="dcard__ex mono">Example</span>
        <p class="dcard__k mono">${a.k}</p><h4>${a.i}</h4><p class="dcard__w">${a.w}</p>
        <p class="dcard__coins"><i class="ph-fill ph-coin"></i><b class="mono">${a.n}</b><span>${a.v}</span></p>`;
      screen.appendChild(c);
    });
    const lbls = $$('.dial__lbl', ring), imgs = $$('.dcard', screen);
    const mod = (v, m) => ((v % m) + m) % m;
    const EASE = 'cubic-bezier(.22, 1, .36, 1)';

    // the face: sun + arc line drawn once, ticks redrawn as the dial turns
    const band = $('.dial__band', wheel);
    let geo = null;
    const drawBand = () => {
      const cs = getComputedStyle(wheel), R = parseFloat(cs.getPropertyValue('--R')), sun = parseFloat(cs.getPropertyValue('--sun'));
      const S = R * 2 + 70, c = S / 2, rr = R + 32, a0 = (-104 - 90) * Math.PI / 180, a1 = (104 - 90) * Math.PI / 180;
      const arc = `M ${(c + rr * Math.cos(a0)).toFixed(1)} ${(c + rr * Math.sin(a0)).toFixed(1)} A ${rr} ${rr} 0 1 1 ${(c + rr * Math.cos(a1)).toFixed(1)} ${(c + rr * Math.sin(a1)).toFixed(1)}`;
      band.setAttribute('viewBox', `0 0 ${S} ${S}`); band.style.width = band.style.height = `${S}px`;
      band.innerHTML = `<circle cx="${c}" cy="${c}" r="${sun}" fill="#FFC83D"/>` +
        `<path d="${arc}" fill="none" stroke="#33135A" stroke-width="2" stroke-linecap="round"/>` +
        `<g data-ticks stroke="#33135A" stroke-linecap="round"></g>` +
        `<path d="M ${c - 7} ${c - rr - 16} L ${c + 7} ${c - rr - 16} L ${c} ${c - rr - 4} Z" fill="#F44EA1" stroke="#33135A" stroke-width="1.5" stroke-linejoin="round"/>`;
      geo = { c, rr, g: $('[data-ticks]', band) };
    };
    const drawTicks = () => {
      if (!geo) return; const { c, rr, g } = geo, base = mod(spin, 20); let t = '';
      for (let d = base - 120; d <= 104; d += 4) {
        if (d < -104) continue;
        const big = Math.abs(mod(d - base, 20)) < .01 || Math.abs(mod(d - base, 20) - 20) < .01;
        const a = (d - 90) * Math.PI / 180, r0 = rr - (big ? 14 : 8), op = Math.max(.12, .6 - Math.abs(d) / 260);
        t += `<line x1="${(c + r0 * Math.cos(a)).toFixed(1)}" y1="${(c + r0 * Math.sin(a)).toFixed(1)}" x2="${(c + rr * Math.cos(a)).toFixed(1)}" y2="${(c + rr * Math.sin(a)).toFixed(1)}" stroke-width="${big ? 2.4 : 1.4}" opacity="${op.toFixed(2)}"/>`;
      }
      g.innerHTML = t;
    };

    // the phone screen and the text, swapped with a direction
    const slide = (el, from, delay = 0) => el.animate([{ opacity: 0, transform: from }, { opacity: 1, transform: 'none' }], { duration: still ? 1 : 520, delay: still ? 0 : delay, easing: EASE, fill: 'backwards' });
    const show = (i, dir, quiet) => {
      if (i === shown) return; const prev = shown; shown = i;
      imgs.forEach((m, k) => m.classList.toggle('is-on', k === i));
      if (prev > -1 && !quiet && !still) {
        imgs[prev].animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: `translateX(${-dir * 46}%) translateY(14px) rotate(${-dir * 8}deg) scale(.9)` }], { duration: 460, easing: EASE });
        imgs[i].animate([{ opacity: 0, transform: `translateX(${dir * 46}%) translateY(14px) rotate(${dir * 8}deg) scale(.9)` }, { opacity: 1, transform: 'none' }], { duration: 560, easing: 'cubic-bezier(.34, 1.4, .64, 1)' });
      }
      const a = ACTIONS[i];
      $('[data-dial-n]').textContent = `${String(i + 1).padStart(2, '0')} / ${String(n).padStart(2, '0')}`;
      $('[data-dial-t]').textContent = a.t; $('[data-dial-p]').textContent = a.p; $('[data-dial-c]').textContent = a.c;
      const g = $('[data-dial-go]'); g.textContent = a.go; g.href = a.href;
      if (!quiet) [...info.children].forEach((el, k) => slide(el, `translateX(${dir * 26}px)`, k * 45));
      wheel.setAttribute('aria-valuenow', i); wheel.setAttribute('aria-valuetext', a.t);
    };

    // place the labels along the arc; the one at the top grows and lights up
    const render = () => {
      const st = stepOf(), P = n * st, half = P / 2, vis = phoneMQ.matches ? st * 1.9 : half;
      let near = 0, best = 1e9;
      lbls.forEach((l, k) => {
        const rel = mod(k * st + spin + half, P) - half;
        const fade = Math.max(0, Math.min(1, 1 - (Math.abs(rel) - (vis - st * .9)) / (st * .8)));
        const s = 1 + .12 * Math.max(0, 1 - Math.abs(rel) / st);
        l.style.setProperty('--a', `${TOP + rel}deg`); l.style.setProperty('--s', s.toFixed(3));
        l.style.opacity = fade; l.style.pointerEvents = fade < .4 ? 'none' : '';
        l.classList.toggle('is-on', Math.abs(rel) < st / 2);
        if (Math.abs(rel) < best) { best = Math.abs(rel); near = k; }
      });
      drawTicks();
      return near;
    };
    const tween = (to) => {
      cancelAnimationFrame(tw); const from = spin, t0 = performance.now(), dur = still ? 1 : 700;
      const ease = (t) => 1 + 2.2 * Math.pow(t - 1, 3) + 1.2 * Math.pow(t - 1, 2);   // a little overshoot, then settle
      const f = (t) => { const k = Math.min(1, (t - t0) / dur); spin = from + (to - from) * ease(k); render(); if (k < 1) tw = requestAnimationFrame(f); };
      tw = requestAnimationFrame(f);
    };
    const go = (i, quiet) => {
      i = mod(i, n); const st = stepOf(), P = n * st, half = P / 2;
      const d = mod(-i * st - spin + half, P) - half; tween(spin + d);
      const dir = d < 0 ? 1 : d > 0 ? -1 : (i >= cur ? 1 : -1);
      cur = i; show(i, dir, quiet);
      if (i !== 0 && !quiet) award(20, `you turned to ${ACTIONS[i].t.toLowerCase()}`, 'dial-' + i);
    };
    drawBand(); render(); go(0, true);
    addEventListener('resize', () => { drawBand(); spin = -cur * stepOf(); render(); });
    $('[data-dial-prev]').addEventListener('click', () => go(cur - 1));
    $('[data-dial-next]').addEventListener('click', () => go(cur + 1));
    wheel.addEventListener('keydown', e => {
      if (['ArrowRight', 'ArrowDown'].includes(e.key)) { e.preventDefault(); go(cur + 1); }
      if (['ArrowLeft', 'ArrowUp'].includes(e.key)) { e.preventDefault(); go(cur - 1); }
    });
    // drag sideways anywhere on the dial; the phone follows live, then it snaps to the nearest stop
    let dg = null, lastX = 0;
    wheel.addEventListener('pointerdown', e => { dg = { x: e.clientX, s: spin, id: e.pointerId, on: false }; lastX = e.clientX; moved = false; });
    wheel.addEventListener('pointermove', e => {
      if (!dg) return; const dx = e.clientX - dg.x;
      if (!dg.on && Math.abs(dx) > 6) { dg.on = true; moved = true; cancelAnimationFrame(tw); try { wheel.setPointerCapture(dg.id); } catch (_) {} wheel.classList.add('is-drag', 'has-dragged'); }
      if (!dg.on) return;
      const v = e.clientX - lastX; lastX = e.clientX;
      spin = dg.s + dx * (wheel.offsetWidth < 500 ? .3 : .2);
      const near = render();
      if (near !== shown) { show(near, v < 0 ? 1 : -1); cur = near; }
      wheel.style.setProperty('--tilt', Math.max(-4, Math.min(4, dx / 40)));
    });
    const up = () => {
      if (!dg) return; const was = dg.on; dg = null; wheel.classList.remove('is-drag');
      if (was) { const i = mod(Math.round(-spin / stepOf()), n); go(i); }
      setTimeout(() => { moved = false; }, 0);
    };
    wheel.addEventListener('pointerup', up); wheel.addEventListener('pointercancel', up);
  }

  /* =====================================================================
     4. CROSSING TAPES: speed follows scroll
     ===================================================================== */
  const tapes = $$('[data-tape]');
  if (tapes.length) {
    const logosT = ['vbank.png', 'chowdeck.svg', 'medplus.png', 'cellar-central.png', 'el-padrino.png', 'herel-play.png'];
    const names = ['V Bank', 'Chowdeck', 'Medplus', 'Cellar Central', 'El Padrino', 'Herel Play'];
    const oneA = logosT.map((l, i) => `<span class="tlogo"><img src="${A('logos/' + l)}" alt="${names[i]}"></span>`).join('');
    const oneB = '<span class="tword">Earn <i class="ph-fill ph-star-four"></i> Collect <i class="ph-fill ph-star-four"></i> Spend <i class="ph-fill ph-star-four"></i> Earn again <i class="ph-fill ph-star-four"></i></span>';
    const T = tapes.map(t => {
      const tr = $('[data-tape-track]', t); const one = t.classList.contains('tape--a') ? oneA : oneB; tr.innerHTML = one.repeat(6);
      return { t, tr, dir: +t.dataset.tape, x: 0, w: 0 };
    });
    const measure = () => T.forEach(o => { o.w = o.tr.scrollWidth / 6; });
    addEventListener('load', measure); measure();
    let lastY = scrollY, boost = 0, hover = false;
    tapes[0].addEventListener('pointerenter', () => hover = true); tapes[0].addEventListener('pointerleave', () => hover = false);
    addEventListener('scroll', () => { boost += Math.abs(scrollY - lastY) * .04; lastY = scrollY; }, { passive: true });
    const run = () => {
      if (!still) {
        const v = hover ? 0 : .6 + Math.min(boost, 14); boost *= .92;
        T.forEach(o => { o.x = (o.x + v * o.dir) % (o.w || 1); const x = o.dir > 0 ? -o.x : -(o.w - (-o.x % o.w)); o.tr.style.transform = `translateX(${o.dir > 0 ? -o.x : o.x - o.w}px)`; });
      }
      requestAnimationFrame(run);
    };
    requestAnimationFrame(run);
  }

  /* =====================================================================
     5. TICKETS: the stub tears as you follow one
     ===================================================================== */
  $$('[data-ticket]').forEach(t => {
    t.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') award(30, 'you picked a ticket', 'ticket'); });   // a passing touch swipe is not a pick
    t.addEventListener('click', e => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || still) return;
      e.preventDefault(); t.classList.add('is-tear'); setTimeout(() => { location.href = t.href; }, 420);
    });
  });

  /* =====================================================================
     6. ASK ADA
     ===================================================================== */
  const QA = [
    'Bvndle is a loyalty network. Brands reward everyday things you do with Coins, and you spend them at merchants across the network.',
    'Join, check the live offers, then do the eligible thing: a transfer, a top-up, a mission. Each offer shows exactly what counts.',
    'At participating merchants: food, pharmacies, drinks, games, gift cards and more. Browse them under "Where to spend".',
    'No. Use the web app, the iPhone or Android app, or chat with me on WhatsApp.',
    'No. That is the point. Coins from many brands land on one Bvndle Tag, and you spend them in one place.',
  ];
  const log = $('[data-ada-log]');
  if (log) {
    let busy = false;
    $$('[data-q]').forEach(b => b.addEventListener('click', () => {
      if (busy) return; busy = true; b.classList.add('is-asked');
      log.insertAdjacentHTML('beforeend', `<div class="bub bub--out">${b.textContent}</div>`);
      log.insertAdjacentHTML('beforeend', '<div class="bub bub--in bub--typing" data-typing><span></span><span></span><span></span></div>');
      $('[data-ada-status]').textContent = 'typing...'; log.scrollTop = log.scrollHeight;
      setTimeout(() => {
        $('[data-typing]', log).remove(); $('[data-ada-status]').textContent = 'online';
        log.insertAdjacentHTML('beforeend', `<div class="bub bub--in">${QA[+b.dataset.q]}</div>`); log.scrollTop = log.scrollHeight; busy = false;
        award(10, 'you asked Ada', 'ada-' + b.dataset.q);
        // slide the next unasked question into view, so people see there are more (Paul, 24 Nov)
        const row = b.parentElement, qs = $$('[data-q]', row);
        if (row.scrollWidth > row.clientWidth + 2) {
          const i = qs.indexOf(b), next = [...qs.slice(i + 1), ...qs.slice(0, i)].find(q => !q.classList.contains('is-asked'));
          if (next) row.scrollTo({ left: Math.max(0, next.offsetLeft - row.offsetLeft - 20), behavior: still ? 'auto' : 'smooth' });
        }
      }, still ? 50 : 900);
    }));
  }

  /* =====================================================================
     7. SLIDE TO START
     ===================================================================== */
  const slider = $('[data-slider]');
  if (slider) {
    const knob = $('[data-slider-knob]'), fill = $('[data-slider-fill]'), burst = $('[data-burst]');
    let sx = null, x = 0;
    const max = () => slider.clientWidth - knob.offsetWidth - 8;
    const setX = (v, anim) => { x = Math.max(0, Math.min(max(), v)); knob.style.transition = fill.style.transition = anim ? 'transform .4s var(--spring), width .4s var(--spring)' : 'none';
      knob.style.transform = `translateX(${x}px)`; fill.style.width = `${x + knob.offsetWidth + 8}px`; knob.setAttribute('aria-valuenow', Math.round(x / max() * 100)); };
    const done = () => {
      slider.classList.add('is-done'); setX(max(), true); $('.slider__label', slider).textContent = "Let's go";
      if (!still) for (let i = 0; i < 26; i++) { const c = document.createElement('i'); c.className = 'ph-fill ph-coin';
        c.style.setProperty('--dx', `${(Math.random() - .5) * 900}px`); c.style.setProperty('--dy', `${-120 - Math.random() * 420}px`); c.style.setProperty('--r', `${(Math.random() - .5) * 720}deg`);
        c.style.animationDelay = `${Math.random() * .15}s`; burst.appendChild(c); setTimeout(() => c.remove(), 1400); }
      award(100, 'you slid to start', 'slider');
      $('[data-finale-p]').textContent = `You'd have ${coins.toLocaleString('en-NG')} Coins by now. Start earning for real.`;
      setTimeout(() => chooser.showModal(), still ? 0 : 700);
    };
    knob.addEventListener('pointerdown', e => { if (slider.classList.contains('is-done')) return; sx = e.clientX - x; knob.setPointerCapture(e.pointerId); });
    knob.addEventListener('pointermove', e => { if (sx === null) return; setX(e.clientX - sx); });
    const rel = () => { if (sx === null) return; sx = null; if (x > max() * .9) done(); else setX(0, true); };
    knob.addEventListener('pointerup', rel); knob.addEventListener('pointercancel', rel);
    knob.addEventListener('keydown', e => {
      if (slider.classList.contains('is-done')) return;
      if (e.key === 'ArrowRight') { e.preventDefault(); setX(x + max() / 5, true); if (x >= max() * .9) done(); }
      if (e.key === 'ArrowLeft') { e.preventDefault(); setX(x - max() / 5, true); }
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); done(); }
    });
    chooser.addEventListener('close', () => { if (slider.classList.contains('is-done')) { slider.classList.remove('is-done'); $('.slider__label', slider).textContent = 'Slide to start earning'; setX(0, true); } });
    addEventListener('resize', () => setX(slider.classList.contains('is-done') ? max() : 0));
  }
})();

/* Gifts dropdown in the nav: click or hover opens it; Escape, a click outside or leaving closes it. */
(() => {
  document.querySelectorAll('[data-dd]').forEach(dd => {
    const btn = dd.querySelector('[data-dd-btn]'), panel = dd.querySelector('[data-dd-panel]');
    let t = 0;
    const set = open => { clearTimeout(t); btn.setAttribute('aria-expanded', open); panel.hidden = !open; };
    btn.addEventListener('click', () => set(btn.getAttribute('aria-expanded') !== 'true'));
    if (matchMedia('(hover: hover)').matches) {
      dd.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') set(true); });
      dd.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') t = setTimeout(() => set(false), 180); });
    }
    dd.addEventListener('keydown', e => { if (e.key === 'Escape') { set(false); btn.focus(); } });
    dd.addEventListener('focusout', e => { if (!dd.contains(e.relatedTarget)) set(false); });
    document.addEventListener('click', e => { if (!dd.contains(e.target)) set(false); });
  });
})();
