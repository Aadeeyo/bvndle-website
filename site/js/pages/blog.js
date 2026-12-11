/* Blog: the toys. Uses window.BV from v4.js. */
(() => {
  const { $, $$, still, award } = window.BV;

  /* ---------- 2. The front page unfolds when it comes into view ---------- */
  const paper = $('[data-paper]');
  if (paper && !still && 'IntersectionObserver' in window) {
    const r = paper.getBoundingClientRect();
    if (r.top > innerHeight * .8) {   // only fold it if it starts below the fold
      paper.classList.add('is-folded');
      new IntersectionObserver((es, o) => { if (es[0].isIntersecting) { paper.classList.remove('is-folded'); o.disconnect(); } }, { threshold: 0, rootMargin: '0px 0px -30% 0px' }).observe(paper);
    }
  }

  /* ---------- 1 + 2. Section tabs: the front page re-lays itself ---------- */
  const grid = $('[data-bl-grid]');
  if (grid) {
    const arts = $$('.art', grid), tabs = $$('[data-bl-f]'), status = $('[data-bl-status]');
    const NAMES = { all: 'All sections', members: 'For members', merchants: 'For merchants', business: 'For banks and brands' };
    const lay = (f) => {
      const vis = arts.filter(a => f === 'all' || a.dataset.cat === f);
      const before = new Map(arts.map(a => [a, a.getBoundingClientRect()]));
      arts.forEach(a => { a.hidden = !vis.includes(a); a.classList.remove('is-lead', 'is-solo', 'is-top', 'is-in'); });
      vis[0].classList.add('is-lead'); if (vis.length === 1) vis[0].classList.add('is-solo'); if (vis[1]) vis[1].classList.add('is-top');
      if (still) return;
      vis.forEach(a => {   // FLIP: slide each story from where it was
        const b = before.get(a), n = a.getBoundingClientRect();
        if (!b.width) { a.classList.add('is-in'); return; }
        const dx = b.left - n.left, dy = b.top - n.top;
        if (Math.abs(dx) + Math.abs(dy) < 2) return;
        a.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], { duration: 550, easing: 'cubic-bezier(.22, 1, .36, 1)' });
      });
    };
    tabs.forEach(t => t.addEventListener('click', () => {
      const f = t.dataset.blF;
      tabs.forEach(x => { x.classList.toggle('is-on', x === t); x.setAttribute('aria-pressed', x === t); });
      lay(f);
      const n = arts.filter(a => !a.hidden).length;
      status.textContent = `${n} guide${n === 1 ? '' : 's'} · ${NAMES[f]}`;
      if (paper) paper.classList.remove('is-folded');
      if (f !== 'all') award(15, 'you picked a section', 'bl-tab');
    }));
    const first = arts.find(a => !a.classList.contains('is-lead')); if (first) first.classList.add('is-top');
  }

  /* ---------- 3. The proof: your question, set as a headline ---------- */
  const q = $('[data-bl-q]'), proof = $('[data-bl-proof]');
  if (q && proof) {
    const EMPTY = 'Your question, set in type.';
    const set = () => {
      const v = q.value.trim(); proof.textContent = v || EMPTY; proof.classList.toggle('is-empty', !v);
      if (v.length > 8) award(20, 'you set a headline', 'bl-proof');
    };
    q.addEventListener('input', set); set();
  }
})();
