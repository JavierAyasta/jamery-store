/* Mejoras visuales: contador de resultados, botón subir y altura del encabezado */
(function () {
  'use strict';
  const grid = document.getElementById('productGrid');
  const count = document.getElementById('resultCount');
  const top = document.getElementById('toTop');
  const header = document.querySelector('.site-header');

  const update = () => {
    const n = grid.querySelectorAll('.product').length;
    count.textContent = n ? `${n} ${n === 1 ? 'producto' : 'productos'}` : '';
  };
  new MutationObserver(update).observe(grid, { childList: true });
  update();

  const measure = () => document.documentElement.style.setProperty('--hh', header.offsetHeight + 'px');
  window.addEventListener('resize', measure);
  measure();

  window.addEventListener('scroll', () => top.classList.toggle('hidden', window.scrollY < 600), { passive: true });
  top.addEventListener('click', () => window.scrollTo({ top: 0 }));

  document.getElementById('year').textContent = new Date().getFullYear();
})();

/* Portada: se muestra una vez por sesión */
(function () {
  'use strict';
  const cover = document.getElementById('cover');
  if (!cover) return;
  const rest = [...document.querySelectorAll('body > header, body > main, body > footer, body > a')];
  const btn = document.getElementById('enterStore');
  rest.forEach(el => { el.inert = true; });
  document.body.classList.add('modal-open');
  btn.focus();
  btn.addEventListener('click', () => {
    try { sessionStorage.setItem('jamery_cover', '1'); } catch (_) {}
    cover.classList.add('open');
    rest.forEach(el => { el.inert = false; });
    document.body.classList.remove('modal-open');
    setTimeout(() => cover.remove(), 950);
  });
})();

/* Categorías con la foto de su primer producto */
(function () {
  'use strict';
  const box = document.getElementById('categoryFilters');
  let products;

  const decorate = () => box.querySelectorAll('.chip:not(.has-photo)').forEach(chip => {
    const slug = chip.dataset.cat;
    const p = products.find(x => (!slug || x.category === slug) && x.images && x.images[0]);
    if (!p) return;
    const img = new Image();
    img.src = p.images[0];
    img.alt = '';
    chip.prepend(img);
    chip.classList.add('has-photo');
  });

  new MutationObserver(async () => {
    if (!products) {
      const all = await window.JameryDB.getAll('products');
      products = all.filter(p => p.active !== false)
        .sort((a, b) => (Number(a.order) || 9999) - (Number(b.order) || 9999));
    }
    decorate();
  }).observe(box, { childList: true });
})();

/* Aviso de últimas unidades (3 o menos) */
(function () {
  'use strict';
  const grid = document.getElementById('productGrid');
  let stock;
  new MutationObserver(async () => {
    if (!stock) {
      const all = await window.JameryDB.getAll('products');
      stock = new Map(all.filter(p => !p.soldOut).map(p => [String(p.id), p.variants?.length && p.variants.every(v => Number.isInteger(v.stock)) ? p.variants.reduce((n, v) => n + v.stock, 0) : Number(p.stock) || 0]));
    }
    grid.querySelectorAll('.product:not(.soldout)').forEach(card => {
      const n = stock.get(card.querySelector('[data-view]').dataset.view);
      if (!(n > 0 && n <= 3) || card.querySelector('.badge.low')) return;
      const media = card.querySelector('.product-media');
      let box = media.querySelector('.product-badges');
      if (!box) {
        box = document.createElement('div');
        box.className = 'product-badges';
        media.append(box);
      }
      const badge = document.createElement('span');
      badge.className = 'badge low';
      badge.textContent = n === 1 ? 'Última unidad' : `Últimas ${n} unidades`;
      box.append(badge);
    });
  }).observe(grid, { childList: true });
})();

/* Instalar como app */
(function () {
  'use strict';
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
  const btn = document.getElementById('installBtn');
  let prompt;
  window.addEventListener('beforeinstallprompt', e => {
    e.preventDefault();
    prompt = e;
    btn.classList.remove('hidden');
  });
  btn.addEventListener('click', async () => {
    btn.classList.add('hidden');
    await prompt.prompt();
  });
  window.addEventListener('appinstalled', () => btn.classList.add('hidden'));
})();

/* La frase del admin también va en la portada y en el pie */
(function () {
  'use strict';
  const source = document.getElementById('welcomeText');
  new MutationObserver(() => {
    ['coverText', 'footerText'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.textContent = source.textContent;
    });
  }).observe(source, { childList: true });
})();

/* Pausa el video al cerrar el detalle */
(function () {
  'use strict';
  const modal = document.getElementById('detailModal');
  new MutationObserver(() => {
    if (modal.classList.contains('hidden')) modal.querySelectorAll('video').forEach(v => v.pause());
  }).observe(modal, { attributes: true, attributeFilter: ['class'] });
})();

/* Alterna entre fotos y video en el mismo marco */
(function () {
  'use strict';
  const box = document.getElementById('detailContent');
  function showVideo(on) {
    const video = box.querySelector('.detail-video');
    if (!video) return;
    video.classList.toggle('hidden', !on);
    box.querySelector('#detailImageWrap').classList.toggle('hidden', on);
    box.querySelector('.zoom-controls').classList.toggle('hidden', on);
    box.querySelector('[data-video-thumb]').classList.toggle('active', on);
    if (on) box.querySelectorAll('[data-thumb]').forEach(b => b.classList.remove('active'));
    else video.pause();
  }
  box.addEventListener('click', e => {
    if (e.target.closest('[data-video-thumb]')) showVideo(true);
    else if (e.target.closest('[data-thumb]')) showVideo(false);
  });
  box.addEventListener('change', e => { if (e.target.matches('select')) showVideo(false); });
})();
