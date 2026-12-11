/* 404: flip the Coin, it lands on a direction. Uses window.BV. */
(() => {
  const { $, $$, still, award } = window.BV;
  const coin = $('[data-coin]');
  if (!coin) return;
  const inner = $('[data-coin-in]'), says = $('[data-says]'), pick = $('[data-pick]'), opts = $$('[data-opt]');
  const ICONS = ['ph-sparkle', 'ph-storefront', 'ph-gift', 'ph-lifebuoy'];
  let turn = 0, last = -1, busy = false;

  coin.addEventListener('click', () => {
    if (busy) return; busy = !still;
    let k; do { k = Math.floor(Math.random() * opts.length); } while (k === last && opts.length > 1); last = k;
    const o = opts[k];
    // the face that will show after this flip carries the answer
    turn += still ? 180 : 180 * (5 + Math.floor(Math.random() * 2) * 2);
    const showing = (turn / 180) % 2 === 1 ? 1 : 0;
    const face = $(`[data-face="${showing}"]`, coin);
    face.innerHTML = `<i class="ph ${ICONS[k]}"></i>`;
    coin.classList.add('is-flip'); inner.style.setProperty('--turn', `${turn}deg`);
    const land = () => {
      busy = false; coin.classList.remove('is-flip');
      if (!still) { coin.classList.remove('is-land'); void coin.offsetWidth; coin.classList.add('is-land'); }
      says.innerHTML = `The Coin says: <b>${o.textContent}</b>`;
      pick.href = o.getAttribute('href'); pick.textContent = `Go to ${o.textContent}`; pick.hidden = false;
      opts.forEach(a => a.classList.toggle('is-picked', a === o));
      award(20, 'you flipped the lost Coin', 'e4-flip');
    };
    if (still) land(); else setTimeout(land, 1300);
  });
})();
