/* Careers: job descriptions in a dialog, Apply links preselect the role, CV upload checks (demo only: nothing is sent). */
(() => {
  const { $, $$, still } = window.BV;
  const form = $('[data-cr-form]'), role = $('[data-cr-role]'), head = $('[data-cr-form-h]');

  // Job descriptions
  $$('[data-jd-open]').forEach(b => b.addEventListener('click', () => { const d = document.getElementById(b.dataset.jdOpen); d.showModal(); d._from = b; }));
  $$('.cr-jd').forEach(d => {
    d.addEventListener('click', e => { if (e.target === d) d.close(); });
    $$('[data-jd-close]', d).forEach(c => c.addEventListener('click', () => d.close()));
    d.addEventListener('close', () => { if (d._from && !d._applying) d._from.focus(); d._applying = false; });
  });

  // Apply links: pick the role, then land on the form
  $$('[data-apply]').forEach(a => a.addEventListener('click', e => {
    e.preventDefault();
    const d = a.closest('dialog'); if (d) { d._applying = true; d.close(); }
    role.value = a.dataset.apply; role.setAttribute('aria-invalid', 'false');
    $('#apply').scrollIntoView({ behavior: still ? 'auto' : 'smooth', block: 'start' });
    history.replaceState(null, '', '#apply');
    setTimeout(() => head.focus({ preventScroll: true }), still ? 0 : 600);
  }));

  // CV upload: PDF or Word, up to 5 MB
  const cv = $('[data-cr-cv]'), drop = $('[data-cr-drop]'), cvT = $('[data-cr-cv-t]');
  const OK = /\.(pdf|docx?)$/i, MAX = 5 * 1024 * 1024;
  const cvProblem = () => { const f = cv.files[0]; if (!f) return 'Please upload your CV.'; if (!OK.test(f.name)) return 'Your CV must be a PDF or Word file.'; if (f.size > MAX) return 'Your CV must be 5 MB or smaller.'; return ''; };
  const showCv = () => {
    const f = cv.files[0], p = f ? cvProblem() : '';
    drop.classList.toggle('is-set', !!f && !p); drop.classList.toggle('is-bad', !!p);
    cvT.innerHTML = f ? `<b>${f.name.replace(/[<>&]/g, '')}</b> (${(f.size / 1048576).toFixed(1)} MB)${p ? ` · ${p}` : ''}` : '<b>Choose a file</b> or drop it here';
    cv.setCustomValidity(p);
  };
  cv.addEventListener('change', showCv);
  ['dragenter', 'dragover'].forEach(t => drop.addEventListener(t, () => drop.classList.add('is-over')));
  ['dragleave', 'drop'].forEach(t => drop.addEventListener(t, () => drop.classList.remove('is-over')));

  // Submit (demo)
  const err = $('[data-cr-err]'), done = $('[data-cr-done]');
  form.addEventListener('submit', e => {
    e.preventDefault();
    cv.setCustomValidity(cvProblem());
    const fields = $$('input, select, textarea', form);
    const bad = fields.filter(f => !f.checkValidity());
    fields.forEach(f => f.setAttribute('aria-invalid', !f.checkValidity()));
    drop.classList.toggle('is-bad', !cv.checkValidity());
    if (bad.length) { err.textContent = bad.includes(cv) && bad.length === 1 ? cvProblem() : `Please check ${bad.length === 1 ? 'one field' : bad.length + ' fields'}.`; bad[0].focus(); return; }
    err.textContent = ''; done.hidden = false; done.focus();
  });
  form.addEventListener('input', e => { if (e.target.getAttribute('aria-invalid') === 'true' && e.target.checkValidity()) e.target.setAttribute('aria-invalid', 'false'); });
})();
