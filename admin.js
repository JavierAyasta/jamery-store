/* Jamery Store - Panel de administración */
(function () {
  'use strict';

  const $ = (s, root = document) => root.querySelector(s);
  const $$ = (s, root = document) => Array.from(root.querySelectorAll(s));

  let settings = null;
  let categories = [];
  let products = [];
  let socials = [];
  let productImages = [];
  let productTryOnImage = '';
  let editingProductId = null;
  let editingCategoryId = null;
  let editingSocialId = null;

  const PLATFORMS = {
    instagram: 'Instagram', facebook: 'Facebook', tiktok: 'TikTok',
    whatsapp: 'WhatsApp', youtube: 'YouTube', x: 'X / Twitter',
    pinterest: 'Pinterest', telegram: 'Telegram', otra: 'Otra'
  };

  function escapeHtml(s) {
    return String(s ?? '').replace(/[&<>"']/g, c => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[c]));
  }

  function validUrl(url) {
    try {
      const u = new URL(url);
      return u.protocol === 'http:' || u.protocol === 'https:';
    } catch (_) { return false; }
  }

  function slugify(s) {
    return String(s || '')
      .toLowerCase()
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'categoria';
  }

  function platformLabel(p) {
    return PLATFORMS[String(p || '').toLowerCase()] || p || 'Red social';
  }

  function show(el, visible) {
    if (el) el.classList.toggle('hidden', !visible);
  }

  function money(n) {
    const cur = settings?.currency || '$';
    return `${cur} ${Number(n || 0).toFixed(2)}`;
  }

  /* Redimensiona preservando transparencia si la imagen es PNG/WebP o forcePng=true */
  function resizeImage(file, max = 1000, quality = 0.82, forcePng = false) {
    return new Promise((resolve, reject) => {
      if (!file.type.startsWith('image/')) {
        reject(new Error('Archivo no es imagen'));
        return;
      }
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('No se pudo leer la imagen'));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('Imagen inválida'));
        img.onload = () => {
          const scale = Math.min(1, max / Math.max(img.width, img.height));
          const canvas = document.createElement('canvas');
          canvas.width = Math.round(img.width * scale);
          canvas.height = Math.round(img.height * scale);
          const ctx = canvas.getContext('2d');
          const keepAlpha = forcePng || file.type === 'image/png' || file.type === 'image/webp';
          if (!keepAlpha) {
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, canvas.width, canvas.height);
          }
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL(keepAlpha ? 'image/png' : 'image/jpeg', quality));
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  /* ---------- Variantes (color o modelo) ---------- */
  function parseVariants(str) {
    return String(str || '')
      .split(/[,\n]/)
      .map(s => s.trim())
      .filter(Boolean)
      .map((s, i) => {
        const parts = s.split('|');
        const name = parts[0].trim();
        let imageIndex = i;
        if (parts[1] != null && parts[1].trim() !== '') {
          const n = parseInt(parts[1], 10);
          if (isFinite(n) && n > 0) imageIndex = n - 1;
        }
        return { name, imageIndex };
      })
      .filter(v => v.name);
  }

  function formatVariants(p) {
    const list = Array.isArray(p.variants) && p.variants.length
      ? p.variants
      : (Array.isArray(p.colors) ? p.colors.map((name, i) => ({ name, imageIndex: i })) : []);
    return list.map((v, i) => {
      const idx = Number.isInteger(Number(v.imageIndex)) ? Number(v.imageIndex) : i;
      return `${v.name}|${idx + 1}`;
    }).join(', ');
  }

  /* ---------- Cálculo de precio por costo + % ganancia ---------- */
  function recalcPriceFromCost() {
    const costEl = $('#productCost');
    const marginEl = $('#productMargin');
    const priceEl = $('#productPrice');
    if (!costEl || !marginEl || !priceEl) return;

    const cost = parseFloat(costEl.value);
    const margin = parseFloat(marginEl.value);
    if (!isFinite(cost) || cost <= 0) return;

    const m = isFinite(margin) && margin >= 0 ? margin : 0;
    const calc = cost * (1 + m / 100);
    priceEl.value = calc.toFixed(2);
  }

  /* ---------- Carga ---------- */
  async function loadData() {
    categories = await JameryDB.getAll('categories');
    products = await JameryDB.getAll('products');
    settings = await JameryDB.getSettings();
    socials = Array.isArray(settings.socials) ? settings.socials : [];

    fillSettings();
    populateCategorySelect();
    renderProducts();
    renderCategories();
    renderSocials();
  }

  function fillSettings() {
    const headerName = $('#headerStoreName');
    if (headerName) headerName.textContent = settings.storeName || 'Jamery Store';

    const headerTagline = $('#headerTagline');
    if (headerTagline) {
      headerTagline.textContent = (settings.welcomeText || 'Compra, disfruta, siempre').toUpperCase();
    }

    $('#storeNameInput').value = settings.storeName || '';
    $('#storeWhatsapp').value = settings.whatsapp || '';
    $('#storeCurrency').value = settings.currency || '$';
    $('#storeDefaultMargin').value = settings.defaultMargin ?? 30;
    $('#storeWelcome').value = settings.welcomeText || 'Compra, disfruta, siempre';
    $('#storeAdminPin').value = settings.adminPin || '';
  }

  function populateCategorySelect() {
    const sel = $('#productCategory');
    if (!sel) return;
    const current = sel.value;
    const opts = categories
      .slice()
      .sort((a, b) => a.name.localeCompare(b.name))
      .map(c => `<option value="${escapeHtml(c.slug)}">${escapeHtml(c.name)}</option>`)
      .join('');
    sel.innerHTML = opts || '<option value="">Crea una categoría primero</option>';
    if (current && Array.from(sel.options).some(o => o.value === current)) sel.value = current;
  }

  /* ---------- Productos ---------- */
  function renderImagePreview() {
    const wrap = $('#productImagesPreview');
    if (!wrap) return;
    if (!productImages.length) {
      wrap.innerHTML = '<p class="muted small">Sin imágenes. Se usará un placeholder.</p>';
      return;
    }
    wrap.innerHTML = productImages.map((src, i) => `
      <div class="preview-item">
        <img src="${escapeHtml(src)}" alt="Imagen ${i + 1}">
        <button type="button" data-remove-image="${i}" aria-label="Quitar imagen">×</button>
      </div>`).join('');
  }

  function renderTryOnPreview() {
    const wrap = $('#productTryOnPreview');
    if (!wrap) return;
    if (!productTryOnImage) {
      wrap.innerHTML = '<p class="muted small">Sin imagen específica para probador. Se usará la primera foto del producto.</p>';
      return;
    }
    wrap.innerHTML = `
      <div class="preview-item transparent">
        <img src="${escapeHtml(productTryOnImage)}" alt="Imagen del probador">
        <button type="button" data-remove-tryon aria-label="Quitar imagen del probador">×</button>
      </div>`;
  }

  function renderProducts() {
    const tbody = $('#productList');
    if (!tbody) return;
    if (!products.length) {
      tbody.innerHTML = '<tr><td colspan="8">No hay productos.</td></tr>';
      return;
    }
    tbody.innerHTML = products.map(p => {
      const cost = (p.costPrice != null && p.costPrice !== '') ? money(p.costPrice) : '—';
      const margin = (p.marginPercent != null && p.marginPercent !== '') ? `${Number(p.marginPercent).toFixed(0)}%` : '—';
      return `
      <tr>
        <td><img class="table-thumb" src="${escapeHtml((p.images && p.images[0]) || '')}" alt=""></td>
        <td>${escapeHtml(p.name)}${p.tryOnImage ? '<br><span class="muted small">Con imagen de probador</span>' : ''}</td>
        <td>${escapeHtml(p.category)}</td>
        <td>${cost} / ${margin}</td>
        <td>${money(p.price)}</td>
        <td>${p.inOffer ? money(p.offerPrice) : '—'}</td>
        <td>${p.active !== false ? 'Sí' : 'No'}</td>
        <td class="actions">
          <button type="button" class="btn-small" data-edit-product="${escapeHtml(p.id)}">Editar</button>
          <button type="button" class="btn-small danger" data-delete-product="${escapeHtml(p.id)}">Eliminar</button>
        </td>
      </tr>`;
    }).join('');
  }

  function resetProductForm() {
    const form = $('#productForm');
    if (form) form.reset();
    $('#productId').value = '';
    $('#productActive').checked = true;
    $('#productCost').value = '';
    $('#productMargin').value = settings?.defaultMargin ?? 30;
    $('#productVariantType').value = 'color';
    productImages = [];
    productTryOnImage = '';
    editingProductId = null;
    renderImagePreview();
    renderTryOnPreview();
    show($('#productCancel'), false);
    $('#productSubmit').textContent = 'Guardar producto';
  }

  function editProduct(id) {
    const p = products.find(x => x.id === id);
    if (!p) return;
    editingProductId = id;
    $('#productId').value = p.id;
    $('#productName').value = p.name || '';
    $('#productCategory').value = p.category || '';
    $('#productDescription').value = p.description || '';
    $('#productCost').value = (p.costPrice != null && p.costPrice !== '') ? p.costPrice : '';
    $('#productMargin').value = (p.marginPercent != null && p.marginPercent !== '') ? p.marginPercent : (settings?.defaultMargin ?? 30);
    $('#productPrice').value = p.price ?? '';
    $('#productOfferPrice').value = p.offerPrice ?? '';
    $('#productInOffer').checked = !!p.inOffer;
    $('#productStock').value = (p.stockControl || p.stock > 0) ? (p.stock ?? '') : '';
    $('#productShades').value = (p.shades || []).map(t => `${t.name} ${t.color}`).join(', ');
    $('#productSizes').value = Array.isArray(p.sizes) ? p.sizes.join(', ') : '';
    $('#productVariantType').value = (p.variantType === 'modelo' || p.variantType === 'model') ? 'modelo' : 'color';
    $('#productVariants').value = formatVariants(p);
    $('#productFeatured').checked = !!p.featured;
    $('#productMakeupType').value = p.makeupType || '';
    $('#productMakeupColor').value = p.makeupColor || '#c2185b';
    $('#productActive').checked = p.active !== false;
    productImages = Array.isArray(p.images) ? p.images.slice() : [];
    productTryOnImage = p.tryOnImage || '';
    renderImagePreview();
    renderTryOnPreview();
    show($('#productCancel'), true);
    $('#productSubmit').textContent = 'Actualizar producto';
  }

  async function saveProduct(e) {
    e.preventDefault();
    const name = $('#productName').value.trim();
    const category = $('#productCategory').value;
    const price = Number($('#productPrice').value);
    if (!name || !category || !(price > 0)) {
      alert('Completa nombre, categoría y precio de venta válido.');
      return;
    }

    const costRaw = parseFloat($('#productCost').value);
    const marginRaw = parseFloat($('#productMargin').value);
    const costPrice = isFinite(costRaw) && costRaw >= 0 ? costRaw : 0;
    const marginPercent = isFinite(marginRaw) && marginRaw >= 0 ? marginRaw : 0;
    const variantType = $('#productVariantType').value === 'modelo' ? 'modelo' : 'color';
    const variants = parseVariants($('#productVariants').value);

    const offerPrice = Number($('#productOfferPrice').value) || 0;
    const inOffer = $('#productInOffer').checked && offerPrice > 0;
    const existing = editingProductId ? products.find(p => p.id === editingProductId) : null;

    const product = {
      id: existing ? existing.id : JameryDB.uid('prod'),
      name,
      category,
      description: $('#productDescription').value.trim(),
      price,
      costPrice,
      marginPercent,
      offerPrice,
      inOffer,
      images: productImages.slice(),
      tryOnImage: productTryOnImage || '',
      stock: Math.max(0, Number($('#productStock').value) || 0),
      stockControl: $('#productStock').value !== '',
      shades: $('#productShades').value.split(',').map(t => t.trim().match(/^(.+?)\s+(#[0-9a-fA-F]{6})$/)).filter(Boolean).map(m => ({ name: m[1], color: m[2] })),
      sizes: $('#productSizes').value.split(',').map(s => s.trim()).filter(Boolean),
      variantType,
      variants,
      colors: variants.map(v => v.name),
      makeupType: $('#productMakeupType').value,
      makeupColor: $('#productMakeupColor').value,
      featured: $('#productFeatured').checked,
      active: $('#productActive').checked,
      createdAt: existing?.createdAt || new Date().toISOString()
    };

    await JameryDB.put('products', product);
    await loadData();
    resetProductForm();
    alert('Producto guardado.');
  }

  /* ---------- Categorías ---------- */
  function renderCategories() {
    const tbody = $('#categoryList');
    if (!tbody) return;
    if (!categories.length) {
      tbody.innerHTML = '<tr><td colspan="4">No hay categorías.</td></tr>';
      return;
    }
    tbody.innerHTML = categories
      .slice().sort((a, b) => a.name.localeCompare(b.name))
      .map(c => `<tr>
        <td>${escapeHtml(c.name)}</td>
        <td>${escapeHtml(c.slug)}</td>
        <td>${c.active !== false ? 'Sí' : 'No'}</td>
        <td class="actions">
          <button type="button" class="btn-small" data-edit-category="${escapeHtml(c.id)}">Editar</button>
          <button type="button" class="btn-small danger" data-delete-category="${escapeHtml(c.id)}">Eliminar</button>
        </td>
      </tr>`).join('');
  }

  function resetCategoryForm() {
    $('#categoryForm')?.reset();
    $('#categoryId').value = '';
    $('#categoryActive').checked = true;
    editingCategoryId = null;
    show($('#categoryCancel'), false);
    $('#categorySubmit').textContent = 'Guardar categoría';
  }

  function editCategory(id) {
    const c = categories.find(x => x.id === id);
    if (!c) return;
    editingCategoryId = id;
    $('#categoryId').value = c.id;
    $('#categoryName').value = c.name || '';
    $('#categorySlug').value = c.slug || '';
    $('#categoryActive').checked = c.active !== false;
    show($('#categoryCancel'), true);
    $('#categorySubmit').textContent = 'Actualizar categoría';
  }

  async function saveCategory(e) {
    e.preventDefault();
    const name = $('#categoryName').value.trim();
    if (!name) return alert('El nombre es obligatorio.');
    const slug = slugify($('#categorySlug').value.trim() || name);
    const existing = editingCategoryId ? categories.find(c => c.id === editingCategoryId) : null;
    const category = {
      id: existing ? existing.id : JameryDB.uid('cat'),
      name,
      slug,
      active: $('#categoryActive').checked
    };
    await JameryDB.put('categories', category);
    await loadData();
    resetCategoryForm();
    alert('Categoría guardada.');
  }

  /* ---------- Redes sociales ---------- */
  function renderSocials() {
    const tbody = $('#socialList');
    if (!tbody) return;
    if (!socials.length) {
      tbody.innerHTML = '<tr><td colspan="6">No hay redes sociales configuradas.</td></tr>';
      return;
    }
    tbody.innerHTML = socials
      .slice().sort((a, b) => (Number(a.order) || 0) - (Number(b.order) || 0))
      .map(s => `<tr>
        <td>${Number(s.order) || 0}</td>
        <td>${escapeHtml(platformLabel(s.platform))}</td>
        <td>${escapeHtml(s.label || '')}</td>
        <td class="url-cell">${escapeHtml(s.url || '')}</td>
        <td>${s.active !== false ? 'Sí' : 'No'}</td>
        <td class="actions">
          <button type="button" class="btn-small" data-edit-social="${escapeHtml(s.id)}">Editar</button>
          <button type="button" class="btn-small danger" data-delete-social="${escapeHtml(s.id)}">Eliminar</button>
        </td>
      </tr>`).join('');
  }

  function resetSocialForm() {
    $('#socialForm')?.reset();
    $('#socialId').value = '';
    $('#socialActive').checked = true;
    $('#socialOrder').value = '0';
    editingSocialId = null;
    show($('#socialCancel'), false);
    $('#socialSubmit').textContent = 'Guardar red social';
  }

  function editSocial(id) {
    const s = socials.find(x => x.id === id);
    if (!s) return;
    editingSocialId = id;
    $('#socialId').value = s.id;
    $('#socialPlatform').value = s.platform || 'otra';
    $('#socialLabel').value = s.label || '';
    $('#socialUrl').value = s.url || '';
    $('#socialOrder').value = s.order ?? 0;
    $('#socialActive').checked = s.active !== false;
    show($('#socialCancel'), true);
    $('#socialSubmit').textContent = 'Actualizar red social';
  }

  async function saveSocial(e) {
    e.preventDefault();
    const platform = $('#socialPlatform').value;
    const url = $('#socialUrl').value.trim();
    if (!validUrl(url)) {
      alert('La URL debe comenzar con http:// o https:// y ser válida.');
      return;
    }
    const label = $('#socialLabel').value.trim() || platformLabel(platform);
    const existing = editingSocialId ? socials.find(s => s.id === editingSocialId) : null;
    const social = {
      id: existing ? existing.id : JameryDB.uid('social'),
      platform,
      label,
      url,
      order: Number($('#socialOrder').value) || 0,
      active: $('#socialActive').checked
    };

    if (existing) {
      socials = socials.map(s => s.id === existing.id ? social : s);
    } else {
      socials.push(social);
    }

    settings.socials = socials;
    await JameryDB.saveSettings(settings);
    await loadData();
    resetSocialForm();
    alert('Red social guardada.');
  }

  /* ---------- Settings ---------- */
  async function saveSettings(e) {
    e.preventDefault();
    const marginRaw = parseFloat($('#storeDefaultMargin').value);
    settings = {
      ...settings,
      storeName: $('#storeNameInput').value.trim() || 'Jamery Store',
      whatsapp: $('#storeWhatsapp').value.replace(/\D/g, ''),
      currency: $('#storeCurrency').value.trim() || '$',
      defaultMargin: isFinite(marginRaw) && marginRaw >= 0 ? marginRaw : 30,
      welcomeText: $('#storeWelcome').value.trim() || 'Compra, disfruta, siempre',
      adminPin: $('#storeAdminPin').value.trim(),
      socials
    };
    await JameryDB.saveSettings(settings);
    fillSettings();
    alert('Configuración guardada.');
  }

  /* ---------- Backup ---------- */
  async function exportBackup() {
    const data = await JameryDB.exportAll();
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `jamery-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  async function importBackup(e) {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    try {
      const text = await file.text();
      const data = JSON.parse(text);
      if (!confirm('Esto reemplazará todos los datos actuales. ¿Continuar?')) return;
      await JameryDB.importAll(data);
      await loadData();
      alert('Copia importada correctamente.');
    } catch (err) {
      alert('No se pudo importar: ' + err.message);
    } finally {
      e.target.value = '';
    }
  }

  /* ---------- Eventos ---------- */
  function bindEvents() {
    $('#pinForm')?.addEventListener('submit', e => {
      e.preventDefault();
      const pin = $('#pinInput').value;
      if (pin === (settings?.adminPin || '')) {
        sessionStorage.setItem('jamery_admin_ok', '1');
        show($('#pinGate'), false);
        show($('#adminApp'), true);
        loadData();
      } else {
        alert('PIN incorrecto.');
      }
    });

    $$('.tab').forEach(btn => {
      btn.addEventListener('click', () => {
        $$('.tab').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        $$('.tab-panel').forEach(p => p.classList.add('hidden'));
        $('#tab-' + btn.dataset.tab)?.classList.remove('hidden');
      });
    });

    $('#productForm')?.addEventListener('submit', saveProduct);
    $('#productCancel')?.addEventListener('click', resetProductForm);

    $('#productCost')?.addEventListener('input', recalcPriceFromCost);
    $('#productMargin')?.addEventListener('input', recalcPriceFromCost);

    $('#productImagesInput')?.addEventListener('change', async e => {
      const files = Array.from(e.target.files || []);
      for (const file of files) {
        try {
          const dataUrl = await resizeImage(file, 1000, 0.82, false);
          productImages.push(dataUrl);
        } catch (err) {
          alert('Imagen omitida: ' + err.message);
        }
      }
      e.target.value = '';
      renderImagePreview();
    });

    $('#productTryOnInput')?.addEventListener('change', async e => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      try {
        productTryOnImage = await resizeImage(file, 1200, 0.92, true);
        renderTryOnPreview();
      } catch (err) {
        alert('Imagen del probador omitida: ' + err.message);
      }
      e.target.value = '';
    });

    $('#productImagesPreview')?.addEventListener('click', e => {
      const btn = e.target.closest('[data-remove-image]');
      if (!btn) return;
      const idx = Number(btn.dataset.removeImage);
      productImages.splice(idx, 1);
      renderImagePreview();
    });

    $('#productTryOnPreview')?.addEventListener('click', e => {
      const btn = e.target.closest('[data-remove-tryon]');
      if (!btn) return;
      productTryOnImage = '';
      renderTryOnPreview();
    });

    $('#productList')?.addEventListener('click', async e => {
      const edit = e.target.closest('[data-edit-product]');
      if (edit) { editProduct(edit.dataset.editProduct); return; }
      const del = e.target.closest('[data-delete-product]');
      if (del) {
        if (!confirm('¿Eliminar este producto?')) return;
        await JameryDB.delete('products', del.dataset.deleteProduct);
        await loadData();
      }
    });

    $('#categoryForm')?.addEventListener('submit', saveCategory);
    $('#categoryCancel')?.addEventListener('click', resetCategoryForm);
    $('#categoryList')?.addEventListener('click', async e => {
      const edit = e.target.closest('[data-edit-category]');
      if (edit) { editCategory(edit.dataset.editCategory); return; }
      const del = e.target.closest('[data-delete-category]');
      if (del) {
        if (!confirm('¿Eliminar esta categoría? Los productos que la usen quedarán con su slug.')) return;
        await JameryDB.delete('categories', del.dataset.deleteCategory);
        await loadData();
      }
    });

    $('#settingsForm')?.addEventListener('submit', saveSettings);

    $('#socialForm')?.addEventListener('submit', saveSocial);
    $('#socialCancel')?.addEventListener('click', resetSocialForm);
    $('#socialList')?.addEventListener('click', async e => {
      const edit = e.target.closest('[data-edit-social]');
      if (edit) { editSocial(edit.dataset.editSocial); return; }
      const del = e.target.closest('[data-delete-social]');
      if (del) {
        if (!confirm('¿Eliminar esta red social?')) return;
        socials = socials.filter(s => s.id !== del.dataset.deleteSocial);
        settings.socials = socials;
        await JameryDB.saveSettings(settings);
        await loadData();
      }
    });

    $('#exportBtn')?.addEventListener('click', exportBackup);
    $('#importInput')?.addEventListener('change', importBackup);
  }

  async function init() {
    await JameryDB.init();
    settings = await JameryDB.getSettings();
    bindEvents();

    if (JameryDB.isFallback()) $('#adminFallback')?.classList.remove('hidden');

    if (settings.adminPin && sessionStorage.getItem('jamery_admin_ok') !== '1') {
      show($('#pinGate'), true);
      show($('#adminApp'), false);
    } else {
      show($('#pinGate'), false);
      show($('#adminApp'), true);
      await loadData();
    }
  }

  document.addEventListener('DOMContentLoaded', init);
})();