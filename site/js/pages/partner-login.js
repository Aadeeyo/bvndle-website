/* Partner login: the shutter rolls up as you log in, the dashboard preview has tabs. Nothing is sent. Uses window.BV. */
(() => {
  const { $, $$, still, award } = window.BV;

  /* ---------- dashboard preview tabs ---------- */
  const tabs = $$('[data-dtab]'), panels = $$('[data-dpanel]');
  const show = (k, focus) => {
    tabs.forEach((t, i) => { t.setAttribute('aria-selected', i === k); t.tabIndex = i === k ? 0 : -1; });
    panels.forEach((p, i) => { p.hidden = i !== k; p.classList.remove('is-in'); });
    if (!still) { void panels[k].offsetWidth; panels[k].classList.add('is-in'); }
    if (focus) tabs[k].focus();
  };
  tabs.forEach((t, i) => {
    t.addEventListener('click', () => { show(i); award(10, 'you looked around the dashboard', 'pl-tab'); });
    t.addEventListener('keydown', e => {
      const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
      if (e.key === 'Home') { e.preventDefault(); show(0, true); }
      if (e.key === 'End') { e.preventDefault(); show(tabs.length - 1, true); }
      if (d) { e.preventDefault(); show((i + d + tabs.length) % tabs.length, true); }
    });
  });
  const add = $('[data-add]');
  if (add) add.addEventListener('click', () => { add.innerHTML = '<i class="ph ph-check" aria-hidden="true"></i>The real dashboard starts a new offer here'; });

  /* ---------- the shutter ---------- */
  const shutter = $('[data-shutter]'), dash = $('[data-dash]'), peek = $('[data-peek]');
  const dashInner = [$('.pl-dash__tabs', dash), $('.pl-dash__panels', dash)];
  let forced = false;
  const setOpen = v => {
    const level = forced ? 1 : Math.min(1, v); shutter.style.setProperty('--open', level);
    const up = level >= .99; shutter.classList.toggle('is-up', up);
    dashInner.forEach(el => { el.inert = !up; });
    // the sign rides up with the shutter and leaves the window at about 40%: past that it must not take focus while unseen
    const gone = level >= .4; peek.tabIndex = gone ? -1 : 0; peek.setAttribute('aria-hidden', gone);
  };
  peek.addEventListener('click', () => { forced = true; setOpen(1); tabs[0].focus(); award(10, 'you peeked inside', 'pl-peek'); });

  /* ---------- the form ---------- */
  const form = $('[data-pl-form]'), email = $('#l-email'), pass = $('#l-pass'), ok = $('[data-ok]');
  const okEmail = v => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim());
  const rules = {
    'l-email': v => !v.trim() ? 'Enter your work email.' : okEmail(v) ? '' : 'That email looks incomplete. Check the @ and the domain.',
    'l-pass': v => v ? '' : 'Enter your password.',
  };
  const check = id => { const el = $('#' + id), m = rules[id](el.value); $(`[data-err-for="${id}"]`).textContent = m; el.setAttribute('aria-invalid', m ? 'true' : 'false'); return !m; };
  // the shutter lifts a little with every keystroke, and most of the way once both fields look right
  const progress = () => (okEmail(email.value) && pass.value.length >= 6) ? setOpen(1) : setOpen(.22 + (okEmail(email.value) ? .36 : Math.min(.2, email.value.length / 40)) + (pass.value ? Math.min(.4, .12 + pass.value.length * .04) : 0));
  [email, pass].forEach(el => {
    el.addEventListener('input', () => { progress(); if (el.getAttribute('aria-invalid') === 'true') check(el.id); });
    el.addEventListener('blur', () => { if (el.value) check(el.id); });
  });

  const eye = $('[data-eye]');
  eye.addEventListener('click', () => {
    const on = pass.type === 'password'; pass.type = on ? 'text' : 'password';
    eye.setAttribute('aria-pressed', on); eye.setAttribute('aria-label', on ? 'Hide password' : 'Show password');
    $('i', eye).className = `ph ${on ? 'ph-eye-slash' : 'ph-eye'}`;
  });
  const caps = $('[data-caps]');
  pass.addEventListener('keyup', e => { if (e.getModifierState) caps.textContent = e.getModifierState('CapsLock') ? 'Caps Lock is on.' : ''; });

  form.addEventListener('submit', e => {
    e.preventDefault();   // TODO: hand off to the real partner auth URL
    const bad = ['l-email', 'l-pass'].filter(id => !check(id));
    if (bad.length) { $('#' + bad[0]).focus(); return; }
    forced = true; setOpen(1);
    form.hidden = true; ok.hidden = false; ok.focus({ preventScroll: true });
    const card = $('.pl-card'); if (card.getBoundingClientRect().top < 90) card.scrollIntoView({ block: 'start', behavior: 'instant' });   // keep the card's heading clear of the fixed nav
    award(30, 'you opened up shop', 'pl-login');
  });
  $('[data-back]').addEventListener('click', () => { ok.hidden = true; form.hidden = false; pass.value = ''; email.focus(); });

  show(0); setOpen(.22);
})();
