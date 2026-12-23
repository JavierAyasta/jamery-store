/* Jamery Store - Catálogo público (nunca muestra costo ni margen) */
(function () {
  'use strict';
  const $ = s => document.querySelector(s);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  let settings, products = [], categories = [], cart = [], category = '', lastFocus;
  const money = n => `${settings.currency || '$'} ${Number(n || 0).toFixed(2)}`;
  const onSale = p => p.inOffer && p.offerPrice > 0 && p.offerPrice < p.price;
  const price = p => Number(onSale(p) ? p.offerPrice : p.price);
  const image = p => (p.images && p.images[0]) || 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="4" height="5"/>');
  const byId = id => products.find(p => p.id === id);
  const priceHtml = p => `<p class="price">${money(price(p))}${onSale(p) ? `<del>${money(p.price)}</del>` : ''}</p>`;
  const catName = slug => (categories.find(c => c.slug === slug)?.name) || slug;

  const left = p => p.stockControl || p.stock > 0 ? Number(p.stock) : Infinity;
  const inCart = id => cart.reduce((n, i) => n + (i.id === id ? i.qty : 0), 0);
  const clamp = (v, min, max) => Math.max(min, Math.min(max, v));

  function toast(msg) {
    const t = $('#toast'); t.textContent = msg; t.classList.add('show');
    clearTimeout(t.timer); t.timer = setTimeout(() => t.classList.remove('show'), 2500);
  }
  function openModal(id) {
    lastFocus = document.activeElement;
    $(id).classList.remove('hidden'); document.body.classList.add('modal-open');
    $(id + ' .close').focus();
  }
  function closeModals() {
    document.querySelectorAll('.modal').forEach(m => m.classList.add('hidden'));
    document.body.classList.remove('modal-open'); lastFocus?.focus();
    if (location.hash) history.replaceState(null, '', location.pathname + location.search);
  }

  function renderChips() {
    const list = [{ slug: '', name: 'Todo' }, ...categories.filter(c => c.active !== false)];
    $('#categoryFilters').innerHTML = list.map(c => `<button type="button" class="chip ${c.slug === category ? 'active' : ''}" aria-pressed="${c.slug === category}" data-cat="${esc(c.slug)}">${esc(c.name)}</button>`).join('');
  }

  function renderGrid() {
    const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const q = norm($('#searchInput').value.trim());
    const recent = (a, b) => String(b.createdAt).localeCompare(String(a.createdAt));
    const sorts = {
      recent, name: (a, b) => a.name.localeCompare(b.name),
      'price-asc': (a, b) => price(a) - price(b), 'price-desc': (a, b) => price(b) - price(a),
      offer: (a, b) => onSale(b) - onSale(a) || recent(a, b)
    };
    const list = products.filter(p => (!category || p.category === category) && norm(p.name + ' ' + p.description).includes(q))
      .sort(sorts[$('#sortSelect').value]);
    $('#productGrid').innerHTML = list.map(p => `<article class="product">
      <button type="button" class="product-photo" data-view="${esc(p.id)}" aria-label="Ver ${esc(p.name)}">
        <img src="${esc(image(p))}" alt="" loading="lazy">
        ${onSale(p) ? `<span class="badge">-${Math.round((1 - p.offerPrice / p.price) * 100)}%</span>` : ''}
      </button>
      <h3>${esc(p.name)}</h3>${priceHtml(p)}${left(p) < 1 ? '<p class="muted">Agotado</p>' : ''}
      <button type="button" class="btn btn-secondary" data-view="${esc(p.id)}">Ver producto</button>
    </article>`).join('') || '<p class="empty">No encontramos productos. Prueba otra búsqueda o categoría.</p>';
  }

  /* ---------- Variantes color / modelo ---------- */
  function getVariants(p) {
    if (Array.isArray(p.variants) && p.variants.length) {
      return p.variants.map((v, i) => {
        const name = typeof v === 'string' ? v : (v && v.name) || '';
        const raw = v && v.imageIndex;
        const imageIndex = (raw != null && Number.isInteger(Number(raw))) ? Number(raw) : i;
        return { name, color: v && v.color, imageIndex };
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
    return `<label>${variantLabel(p)}<select id="optVariant">${list.map((v, i) => `<option value="${i}">${esc(v.name)}</option>`).join('')}</select></label>`;
  }

  function select(label, id, values) {
    return values?.length ? `<label>${label}<select id="${id}">${values.map(v => `<option>${esc(v)}</option>`).join('')}</select></label>` : '';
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
      const first = variants[0];
      showImage(Number.isInteger(Number(first.imageIndex)) ? Number(first.imageIndex) : 0, false);
    } else if (thumbs.length) {
      thumbs.forEach((b, i) => b.classList.toggle('active', i === 0));
    }
  }

  function showDetail(id) {
    const p = byId(id); if (!p) return;
    const tryable = ['vestidos', 'ropa'].includes(p.category);
    $('#detailContent').innerHTML = `<div class="detail">
      <div>
        <div class="detail-image-wrap" id="detailImageWrap">
          <img id="detailImage" class="detail-main" src="${esc(image(p))}" alt="${esc(p.name)}" draggable="false">
        </div>
        <div class="zoom-controls" aria-label="Zoom de la imagen">
          <button type="button" class="btn-small" data-zoom="-0.25" aria-label="Alejar">−</button>
          <input id="detailZoom" type="range" min="1" max="3" step="0.05" value="1" aria-label="Zoom">
          <button type="button" class="btn-small" data-zoom="0.25" aria-label="Acercar">+</button>
          <button type="button" class="btn-small" data-zoom-reset aria-label="Restablecer zoom">100%</button>
        </div>
        ${p.images?.length > 1 ? `<div class="thumbs">${p.images.map((s, i) => `<button type="button" data-thumb="${i}" aria-label="Foto ${i + 1}"><img src="${esc(s)}" alt=""></button>`).join('')}</div>` : ''}
      </div>
      <div>
        <h3>${esc(p.name)}</h3>${priceHtml(p)}<p>${esc(p.description)}</p>
        ${variantSelectHtml(p)}
        ${select('Talla', 'optSize', p.sizes)}
        <button type="button" class="btn btn-primary" data-add="${esc(p.id)}" ${left(p) < 1 ? 'disabled' : ''}>${left(p) < 1 ? 'Agotado' : 'Agregar al carrito'}</button>
        <button type="button" class="btn" data-share="${esc(p.id)}">Compartir producto</button>
        ${JameryMakeup.typeOf(p) ? `<button type="button" class="btn btn-secondary" data-makeup="${esc(p.id)}">Probar el tono en mi foto</button>` : ''}
        ${tryable ? `<button type="button" class="btn btn-secondary" data-try="${esc(p.id)}">Probar con mi foto</button>` : ''}
      </div>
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

    const lines = [];
    lines.push(`*🛍️ ${name}*`);

    if (onSale(p)) {
      lines.push(`_Antes:_ ${money(p.price)}`);
      lines.push(`*Precio oferta: ${money(price(p))}*`);
    } else {
      lines.push(`*Precio: ${money(price(p))}*`);
    }

    if (p.category) lines.push(`_Categoría: ${catName(p.category)}_`);

    if (p.description) {
      const shortDesc = String(p.description).length > 220
        ? String(p.description).slice(0, 220) + '…'
        : String(p.description);
      lines.push('');
      lines.push(`_${shortDesc}_`);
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
      t.sub += p.price * i.qty; t.total += price(p) * i.qty; return t;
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
    if (discount > 0) {
      parts.push(`• Descuento: _-${money(discount)}_`);
    }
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
    if (note) {
      parts.push(`• *Dirección / Nota:* _${note}_`);
    }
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
    try { cart = JSON.parse(localStorage.getItem('jamery_cart')) || []; } catch (_) {}
    cart = cart.filter(i => { const p = byId(i.id); if (!p) return false; i.qty = Math.min(i.qty, left(p)); return i.qty > 0; });

    $('#headerStoreName').textContent = $('#storeName').textContent = settings.storeName;
    $('#headerTagline').textContent = $('#welcomeText').textContent = settings.welcomeText;
    if (JameryDB.isFallback()) $('#fallbackBanner').classList.remove('hidden');
    const socials = settings.socials.filter(s => s.active !== false && /^https?:\/\//i.test(s.url))
      .sort((a, b) => a.order - b.order);
    $('#socialBar').innerHTML = socials.map(s => `<a class="icon-btn" href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">${esc(s.label)}</a>`).join('');
    $('#socialBar').hidden = !socials.length;

    JameryTryOn.init({
      modalId: 'tryOnModal',
      canvasId: 'tryOnCanvas',
      photoInputId: 'tryOnPhoto',
      resetId: 'tryOnReset',
      statusId: 'tryOnStatus',
      scaleId: 'tryOnScale',
      xId: 'tryOnX',
      yId: 'tryOnY',
      rotateId: 'tryOnRotate',
      opacityId: 'tryOnOpacity',
      privacyId: 'tryOnPrivacy',
      consentId: 'tryOnConsent',
      aiBtnId: 'tryOnAiBtn',
      aiStatusId: 'tryOnAiStatus',
      aiResultId: 'tryOnAiResult',
      aiImageId: 'tryOnAiImage',
      aiDownloadId: 'tryOnAiDownload',
      aiBackId: 'tryOnAiBack'
    });
    themeLabel(); renderChips(); renderGrid(); renderCart();
    const fromLink = () => { if (location.hash.startsWith('#producto-')) { closeModalsKeepHash(); showDetail(location.hash.slice(10)); } };
    const closeModalsKeepHash = () => document.querySelectorAll('.modal').forEach(m => m.classList.add('hidden'));
    fromLink(); window.addEventListener('hashchange', fromLink);

    $('#searchInput').addEventListener('input', renderGrid);
    $('#sortSelect').addEventListener('change', renderGrid);
    $('#cartButton').addEventListener('click', () => openModal('#cartModal'));
    $('#checkoutForm').addEventListener('submit', checkout);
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
      if (d.view) showDetail(d.view);
      if (d.share) shareProduct(d.share);
      if (d.add) {
        const p = byId(d.add);
        if (!p) return;
        if (inCart(d.add) >= left(p)) return toast('No hay más unidades disponibles');
        let variantName = '';
        const sel = $('#optVariant');
        if (sel) {
          const list = getVariants(p);
          const v = list[Number(sel.value)];
          if (v) variantName = v.name;
        }
        const item = { id: d.add, size: $('#optSize')?.value || '', color: variantName };
        const found = cart.find(i => i.id === item.id && i.size === item.size && i.color === item.color);
        if (found) found.qty++; else cart.push({ ...item, qty: 1 });
        saveCart(); closeModals(); toast('Agregado al carrito');
      }
      if (d.qty !== undefined) {
        const i = cart[d.qty];
        if (d.d > 0 && inCart(i.id) >= left(byId(i.id))) return toast('No hay más unidades disponibles');
        i.qty += Number(d.d);
        if (i.qty < 1) cart.splice(d.qty, 1);
        saveCart();
      }
      if (d.makeup) {
        const p = byId(d.makeup);
        const sel = $('#optVariant');
        let chosen = null;
        if (sel) chosen = getVariants(p)[Number(sel.value)] || null;
        closeModals();
        JameryMakeup.open(chosen && chosen.color ? { ...p, makeupColor: chosen.color } : p);
        openModal('#makeupModal');
      }
      if (d.try) {
        const p = byId(d.try);
        closeModals();
        const tryImg = p.tryOnImage || image(p);
        JameryTryOn.open({ ...p, image: tryImg, catalogImage: image(p) });
      }
    });
  }
  document.addEventListener('DOMContentLoaded', init);
})();
