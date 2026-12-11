/* Contact: stamps route the letter, the form validates locally and "seals" the envelope. Nothing is sent. Uses window.BV. */
(() => {
  const { $, $$, still, award } = window.BV;
  const form = $('[data-ct-form]');
  if (!form) return;

  const ROUTE = {
    support: ['Member support', 'Goes to member support. For faster help, chat with Ada on WhatsApp.'],
    merchant: ['Partnerships team', 'Goes to the partnerships team. To apply straight away, use the merchant sign-up.'],
    enterprise: ['Enterprise team', "Goes to the enterprise team. They'll suggest a time for a discovery call."],
    'corporate-gifting': ['Gifting team', 'Goes to the gifting team. Tell us the occasion, team size and timing.'],
    press: ['Communications team', 'Goes to the communications team.'],
  };
  const radios = $$('input[name="topic"]', form), to = $('[data-to]'), routed = $('[data-routed]'), pin = $('[data-pin]');
  const desk = $('[data-desk]'), letter = $('[data-letter]'), envTo = $('[data-env-to]'), envStamp = $('[data-env-stamp]'), ok = $('[data-ok]'), okTeam = $('[data-ok-team]');

  const pick = (quiet) => {
    const r = radios.find(x => x.checked) || radios[0], [team, line] = ROUTE[r.value];
    const lab = r.closest('.ct-stamp'), cs = lab.style, icon = $('i', lab).className;
    to.textContent = team; routed.textContent = line; envTo.textContent = team.toUpperCase(); okTeam.textContent = team.toLowerCase();
    [pin, envStamp].forEach(p => { p.style.setProperty('--pc', cs.getPropertyValue('--c')); p.style.setProperty('--pt', cs.getPropertyValue('--t') || 'var(--ink)'); $('i', p).className = icon; });
    if (!quiet && !still) {
      [to, pin].forEach(el => { el.classList.remove('is-new', 'is-stuck'); void el.offsetWidth; });
      to.classList.add('is-new'); pin.classList.add('is-stuck');
    }
    if (!quiet) award(10, 'you picked a stamp', 'ct-stamp');
  };
  radios.forEach(r => r.addEventListener('change', () => pick()));
  // links like /contact/?topic=merchant pre-pick a stamp (unknown topics, e.g. privacy, go to member support)
  // TODO: confirm where privacy requests should be routed
  const q = new URLSearchParams(location.search).get('topic');
  const pre = radios.find(r => r.value === q); if (pre) pre.checked = true;
  pick(true);

  /* ---------- validation ---------- */
  const fields = {
    'c-name': v => v.trim() ? '' : 'Please add your name.',
    'c-email': v => !v.trim() ? 'Please add your email so we can reply.' : /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim()) ? '' : 'That email looks incomplete. Check it has an @ and a domain.',
    'c-msg': v => v.trim().length >= 10 ? '' : v.trim() ? 'A little more detail, please (10 characters or more).' : 'Tell us what you need.',
  };
  let tried = false;
  const check = (id, shake) => {
    const el = $('#' + id), msg = fields[id](el.value), err = $(`[data-err-for="${id}"]`);
    err.textContent = msg; el.setAttribute('aria-invalid', msg ? 'true' : 'false');
    if (msg && shake && !still) { const f = el.closest('.ct-field'); f.classList.remove('is-shake'); void f.offsetWidth; f.classList.add('is-shake'); }
    return !msg;
  };
  Object.keys(fields).forEach(id => {
    const el = $('#' + id);
    el.addEventListener('blur', () => { if (tried || el.value) check(id); });
    el.addEventListener('input', () => { if (el.getAttribute('aria-invalid') === 'true') check(id); });
  });
  const msg = $('#c-msg'), n = $('[data-n]');
  msg.addEventListener('input', () => { n.textContent = `${msg.value.length} / 2000`; });

  form.addEventListener('submit', e => {
    e.preventDefault();   // TODO: post to the real endpoint once routing is live
    tried = true;
    const bad = Object.keys(fields).filter(id => !check(id, true));
    if (bad.length) { $('#' + bad[0]).focus(); return; }
    seal();
  });

  const seal = () => {
    // the desk top goes just under the nav so the envelope (and then the thank-you card) is in view, not hidden behind the nav
    const toDesk = smooth => desk.scrollIntoView({ block: 'start', behavior: smooth ? 'smooth' : 'instant' });
    const show = () => { desk.classList.add('is-done'); ok.hidden = false; ok.focus({ preventScroll: true }); toDesk(false); award(40, 'you sealed a letter', 'ct-seal'); };
    letter.inert = true;   // no second submit while the letter is folding away
    if (still) { desk.classList.add('is-s1'); show(); return; }
    toDesk(true);
    const steps = [['is-s1', 0], ['is-s2', 650], ['is-s3', 1150], ['is-s4', 1900]];
    steps.forEach(([c, t]) => setTimeout(() => desk.classList.add(c), t));
    setTimeout(show, 2500);
  };
  $('[data-again]').addEventListener('click', () => {
    form.reset(); tried = false; n.textContent = '0 / 2000';
    if (pre) pre.checked = true;
    Object.keys(fields).forEach(id => { $('#' + id).removeAttribute('aria-invalid'); $(`[data-err-for="${id}"]`).textContent = ''; });
    ok.hidden = true; letter.inert = false; desk.classList.remove('is-s1', 'is-s2', 'is-s3', 'is-s4', 'is-done'); pick(true);
    $('#c-name').focus();
  });

  /* ---------- postcards swing when they come into view ---------- */
  const cards = $$('.ct-card');
  if (cards.length && !still) {
    new IntersectionObserver((es, o) => es.forEach(en => { if (en.isIntersecting) { en.target.classList.add('is-swing'); o.unobserve(en.target); } }), { threshold: .5 }).observe(cards[0]);
    cards.slice(1).forEach(c => new IntersectionObserver((es, o) => es.forEach(en => { if (en.isIntersecting) { setTimeout(() => en.target.classList.add('is-swing'), 150); o.unobserve(en.target); } }), { threshold: .5 }).observe(c));
  }
  cards.forEach(c => c.addEventListener('pointerenter', () => award(5, 'you nudged a postcard', 'ct-card')));
})();
