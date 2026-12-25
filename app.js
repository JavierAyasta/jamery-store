/* Jamery Store - Catálogo público (sin probadores; con filtros, favoritos, recientes y relacionados) */
(function () {
  'use strict';
  const $ = s => document.querySelector(s);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

  let settings, products = [], categories = [], cart = [], category = '', lastFocus;
  let favs = new Set();
  let recent = [];
  const quick = { available: false, new: false, offer: false, favs: false };

  const money = n => `${settings.currency || '$'} ${Number(n || 0).toFixed(2)}`;
  const onSale = p => p.inOffer && p.offerPrice > 0 && p.offerPrice < p.price;
  const price = p => Number(onSale(p) ? p.offerPrice : p.price);
  const image = p => (p.images && p.images[0]) || 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="4" height="5"/>');
  const byId = id => products.find(p => p.id === id);
  const priceHtml = p => `<p class="price">${money(price(p))}${onSale(p) ? `<del>${money(p.price)}</del>` : ''}</p>`;
  const catName = slug => (categories.find(c => c.slug === slug)?.name) || slug;

  const isNew = p => {
    if (!p || p.active === false) return false;
    const days = Number(settings?.newDays ?? 14);
    if (!(days > 0) || !p.createdAt) return false;
    const created = new Date(p.createdAt).getTime();
    if (!isFinite(created)) return false;
    return (Date.now() - created) / 86400000 <= days;
  };

  const isSoldOut = p => {
    if (!p) return true;
    if (p.soldOut === true) return true;
    const total = variantTotal(p);
    if (total !== null) return total <= 0;
    if (p.stockControl && Number(p.stock) <= 0) return true;
    return false;
  };

  const left = p => {
    if (!p || isSoldOut(p)) return 0;
    const total = variantTotal(p);
    if (total !== null) return total;
    if (p.stockControl) return Math.max(0, Number(p.stock) || 0);
    if (Number(p.stock) > 0) return Number(p.stock);
    return Infinity;
  };

  const inCart = id => cart.reduce((n, i) => n + (i.id === id ? i.qty : 0), 0);
  // Suma por modelo (solo si todos tienen cantidad)
  const variantTotal = p => p.variants?.length && p.variants.every(v => Number.isInteger(v.stock))
    ? p.variants.reduce((n, v) => n + v.stock, 0) : null;
  const variantLeft = (p, name) => {
    const v = p.variants?.find(x => x.name === name);
    return v && Number.isInteger(v.stock) ? v.stock : Infinity;
  };
  const inCartVariant = (id, name) => cart.reduce((n, i) => n + (i.id === id && i.color === name ? i.qty : 0), 0);
  const clamp = (v, min, max) => Math.max(min, Math.min(max, v));

  /* ---------- Descripción con formato seguro ---------- */
  function formatDescription(text) {
    if (!text) return '';
    let s = esc(text);
    s = s.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
    s = s.replace(/(^|[\s(])_(.+?)_(?=[\s.,;:!?)]|$)/g, '$1<em>$2</em>');
    s = s.replace(/(^|[\s(])\*(?!\*)(.+?)\*(?=[\s.,;:!?)]|$)/g, '$1<em>$2</em>');
    const lines = s.split(/\r?\n/);
    const html = lines.map(line => {
      const t = line.trim();
      if (!t) return '<br>';
      if (/^[•\-\*]\s+/.test(t)) {
        return `<div class="desc-li">${t.replace(/^[•\-\*]\s+/, '• ')}</div>`;
      }
      return `<div>${t}</div>`;
    }).join('');
    return `<div class="product-description">${html}</div>`;
  }

  /* ---------- Iconos SVG redes sociales ---------- */
  function socialIcon(platform) {
    const p = String(platform || '').toLowerCase();
    const common = 'viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"';
    if (p === 'instagram') return `<svg ${common}><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r="1" fill="currentColor"/></svg>`;
    if (p === 'facebook') return `<svg ${common}><path d="M14 8h3V4h-3a4 4 0 0 0-4 4v2H7v4h3v6h4v-6h3l1-4h-4V8a1 1 0 0 1 1-1z"/></svg>`;
    if (p === 'tiktok') return `<svg ${common}><path d="M14 4v10a4 4 0 1 1-4-4"/><path d="M14 4c1 2 3 3 5 3"/></svg>`;
    if (p === 'whatsapp') return `<svg ${common}><path d="M20 11.5a8 8 0 0 1-11.8 7L4 20l1.4-4A8 8 0 1 1 20 11.5z"/><path d="M9 9.5c0 3 2.5 5.5 5.5 5.5"/></svg>`;
    if (p === 'youtube') return `<svg ${common}><rect x="3" y="6" width="18" height="12" rx="4"/><path d="M10 9l5 3-5 3V9z" fill="currentColor" stroke="none"/></svg>`;
    if (p === 'x' || p === 'twitter') return `<svg ${common}><path d="M4 4l16 16M20 4L4 20"/></svg>`;
    if (p === 'pinterest') return `<svg ${common}><circle cx="12" cy="12" r="9"/><path d="M10 18l1.5-5M9.5 11c0-2 1.5-3.5 3.5-3.5 1.8 0 3 1 3 2.7 0 2-1.2 3.3-2.8 3.3-1 0-1.7-.5-1.8-1.2"/></svg>`;
    if (p === 'telegram') return `<svg ${common}><path d="M21 4L3 11l6 2 2 6 4-5 5 2L21 4z"/></svg>`;
    return `<svg ${common}><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/></svg>`;
  }

  function platformLabel(platform) {
    const map = {
      instagram: 'Instagram', facebook: 'Facebook', tiktok: 'TikTok',
      whatsapp: 'WhatsApp', youtube: 'YouTube', x: 'X / Twitter',
      pinterest: 'Pinterest', telegram: 'Telegram'
    };
    return map[String(platform || '').toLowerCase()] || platform || 'Red social';
  }

  /* ---------- Favoritos y recientes ---------- */
  function loadFavs() {
    try {
      const arr = JSON.parse(localStorage.getItem('jamery_favs') || '[]');
      favs = new Set(Array.isArray(arr) ? arr : []);
    } catch (_) { favs = new Set(); }
  }
  function saveFavs() {
    try { localStorage.setItem('jamery_favs', JSON.stringify([...favs])); } catch (_) {}
    updateFavCount();
    renderChips();
    renderQuickFilters();
    renderGrid();
  }
  function toggleFav(id) {
    if (favs.has(id)) favs.delete(id); else favs.add(id);
    saveFavs();
    JameryUI.toast(favs.has(id) ? 'Agregado a favoritos ❤️' : 'Quitado de favoritos');
    // refrescar corazón en detalle si está abierto
    const favDetail = $('#detailFavBtn');
    if (favDetail && favDetail.dataset.id === id) {
      favDetail.classList.toggle('active', favs.has(id));
      favDetail.textContent = favs.has(id) ? '♥' : '♡';
    }
  }
  function updateFavCount() {
    const el = $('#favCount');
    if (el) el.textContent = String(favs.size);
  }

  function loadRecent() {
    try {
      const arr = JSON.parse(localStorage.getItem('jamery_recent') || '[]');
      recent = Array.isArray(arr) ? arr.filter(id => byId(id)) : [];
    } catch (_) { recent = []; }
  }
  function pushRecent(id) {
    if (!id) return;
    recent = [id, ...recent.filter(x => x !== id)].slice(0, 8);
    try { localStorage.setItem('jamery_recent', JSON.stringify(recent)); } catch (_) {}
    renderRecent();
  }
  function renderRecent() {
    const sec = $('#recentSection');
    const list = $('#recentList');
    if (!sec || !list) return;
    const items = recent.map(byId).filter(Boolean);
    sec.classList.toggle('hidden', items.length < 2);
    list.innerHTML = items.map(p => `
      <button type="button" class="recent-card" data-view="${esc(p.id)}">
        <img src="${esc(image(p))}" alt="${esc(p.name)}">
        <span>${esc(p.name)}</span>
        <small>${money(price(p))}</small>
      </button>`).join('');
  }

  function toast(msg) { JameryUI.toast(msg); }

  function openModal(id) {
    lastFocus = document.activeElement;
    $(id).classList.remove('hidden'); document.body.classList.add('modal-open');
    $(id + ' .close')?.focus();
  }
  function closeModals() {
    document.querySelectorAll('.modal').forEach(m => m.classList.add('hidden'));
    document.body.classList.remove('modal-open');
    lastFocus?.focus();
    if (location.hash) history.replaceState(null, '', location.pathname + location.search);
  }

  /* ---------- Filtros ---------- */
  function renderChips() {
    const list = [{ slug: '', name: 'Todo' }, ...categories.filter(c => c.active !== false)
      .sort((a, b) => (Number(a.order) || 9999) - (Number(b.order) || 9999) || a.name.localeCompare(b.name))];
    $('#categoryFilters').innerHTML = list.map(c =>
      `<button type="button" class="chip ${c.slug === category ? 'active' : ''}" aria-pressed="${c.slug === category}" data-cat="${esc(c.slug)}">${esc(c.name)}</button>`
    ).join('');
  }

  function renderQuickFilters() {
    const wrap = $('#quickFilters');
    if (!wrap) return;
    wrap.querySelectorAll('[data-quick]').forEach(btn => {
      const k = btn.dataset.quick;
      btn.classList.toggle('active', !!quick[k]);
      btn.setAttribute('aria-pressed', quick[k] ? 'true' : 'false');
      if (k === 'favs') btn.textContent = `❤️ Favoritos (${favs.size})`;
    });
  }

  function renderGrid() {
    const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const q = norm($('#searchInput').value.trim());
    const recentSort = (a, b) => String(b.createdAt).localeCompare(String(a.createdAt));
    const orderSort = (a, b) => (Number(a.order) || 9999) - (Number(b.order) || 9999) || recentSort(a, b);
    const sorts = {
      order: orderSort,
      recent: recentSort,
      name: (a, b) => a.name.localeCompare(b.name),
      'price-asc': (a, b) => price(a) - price(b),
      'price-desc': (a, b) => price(b) - price(a),
      offer: (a, b) => onSale(b) - onSale(a) || orderSort(a, b)
    };

    let list = products.filter(p => {
      if (category && p.category !== category) return false;
      if (quick.available && isSoldOut(p)) return false;
      if (quick.new && !isNew(p)) return false;
      if (quick.offer && !onSale(p)) return false;
      if (quick.favs && !favs.has(p.id)) return false;
      if (q && !norm(`${p.name} ${p.description} ${catName(p.category)}`).includes(q)) return false;
      return true;
    }).sort(sorts[$('#sortSelect').value] || orderSort);

    $('#productGrid').innerHTML = list.map(p => {
      const soldOut = isSoldOut(p);
      const newBadge = isNew(p) && !soldOut;
      const discount = onSale(p) && !soldOut ? Math.round((1 - p.offerPrice / p.price) * 100) : 0;
      const isFav = favs.has(p.id);
      const badges = [];
      if (soldOut) badges.push('<span class="badge soldout">Agotado</span>');
      if (newBadge) badges.push('<span class="badge new">Nuevo ingreso</span>');

      return `<article class="product ${soldOut ? 'soldout' : ''}">
        <div class="product-media">
          <button type="button" class="product-photo" data-view="${esc(p.id)}" aria-label="Ver ${esc(p.name)}">
            <img src="${esc(image(p))}" alt="" loading="lazy">
            ${discount > 0 ? `<span class="badge offer">-${discount}%</span>` : ''}
          </button>
          ${badges.length ? `<div class="product-badges">${badges.join('')}</div>` : ''}
          <button type="button" class="fav-btn ${isFav ? 'active' : ''}" data-fav="${esc(p.id)}" aria-label="${isFav ? 'Quitar de favoritos' : 'Agregar a favoritos'}" aria-pressed="${isFav}">${isFav ? '♥' : '♡'}</button>
        </div>
        <h3>${esc(p.name)}</h3>
        ${priceHtml(p)}
        ${soldOut ? '<p class="muted small">Agotado</p>' : ''}
        <button type="button" class="btn btn-secondary" data-view="${esc(p.id)}">Ver producto</button>
      </article>`;
    }).join('') || '<p class="empty">No encontramos productos con esos filtros.</p>';
  }

  /* ---------- Variantes color / modelo ---------- */
  function getVariants(p) {
    if (Array.isArray(p.variants) && p.variants.length) {
      return p.variants.map((v, i) => {
        const name = typeof v === 'string' ? v : (v && v.name) || '';
        const raw = v && v.imageIndex;
        const imageIndex = (raw != null && Number.isInteger(Number(raw))) ? Number(raw) : i;
        return { name, color: v && v.color, imageIndex, stock: v && v.stock };
      }).filter(v => v.name);
    }
    if (Array.isArray(p.colors) && p.colors.length) {
      return p.colors.map((name, i) => ({ name, imageIndex: i }));
    }
    if (Array.isArray(p.shades) && p.shades.length) {
      return p.shades.map((s, i) => ({ name: s.name, color: s.color, imageIndex: i }));
    }
    return [];
  }
  function variantLabel(p) {
    return (p.variantType === 'modelo' || p.variantType === 'model') ? 'Modelo' : 'Color';
  }
  function variantSelectHtml(p) {
    const list = getVariants(p);
    if (!list.length) return '';
    return `<label>${variantLabel(p)}<select id="optVariant">${list.map((v, i) => `<option value="${i}" ${v.stock === 0 ? 'disabled' : ''} ${i === list.findIndex(x => x.stock !== 0) ? 'selected' : ''}>${esc(v.name)}${v.stock === 0 ? ' (Agotado)' : ''}</option>`).join('')}</select></label>`;
  }
  function select(label, id, values) {
    return values?.length
      ? `<label>${label}<select id="${id}">${values.map(v => `<option>${esc(v)}</option>`).join('')}</select></label>`
      : '';
  }

  /* ---------- Zoom e interacción de imagen en detalle ---------- */
  function setupDetailInteractions(product) {
    const wrap = $('#detailImageWrap');
    const img = $('#detailImage');
    const zoomRange = $('#detailZoom');
    const variantSel = $('#optVariant');
    const zoomControls = $('#detailContent .zoom-controls');
    const thumbs = Array.from(document.querySelectorAll('#detailContent .thumbs button'));
    if (!wrap || !img) return;

    const variants = getVariants(product);
    let z = 1, px = 0, py = 0;
    let dragging = false, sx = 0, sy = 0, spx = 0, spy = 0;

    function applyTransform() {
      const maxX = (wrap.clientWidth * (z - 1)) / 2;
      const maxY = (wrap.clientHeight * (z - 1)) / 2;
      px = clamp(px, -maxX, maxX);
      py = clamp(py, -maxY, maxY);
      img.style.transform = `translate(${px}px, ${py}px) scale(${z})`;
      wrap.classList.toggle('zoomed', z > 1);
      if (zoomRange && Math.abs(Number(zoomRange.value) - z) > 0.001) zoomRange.value = String(z);
    }
    function resetZoom() { z = 1; px = 0; py = 0; applyTransform(); }
    function showImage(index, syncVariant) {
      const imgs = product.images || [];
      if (!imgs.length) return;
      const safe = clamp(Number(index) || 0, 0, imgs.length - 1);
      img.src = imgs[safe];
      img.dataset.index = String(safe);
      thumbs.forEach((b, i) => b.classList.toggle('active', i === safe));
      resetZoom();
      if (syncVariant && variantSel) {
        const idx = variants.findIndex(v => (Number.isInteger(Number(v.imageIndex)) ? Number(v.imageIndex) : 0) === safe);
        if (idx >= 0) variantSel.value = String(idx);
      }
    }

    zoomControls?.addEventListener('click', e => {
      const btn = e.target.closest('[data-zoom]');
      if (btn) {
        z = clamp(z + Number(btn.dataset.zoom), 1, 3);
        applyTransform();
        return;
      }
      if (e.target.closest('[data-zoom-reset]')) resetZoom();
    });

    zoomRange?.addEventListener('input', e => {
      z = clamp(Number(e.target.value) || 1, 1, 3);
      applyTransform();
    });

    thumbs.forEach((btn, i) => btn.addEventListener('click', () => showImage(i, true)));

    variantSel?.addEventListener('change', () => {
      const v = variants[Number(variantSel.value)];
      if (v) showImage(Number.isInteger(Number(v.imageIndex)) ? Number(v.imageIndex) : 0, false);
    });

    wrap.addEventListener('wheel', e => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      z = clamp(z + (e.deltaY < 0 ? 0.15 : -0.15), 1, 3);
      applyTransform();
    }, { passive: false });

    wrap.addEventListener('dblclick', () => {
      if (z > 1) resetZoom();
      else { z = 2; px = 0; py = 0; applyTransform(); }
    });

    wrap.addEventListener('pointerdown', e => {
      if (z <= 1) return;
      dragging = true;
      wrap.classList.add('dragging');
      sx = e.clientX; sy = e.clientY; spx = px; spy = py;
      try { wrap.setPointerCapture(e.pointerId); } catch (_) {}
    });
    wrap.addEventListener('pointermove', e => {
      if (!dragging) return;
      px = spx + (e.clientX - sx);
      py = spy + (e.clientY - sy);
      applyTransform();
    });
    const stopDrag = () => {
      if (!dragging) return;
      dragging = false;
      wrap.classList.remove('dragging');
    };
    wrap.addEventListener('pointerup', stopDrag);
    wrap.addEventListener('pointercancel', stopDrag);

    resetZoom();
    if (variantSel && variants.length) {
      const first = variants[Number(variantSel.value)] || variants[0];
      showImage(Number.isInteger(Number(first.imageIndex)) ? Number(first.imageIndex) : 0, false);
    } else if (thumbs.length) {
      thumbs.forEach((b, i) => b.classList.toggle('active', i === 0));
    }
  }

  function showDetail(id) {
    const p = byId(id); if (!p) return;
    pushRecent(p.id);
    const soldOut = isSoldOut(p);
    const isFav = favs.has(p.id);

    const related = products
      .filter(x => x.id !== p.id && x.category === p.category && x.active !== false)
      .sort((a, b) => (Number(b.featured) - Number(a.featured)) ||
        ((Number(a.order) || 9999) - (Number(b.order) || 9999)))
      .slice(0, 4);

    $('#detailContent').innerHTML = `<div class="detail">
      <div>
        <div class="detail-image-wrap" id="detailImageWrap">
          <img id="detailImage" class="detail-main" src="${esc(image(p))}" alt="${esc(p.name)}" draggable="false">
        </div>
        ${p.video ? `<video class="detail-video hidden" src="${esc(p.video)}" controls playsinline preload="metadata" aria-label="Video del producto"></video>` : ''}
        <div class="zoom-controls" aria-label="Zoom de la imagen">
          <button type="button" class="btn-small" data-zoom="-0.25" aria-label="Alejar">−</button>
          <input id="detailZoom" type="range" min="1" max="3" step="0.05" value="1" aria-label="Zoom">
          <button type="button" class="btn-small" data-zoom="0.25" aria-label="Acercar">+</button>
          <button type="button" class="btn-small" data-zoom-reset aria-label="Restablecer zoom">100%</button>
        </div>
        ${p.images?.length > 1 || p.video ? `<div class="thumbs">${p.images.map((s, i) => `<button type="button" data-thumb="${i}" aria-label="Foto ${i + 1}"><img src="${esc(s)}" alt=""></button>`).join('')}${p.video ? '<button type="button" class="video-thumb" data-video-thumb aria-label="Ver video">▶<span>Video</span></button>' : ''}</div>` : ''}
      </div>
      <div>
        <div class="detail-head">
          <h3>${esc(p.name)}</h3>
          <button type="button" id="detailFavBtn" class="fav-btn ${isFav ? 'active' : ''}" data-fav="${esc(p.id)}" data-id="${esc(p.id)}" aria-label="Favorito">${isFav ? '♥' : '♡'}</button>
        </div>
        ${soldOut ? '<p class="soldout-note">Este producto está agotado.</p>' : ''}
        ${priceHtml(p)}
        ${formatDescription(p.description)}
        ${variantSelectHtml(p)}
        ${select('Talla', 'optSize', p.sizes)}
        <button type="button" class="btn btn-primary" data-add="${esc(p.id)}" ${soldOut ? 'disabled' : ''}>${soldOut ? 'Agotado' : 'Agregar al carrito'}</button>
        <button type="button" class="btn" data-share="${esc(p.id)}">Compartir producto</button>
      </div>
      ${related.length ? `<div class="related-section">
        <h4>También te puede gustar</h4>
        <div class="related-grid">
          ${related.map(r => `<button type="button" class="related-card" data-view="${esc(r.id)}">
            <img src="${esc(image(r))}" alt="${esc(r.name)}">
            <strong>${esc(r.name)}</strong>
            <span>${money(price(r))}</span>
          </button>`).join('')}
        </div>
      </div>` : ''}
    </div>`;
    $('#detailContent').dataset.id = id;
    history.replaceState(null, '', '#producto-' + p.id);
    openModal('#detailModal');
    setupDetailInteractions(p);
  }

  /* ---------- Compartir con formato WhatsApp ---------- */
  function isMobileDevice() {
    const ua = navigator.userAgent || '';
    return /Android|iPhone|iPad|iPod|IEMobile|Opera Mini|Mobile/i.test(ua) ||
      (navigator.maxTouchPoints > 1 && /Macintosh/.test(ua));
  }
  async function shareProduct(id) {
    const p = byId(id); if (!p) return;
    const base = location.href.split('#')[0];
    const url = `${base}#producto-${p.id}`;
    const name = p.name || 'Producto';

    const plainDesc = String(p.description || '').replace(/\*\*|_|\*/g, '').slice(0, 200);
    const lines = [];
    lines.push(`*🛍️ ${name}*`);
    if (onSale(p)) {
      lines.push(`_Antes:_ ${money(p.price)}`);
      lines.push(`*Precio oferta: ${money(price(p))}*`);
    } else {
      lines.push(`*Precio: ${money(price(p))}*`);
    }
    if (p.category) lines.push(`_Categoría: ${catName(p.category)}_`);
    if (plainDesc) {
      lines.push('');
      lines.push(`_${plainDesc}${String(p.description || '').length > 200 ? '…' : ''}_`);
    }
    lines.push('');
    lines.push(`*🔗 Ver producto:*`);
    lines.push(url);
    lines.push('');
    lines.push(`_${settings.storeName} — ${settings.welcomeText}_`);

    const message = lines.join('\n');

    if (isMobileDevice() && typeof navigator.share === 'function') {
      try {
        await navigator.share({ title: name, text: message });
        return;
      } catch (err) {
        if (err && err.name === 'AbortError') return;
      }
    }

    const wa = `https://wa.me/?text=${encodeURIComponent(message)}`;
    const win = window.open(wa, '_blank');
    if (win) win.opener = null;
    else navigator.clipboard?.writeText(url).then(() => toast('Enlace copiado'));
  }

  function saveCart() {
    try { localStorage.setItem('jamery_cart', JSON.stringify(cart)); } catch (_) {}
    renderCart();
  }
  function totals() {
    return cart.reduce((t, i) => {
      const p = byId(i.id);
      t.sub += p.price * i.qty;
      t.total += price(p) * i.qty;
      return t;
    }, { sub: 0, total: 0 });
  }
  function renderCart() {
    $('#cartCount').textContent = cart.reduce((n, i) => n + i.qty, 0);
    $('#cartItems').innerHTML = cart.map((i, n) => {
      const p = byId(i.id);
      return `<div class="cart-item"><img src="${esc(image(p))}" alt="">
        <div><strong>${esc(p.name)}</strong><p class="small muted">${esc([i.size, i.color].filter(Boolean).join(', '))}</p>${priceHtml(p)}</div>
        <div class="qty"><button type="button" class="btn-small" data-qty="${n}" data-d="-1" aria-label="Quitar uno">−</button>${i.qty}<button type="button" class="btn-small" data-qty="${n}" data-d="1" aria-label="Agregar uno">+</button></div></div>`;
    }).join('') || '<p class="empty">Tu carrito está vacío.</p>';
    const t = totals();
    $('#cartSubtotal').textContent = money(t.sub);
    $('#cartDiscount').textContent = money(t.sub - t.total);
    $('#cartTotal').textContent = money(t.total);
  }

  /* ---------- Checkout con formato WhatsApp ---------- */
  function checkout(e) {
    e.preventDefault();
    if (!cart.length) return toast('Tu carrito está vacío');
    const phone = String(settings.whatsapp || '').replace(/\D/g, '');
    if (!phone) return toast('La tienda aún no configuró su WhatsApp');

    const t = totals();
    const lines = cart.map((i, idx) => {
      const p = byId(i.id);
      if (!p) return '';
      const extra = [i.size ? `Talla: ${i.size}` : '', i.color ? `${variantLabel(p)}: ${i.color}` : ''].filter(Boolean).join(' · ');
      const unit = money(price(p));
      const lineTotal = money(price(p) * i.qty);
      let line = `*${idx + 1}. ${i.qty}x ${p.name}*`;
      if (extra) line += `\n   _${extra}_`;
      line += `\n   _${unit} c/u ➔_ *${lineTotal}*`;
      return line;
    }).filter(Boolean);

    const name = $('#customerName').value.trim();
    const customerPhone = $('#customerPhone').value.trim();
    const delivery = $('#delivery').value;
    const payment = $('#payment').value;
    const note = $('#customerNote').value.trim();

    const parts = [
      `*🛍️ NUEVO PEDIDO — ${settings.storeName}*`,
      `_Hola, quiero realizar el siguiente pedido:_`,
      ``,
      `*📦 PRODUCTOS*`,
      ...lines,
      ``,
      `*💰 RESUMEN*`,
      `• Subtotal: ${money(t.sub)}`
    ];

    const discount = t.sub - t.total;
    if (discount > 0) parts.push(`• Descuento: _-${money(discount)}_`);
    parts.push(
      `• *TOTAL: ${money(t.total)}*`,
      ``,
      `*🚚 Entrega:* ${delivery}`,
      `*💳 Pago:* ${payment}`,
      ``,
      `*👤 DATOS DEL CLIENTE*`,
      `• *Nombre:* ${name}`,
      `• *Teléfono:* ${customerPhone}`
    );
    if (note) parts.push(`• *Dirección / Nota:* _${note}_`);
    parts.push(``, `_Por favor, confírmame la disponibilidad y entrega de mi pedido. ¡Gracias! 💖_`);

    const msg = parts.join('\n');
    window.open(`https://wa.me/${phone}?text=${encodeURIComponent(msg)}`, '_blank', 'noopener');
  }

  function themeLabel() {
    const night = document.documentElement.dataset.theme === 'night';
    $('#themeToggle').textContent = night ? '☀️ Día' : '🌙 Noche';
    $('#themeToggle').setAttribute('aria-pressed', night);
  }

  async function init() {
    await JameryDB.init();
    settings = await JameryDB.getSettings();
    categories = await JameryDB.getAll('categories');
    products = (await JameryDB.getAll('products')).filter(p => p.active !== false);

    loadFavs();
    loadRecent();

    try { cart = JSON.parse(localStorage.getItem('jamery_cart')) || []; } catch (_) {}
    cart = cart.filter(i => {
      const p = byId(i.id);
      if (!p) return false;
      i.qty = Math.min(i.qty, left(p), variantLeft(p, i.color));
      return i.qty > 0;
    });

    $('#headerStoreName').textContent = $('#storeName').textContent = settings.storeName;
    $('#headerTagline').textContent = $('#welcomeText').textContent = settings.welcomeText;
    if (JameryDB.isFallback()) $('#fallbackBanner').classList.remove('hidden');

    const socials = (settings.socials || [])
      .filter(s => s.active !== false && /^https?:\/\//i.test(s.url))
      .sort((a, b) => (Number(a.order) || 0) - (Number(b.order) || 0));
    $('#socialBar').innerHTML = socials.map(s => {
      const label = s.label || platformLabel(s.platform);
      return `<a class="social-link" href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">${socialIcon(s.platform)}<span>${esc(label)}</span></a>`;
    }).join('');
    $('#socialBar').hidden = !socials.length;

    // WhatsApp flotante
    const waDigits = String(settings.whatsapp || '').replace(/\D/g, '');
    const waFloat = $('#waFloat');
    if (waFloat && waDigits.length >= 7) {
      const msg = `Hola ${settings.storeName}, quisiera hacer una consulta.`;
      waFloat.href = `https://wa.me/${waDigits}?text=${encodeURIComponent(msg)}`;
      waFloat.classList.remove('hidden');
    }

    themeLabel();
    updateFavCount();
    renderChips();
    renderQuickFilters();
    renderGrid();
    renderRecent();
    renderCart();

    const fromLink = () => {
      if (location.hash.startsWith('#producto-')) {
        document.querySelectorAll('.modal').forEach(m => m.classList.add('hidden'));
        showDetail(location.hash.slice(10));
      }
    };
    fromLink();
    window.addEventListener('hashchange', fromLink);

    $('#searchInput').addEventListener('input', renderGrid);
    $('#sortSelect').addEventListener('change', renderGrid);
    $('#cartButton').addEventListener('click', () => { renderCart(); openModal('#cartModal'); });
    $('#checkoutForm').addEventListener('submit', checkout);
    $('#favButton')?.addEventListener('click', () => {
      quick.favs = !quick.favs;
      renderQuickFilters();
      renderGrid();
    });
    $('#clearRecent')?.addEventListener('click', () => {
      recent = [];
      try { localStorage.removeItem('jamery_recent'); } catch (_) {}
      renderRecent();
      toast('Historial de vistos recientemente limpiado');
    });

    $('#themeToggle').addEventListener('click', () => {
      const root = document.documentElement;
      root.dataset.theme = root.dataset.theme === 'night' ? 'day' : 'night';
      try { localStorage.setItem('jamery_theme', root.dataset.theme); } catch (_) {}
      themeLabel();
    });

    document.addEventListener('keydown', e => { if (e.key === 'Escape') closeModals(); });
    document.addEventListener('click', e => {
      if (e.target.matches('.modal') || e.target.closest('[data-close]')) return closeModals();
      const b = e.target.closest('button'); if (!b) return;
      const d = b.dataset;

      if (d.cat !== undefined) { category = d.cat; renderChips(); renderGrid(); }
      if (d.quick !== undefined) {
        quick[d.quick] = !quick[d.quick];
        renderQuickFilters();
        renderGrid();
        return;
      }
      if (d.fav) { toggleFav(d.fav); return; }
      if (d.view) { showDetail(d.view); return; }
      if (d.share) { shareProduct(d.share); return; }

      if (d.add) {
        const p = byId(d.add);
        if (!p) return;
        if (isSoldOut(p)) return toast('Producto agotado');
        if (inCart(d.add) >= left(p)) return toast('No hay más unidades disponibles');

        let variantName = '';
        const sel = $('#optVariant');
        if (sel) {
          const list = getVariants(p);
          const v = list[Number(sel.value)];
          if (v) variantName = v.name;
        }
        if (inCartVariant(d.add, variantName) >= variantLeft(p, variantName)) return toast(`No hay más unidades de ${variantName}`);
        const item = { id: d.add, size: $('#optSize')?.value || '', color: variantName };
        const found = cart.find(i => i.id === item.id && i.size === item.size && i.color === item.color);
        if (found) found.qty++; else cart.push({ ...item, qty: 1 });
        saveCart(); closeModals(); toast('Agregado al carrito');
      }

      if (d.qty !== undefined) {
        const i = cart[d.qty];
        const p = byId(i.id);
        if (d.d > 0 && inCart(i.id) >= left(p)) return toast('No hay más unidades disponibles');
        if (d.d > 0 && inCartVariant(i.id, i.color) >= variantLeft(p, i.color)) return toast('No hay más unidades de este modelo');
        i.qty += Number(d.d);
        if (i.qty < 1) cart.splice(d.qty, 1);
        saveCart();
      }
    });
  }
  document.addEventListener('DOMContentLoaded', init);
})();
