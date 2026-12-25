/* Jamery Store - Panel de administración */
(function () {
  'use strict';

  const $ = (s, root = document) => root.querySelector(s);
  const $$ = (s, root = document) => Array.from(root.querySelectorAll(s));
  const ui = window.JameryUI;

  let settings = null;
  let categories = [];
  let products = [];
  let socials = [];
  let productImages = [];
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

  function setVal(id, val) {
    const el = $('#' + id);
    if (el) el.value = val ?? '';
  }
  function setCheck(id, val) {
    const el = $('#' + id);
    if (el) el.checked = !!val;
  }

  function money(n) {
    const cur = settings?.currency || '$';
    return `${cur} ${Number(n || 0).toFixed(2)}`;
  }

  function resizeImage(file, max = 1000, quality = 0.82) {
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
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL('image/jpeg', quality));
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  function formatDescription(text) {
    if (!text) return '';
    let s = escapeHtml(text);
    s = s.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
    s = s.replace(/(^|[\s(])_(.+?)_(?=[\s.,;:!?)]|$)/g, '$1<em>$2</em>');
    s = s.replace(/(^|[\s(])\*(?!\*)(.+?)\*(?=[\s.,;:!?)]|$)/g, '$1<em>$2</em>');
    const lines = s.split(/\r?\n/);
    const html = lines.map(line => {
      const t = line.trim();
      if (!t) return '<br>';
      if (/^[•\-\*]\s+/.test(t)) return `<div class="desc-li">${t.replace(/^[•\-\*]\s+/, '• ')}</div>`;
      return `<div>${t}</div>`;
    }).join('');
    return `<div class="product-description">${html}</div>`;
  }

  function updateDescriptionPreview() {
    const ta = $('#productDescription');
    const prev = $('#descriptionPreview');
    if (!ta || !prev) return;
    prev.innerHTML = formatDescription(ta.value) || '<span class="muted small">Sin descripción...</span>';
  }

  function insertTextAtCursor(ta, text) {
    if (!ta) return;
    const start = ta.selectionStart ?? ta.value.length;
    const end = ta.selectionEnd ?? ta.value.length;
    const before = ta.value.slice(0, start);
    const after = ta.value.slice(end);
    ta.value = before + text + after;
    const pos = start + text.length;
    ta.selectionStart = ta.selectionEnd = pos;
    ta.focus();
    updateDescriptionPreview();
  }

  function wrapSelection(ta, prefix, suffix) {
    if (!ta) return;
    const start = ta.selectionStart ?? 0;
    const end = ta.selectionEnd ?? 0;
    const sel = ta.value.slice(start, end) || 'texto';
    const before = ta.value.slice(0, start);
    const after = ta.value.slice(end);
    ta.value = before + prefix + sel + suffix + after;
    ta.selectionStart = start + prefix.length;
    ta.selectionEnd = start + prefix.length + sel.length;
    ta.focus();
    updateDescriptionPreview();
  }

  function isNewProduct(p) {
    if (!p) return false;
    const days = Number(settings?.newDays ?? 14);
    if (!(days > 0) || !p.createdAt) return false;
    const created = new Date(p.createdAt).getTime();
    if (!isFinite(created)) return false;
    return (Date.now() - created) / 86400000 <= days;
  }

  function isSoldOutProduct(p) {
    if (!p) return true;
    return p.soldOut === true || (p.stockControl && Number(p.stock) <= 0);
  }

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
        const qty = parseInt(parts[2], 10);
        return qty >= 0 ? { name, imageIndex, stock: qty } : { name, imageIndex };
      })
      .filter(v => v.name);
  }

  function formatVariants(p) {
    const list = Array.isArray(p.variants) && p.variants.length
      ? p.variants
      : (Array.isArray(p.colors) ? p.colors.map((name, i) => ({ name, imageIndex: i })) : []);
    return list.map((v, i) => {
      const idx = Number.isInteger(Number(v.imageIndex)) ? Number(v.imageIndex) : i;
      return `${v.name}|${idx + 1}${Number.isInteger(v.stock) ? '|' + v.stock : ''}`;
    }).join(', ');
  }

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

    setVal('storeNameInput', settings.storeName || '');
    setVal('storeWhatsapp', settings.whatsapp || '');
    setVal('storeCurrency', settings.currency || '$');
    setVal('storeDefaultMargin', settings.defaultMargin ?? 30);
    setVal('storeNewDays', settings.newDays ?? 14);
    setVal('storeWelcome', settings.welcomeText || 'Compra, disfruta, siempre');
    setVal('storeAdminPin', settings.adminPin || '');
  }

  function populateCategorySelect() {
    const sel = $('#productCategory');
    if (!sel) return;
    const current = sel.value;
    const opts = categories
      .slice()
      .sort((a, b) => (Number(a.order) || 9999) - (Number(b.order) || 9999) || a.name.localeCompare(b.name))
      .map(c => `<option value="${escapeHtml(c.slug)}">${escapeHtml(c.name)}</option>`)
      .join('');
    sel.innerHTML = opts || '<option value="">Crea una categoría primero</option>';
    if (current && Array.from(sel.options).some(o => o.value === current)) sel.value = current;
  }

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

  function renderProducts() {
    const tbody = $('#productList');
    if (!tbody) return;
    if (!products.length) {
      tbody.innerHTML = '<tr><td colspan="9">No hay productos.</td></tr>';
      return;
    }
    const sorted = products.slice().sort((a, b) =>
      (Number(a.order) || 9999) - (Number(b.order) || 9999) ||
      String(b.createdAt).localeCompare(String(a.createdAt))
    );
    tbody.innerHTML = sorted.map(p => {
      const cost = (p.costPrice != null && p.costPrice !== '') ? money(p.costPrice) : '—';
      const margin = (p.marginPercent != null && p.marginPercent !== '') ? `${Number(p.marginPercent).toFixed(0)}%` : '—';
      const soldOut = isSoldOutProduct(p);
      const isNew = isNewProduct(p);
      return `
      <tr>
        <td>${Number(p.order) || 0}</td>
        <td><img class="table-thumb" src="${escapeHtml((p.images && p.images[0]) || '')}" alt=""></td>
        <td>
          ${escapeHtml(p.name)}
          <div class="table-badges">
            ${isNew ? '<span class="badge new">Nuevo</span>' : ''}
            ${soldOut ? '<span class="badge soldout">Agotado</span>' : ''}
          </div>
        </td>
        <td>${escapeHtml(p.category)}</td>
        <td>${cost} / ${margin}</td>
        <td>${money(p.price)}</td>
        <td>${p.inOffer ? money(p.offerPrice) : '—'}</td>
        <td>${p.active !== false ? 'Sí' : 'No'}</td>
        <td class="actions">
          <button type="button" class="btn-small" data-edit-product="${escapeHtml(p.id)}">Editar</button>
          <button type="button" class="btn-small" data-duplicate-product="${escapeHtml(p.id)}">Duplicar</button>
          <button type="button" class="btn-small" data-toggle-soldout="${escapeHtml(p.id)}">${soldOut ? 'Disponible' : 'Agotado'}</button>
          <button type="button" class="btn-small danger" data-delete-product="${escapeHtml(p.id)}">Eliminar</button>
        </td>
      </tr>`;
    }).join('');
  }

  function resetProductForm() {
    JameryVideo.set('');
    setTimeout(() => JameryStock.render());
    const form = $('#productForm');
    if (form) form.reset();
    setVal('productId', '');
    setCheck('productActive', true);
    setCheck('productSoldOut', false);
    setVal('productCost', '');
    setVal('productMargin', settings?.defaultMargin ?? 30);
    setVal('productOrder', 0);
    setVal('productVariantType', 'color');
    const ta = $('#productDescription');
    if (ta) ta.value = '';
    updateDescriptionPreview();
    productImages = [];
    editingProductId = null;
    renderImagePreview();
    show($('#productCancel'), false);
    const submit = $('#productSubmit');
    if (submit) submit.textContent = 'Guardar producto';
  }

  function editProduct(id) {
    const p = products.find(x => x.id === id);
    if (!p) return;
    editingProductId = id;
    setVal('productId', p.id);
    setVal('productName', p.name || '');
    setVal('productCategory', p.category || '');
    setVal('productDescription', p.description || '');
    updateDescriptionPreview();
    setVal('productCost', (p.costPrice != null && p.costPrice !== '') ? p.costPrice : '');
    setVal('productMargin', (p.marginPercent != null && p.marginPercent !== '') ? p.marginPercent : (settings?.defaultMargin ?? 30));
    setVal('productPrice', p.price ?? '');
    setVal('productOfferPrice', p.offerPrice ?? '');
    setCheck('productInOffer', p.inOffer);
    setVal('productStock', (p.stockControl || p.stock > 0) ? (p.stock ?? '') : '');
    setVal('productSizes', Array.isArray(p.sizes) ? p.sizes.join(', ') : '');
    setVal('productVariantType', (p.variantType === 'modelo' || p.variantType === 'model') ? 'modelo' : 'color');
    setVal('productVariants', formatVariants(p));
    JameryStock.render();
    setVal('productOrder', p.order ?? 0);
    setCheck('productFeatured', p.featured);
    setCheck('productActive', p.active !== false);
    setCheck('productSoldOut', p.soldOut === true);
    productImages = Array.isArray(p.images) ? p.images.slice() : [];
    JameryVideo.set(p.video);
    renderImagePreview();
    show($('#productCancel'), true);
    const submit = $('#productSubmit');
    if (submit) submit.textContent = 'Actualizar producto';
  }

  async function duplicateProduct(id) {
    const p = products.find(x => x.id === id);
    if (!p) return;
    const copy = {
      ...p,
      id: JameryDB.uid('prod'),
      name: `${p.name} (copia)`,
      images: Array.isArray(p.images) ? p.images.slice() : [],
      order: (Number(p.order) || 0) + 1,
      createdAt: new Date().toISOString()
    };
    await JameryDB.put('products', copy);
    await loadData();
    ui.toast('Producto duplicado');
  }

  async function saveProduct(e) {
    e.preventDefault();
    const name = ($('#productName')?.value || '').trim();
    const category = $('#productCategory')?.value || '';
    const price = Number($('#productPrice')?.value);
    if (!name || !category || !(price > 0)) {
      return ui.alert('Completa nombre, categoría y precio de venta válido.');
    }

    const costRaw = parseFloat($('#productCost')?.value);
    const marginRaw = parseFloat($('#productMargin')?.value);
    const costPrice = isFinite(costRaw) && costRaw >= 0 ? costRaw : 0;
    const marginPercent = isFinite(marginRaw) && marginRaw >= 0 ? marginRaw : 0;
    const variantType = $('#productVariantType')?.value === 'modelo' ? 'modelo' : 'color';
    const variants = parseVariants($('#productVariants')?.value);

    const offerPrice = Number($('#productOfferPrice')?.value) || 0;
    const inOffer = !!$('#productInOffer')?.checked && offerPrice > 0;
    const existing = editingProductId ? products.find(p => p.id === editingProductId) : null;

    const product = {
      id: existing ? existing.id : JameryDB.uid('prod'),
      name,
      category,
      description: ($('#productDescription')?.value || '').trim(),
      price,
      costPrice,
      marginPercent,
      offerPrice,
      inOffer,
      images: productImages.slice(),
      video: JameryVideo.get(),
      stock: Math.max(0, Number($('#productStock')?.value) || 0),
      stockControl: ($('#productStock')?.value || '') !== '',
      soldOut: !!$('#productSoldOut')?.checked,
      shades: Array.isArray(existing?.shades) ? existing.shades : [],
      sizes: ($('#productSizes')?.value || '').split(',').map(s => s.trim()).filter(Boolean),
      variantType,
      variants,
      colors: variants.map(v => v.name),
      order: Number($('#productOrder')?.value) || 0,
      featured: !!$('#productFeatured')?.checked,
      active: !!$('#productActive')?.checked,
      createdAt: existing?.createdAt || new Date().toISOString()
    };

    await JameryDB.put('products', product);
    await loadData();
    resetProductForm();
    ui.toast('Producto guardado');
  }

  function renderCategories() {
    const tbody = $('#categoryList');
    if (!tbody) return;
    if (!categories.length) {
      tbody.innerHTML = '<tr><td colspan="5">No hay categorías.</td></tr>';
      return;
    }
    tbody.innerHTML = categories
      .slice().sort((a, b) => (Number(a.order) || 9999) - (Number(b.order) || 9999) || a.name.localeCompare(b.name))
      .map(c => `<tr>
        <td>${Number(c.order) || 0}</td>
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
    setVal('categoryId', '');
    setVal('categoryOrder', 0);
    setCheck('categoryActive', true);
    editingCategoryId = null;
    show($('#categoryCancel'), false);
    const submit = $('#categorySubmit');
    if (submit) submit.textContent = 'Guardar categoría';
  }

  function editCategory(id) {
    const c = categories.find(x => x.id === id);
    if (!c) return;
    editingCategoryId = id;
    setVal('categoryId', c.id);
    setVal('categoryName', c.name || '');
    setVal('categorySlug', c.slug || '');
    setVal('categoryOrder', c.order ?? 0);
    setCheck('categoryActive', c.active !== false);
    show($('#categoryCancel'), true);
    const submit = $('#categorySubmit');
    if (submit) submit.textContent = 'Actualizar categoría';
  }

  async function saveCategory(e) {
    e.preventDefault();
    const name = ($('#categoryName')?.value || '').trim();
    if (!name) return ui.alert('El nombre es obligatorio.');
    const slug = slugify(($('#categorySlug')?.value || '').trim() || name);
    const existing = editingCategoryId ? categories.find(c => c.id === editingCategoryId) : null;
    const category = {
      id: existing ? existing.id : JameryDB.uid('cat'),
      name,
      slug,
      order: Number($('#categoryOrder')?.value) || 0,
      active: !!$('#categoryActive')?.checked
    };
    await JameryDB.put('categories', category);
    await loadData();
    resetCategoryForm();
    ui.toast('Categoría guardada');
  }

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
    setVal('socialId', '');
    setCheck('socialActive', true);
    setVal('socialOrder', 0);
    editingSocialId = null;
    show($('#socialCancel'), false);
    const submit = $('#socialSubmit');
    if (submit) submit.textContent = 'Guardar red social';
  }

  function editSocial(id) {
    const s = socials.find(x => x.id === id);
    if (!s) return;
    editingSocialId = id;
    setVal('socialId', s.id);
    setVal('socialPlatform', s.platform || 'otra');
    setVal('socialLabel', s.label || '');
    setVal('socialUrl', s.url || '');
    setVal('socialOrder', s.order ?? 0);
    setCheck('socialActive', s.active !== false);
    show($('#socialCancel'), true);
    const submit = $('#socialSubmit');
    if (submit) submit.textContent = 'Actualizar red social';
  }

  async function saveSocial(e) {
    e.preventDefault();
    const platform = $('#socialPlatform')?.value || 'otra';
    const url = ($('#socialUrl')?.value || '').trim();
    if (!validUrl(url)) {
      return ui.alert('La URL debe comenzar con http:// o https:// y ser válida.');
    }
    const label = ($('#socialLabel')?.value || '').trim() || platformLabel(platform);
    const existing = editingSocialId ? socials.find(s => s.id === editingSocialId) : null;
    const social = {
      id: existing ? existing.id : JameryDB.uid('social'),
      platform,
      label,
      url,
      order: Number($('#socialOrder')?.value) || 0,
      active: !!$('#socialActive')?.checked
    };

    if (existing) socials = socials.map(s => s.id === existing.id ? social : s);
    else socials.push(social);

    settings.socials = socials;
    await JameryDB.saveSettings(settings);
    await loadData();
    resetSocialForm();
    ui.toast('Red social guardada');
  }

  async function saveSettings(e) {
    e.preventDefault();
    const marginRaw = parseFloat($('#storeDefaultMargin')?.value);
    const newDaysRaw = parseInt($('#storeNewDays')?.value, 10);
    settings = {
      ...settings,
      storeName: ($('#storeNameInput')?.value || '').trim() || 'Jamery Store',
      whatsapp: ($('#storeWhatsapp')?.value || '').replace(/\D/g, ''),
      currency: ($('#storeCurrency')?.value || '').trim() || '$',
      defaultMargin: isFinite(marginRaw) && marginRaw >= 0 ? marginRaw : 30,
      newDays: isFinite(newDaysRaw) && newDaysRaw >= 0 ? newDaysRaw : 14,
      welcomeText: ($('#storeWelcome')?.value || '').trim() || 'Compra, disfruta, siempre',
      adminPin: ($('#storeAdminPin')?.value || '').trim(),
      socials
    };
    await JameryDB.saveSettings(settings);
    fillSettings();
    ui.toast('Configuración guardada');
  }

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
      const ok = await ui.confirm('Esto reemplazará todos los datos actuales. ¿Continuar?', 'Importar copia');
      if (!ok) return;
      await JameryDB.importAll(data);
      await loadData();
      ui.alert('Copia importada correctamente.', 'Listo');
    } catch (err) {
      ui.alert('No se pudo importar: ' + err.message, 'Error');
    } finally {
      e.target.value = '';
    }
  }

  function bindEvents() {
    $('#pinForm')?.addEventListener('submit', async e => {
      e.preventDefault();
      const pin = $('#pinInput')?.value || '';
      if (pin === (settings?.adminPin || '')) {
        sessionStorage.setItem('jamery_admin_ok', '1');
        show($('#pinGate'), false);
        show($('#adminApp'), true);
        await loadData();
      } else {
        ui.alert('PIN incorrecto.', 'Acceso denegado');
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

    $('#productDescription')?.addEventListener('input', updateDescriptionPreview);
    $('.desc-toolbar')?.addEventListener('click', e => {
      const btn = e.target.closest('button');
      if (!btn) return;
      const ta = $('#productDescription');
      if (!ta) return;
      if (btn.dataset.format === 'bold') wrapSelection(ta, '**', '**');
      if (btn.dataset.format === 'italic') wrapSelection(ta, '_', '_');
      if (btn.dataset.format === 'bullet') insertTextAtCursor(ta, '\n• ');
      if (btn.dataset.emoji) insertTextAtCursor(ta, btn.dataset.emoji);
    });

    $('#productCost')?.addEventListener('input', recalcPriceFromCost);
    $('#productMargin')?.addEventListener('input', recalcPriceFromCost);

    $('#productImagesInput')?.addEventListener('change', async e => {
      const files = Array.from(e.target.files || []);
      for (const file of files) {
        try {
          const dataUrl = await resizeImage(file, 1000, 0.82);
          productImages.push(dataUrl);
        } catch (err) {
          ui.alert('Imagen omitida: ' + err.message, 'Aviso');
        }
      }
      e.target.value = '';
      renderImagePreview();
    });

    $('#productImagesPreview')?.addEventListener('click', e => {
      const btn = e.target.closest('[data-remove-image]');
      if (!btn) return;
      const idx = Number(btn.dataset.removeImage);
      productImages.splice(idx, 1);
      renderImagePreview();
    });

    $('#productList')?.addEventListener('click', async e => {
      const dup = e.target.closest('[data-duplicate-product]');
      if (dup) { await duplicateProduct(dup.dataset.duplicateProduct); return; }

      const toggle = e.target.closest('[data-toggle-soldout]');
      if (toggle) {
        const p = products.find(x => x.id === toggle.dataset.toggleSoldout);
        if (!p) return;
        const currentlySoldOut = isSoldOutProduct(p);
        if (currentlySoldOut) {
          p.soldOut = false;
          if (p.stockControl && Number(p.stock) <= 0) p.stock = 1;
        } else {
          p.soldOut = true;
        }
        await JameryDB.put('products', p);
        await loadData();
        ui.toast(currentlySoldOut ? 'Marcado como disponible' : 'Marcado como agotado');
        return;
      }

      const edit = e.target.closest('[data-edit-product]');
      if (edit) { editProduct(edit.dataset.editProduct); return; }

      const del = e.target.closest('[data-delete-product]');
      if (del) {
        const ok = await ui.confirm('¿Eliminar este producto permanentemente?', 'Eliminar producto');
        if (!ok) return;
        await JameryDB.delete('products', del.dataset.deleteProduct);
        await loadData();
        ui.toast('Producto eliminado');
      }
    });

    $('#categoryForm')?.addEventListener('submit', saveCategory);
    $('#categoryCancel')?.addEventListener('click', resetCategoryForm);
    $('#categoryList')?.addEventListener('click', async e => {
      const edit = e.target.closest('[data-edit-category]');
      if (edit) { editCategory(edit.dataset.editCategory); return; }
      const del = e.target.closest('[data-delete-category]');
      if (del) {
        const ok = await ui.confirm('¿Eliminar esta categoría? Los productos que la usen conservarán su slug.', 'Eliminar categoría');
        if (!ok) return;
        await JameryDB.delete('categories', del.dataset.deleteCategory);
        await loadData();
        ui.toast('Categoría eliminada');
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
        const ok = await ui.confirm('¿Eliminar esta red social?', 'Eliminar red social');
        if (!ok) return;
        socials = socials.filter(s => s.id !== del.dataset.deleteSocial);
        settings.socials = socials;
        await JameryDB.saveSettings(settings);
        await loadData();
        ui.toast('Red social eliminada');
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
