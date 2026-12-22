/* Jamery Store - Capa de persistencia
   IndexedDB principal + fallback localStorage.
   Expone window.JameryDB para poder migrar después a backend. */
(function () {
  'use strict';

  const DB_NAME = 'jamery_store_db';
  const DB_VERSION = 1;
  const FALLBACK_KEY = 'jamery_store_fallback_v1';

  let dbPromise = null;
  let fallback = false;

  const DEFAULT_SETTINGS = {
    key: 'store',
    storeName: 'Jamery Store',
    whatsapp: '',
    currency: '$',
    welcomeText: 'Compra, disfruta, siempre.',
    adminPin: '',
    socials: []
  };

  function uid(prefix = 'id') {
    if (window.crypto && crypto.randomUUID) return `${prefix}_${crypto.randomUUID()}`;
    return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
  }

  function escapeXml(s) {
    return String(s ?? '').replace(/[<>&"']/g, c => ({
      '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;'
    }[c]));
  }

  function seedImage(text, bg, fg) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="800">
      <rect width="100%" height="100%" fill="${bg}"/>
      <text x="50%" y="50%" font-family="Arial, sans-serif" font-size="64"
        fill="${fg}" text-anchor="middle" dominant-baseline="middle">${escapeXml(text)}</text>
    </svg>`;
    return 'data:image/svg+xml;charset=UTF-8,' + encodeURIComponent(svg);
  }

  const DEFAULT_CATEGORIES = [
    { id: 'cat_maquillaje', name: 'Maquillaje', slug: 'maquillaje', active: true },
    { id: 'cat_vestidos', name: 'Vestidos', slug: 'vestidos', active: true },
    { id: 'cat_ropa', name: 'Ropa', slug: 'ropa', active: true },
    { id: 'cat_relojes', name: 'Relojes', slug: 'relojes', active: true },
    { id: 'cat_tomatodos', name: 'Tomatodos', slug: 'tomatodos', active: true }
  ];

  const DEFAULT_PRODUCTS = [
    {
      id: 'prod_labial', name: 'Labial Mate Beso Rosa', category: 'maquillaje',
      description: 'Labial de larga duración con acabado mate y tono rosa intenso.',
      price: 12.99, offerPrice: 9.99, inOffer: true,
      images: [seedImage('Labial', '#F8BBD0', '#E91E8A')],
      stock: 20, sizes: [], colors: ['Rosa'], featured: true, active: true,
      createdAt: new Date().toISOString()
    },
    {
      id: 'prod_vestido', name: 'Vestido Floral Aurora', category: 'vestidos',
      description: 'Vestido ligero floral ideal para día o noche. Diseño original Jamery.',
      price: 39.99, offerPrice: 29.99, inOffer: true,
      images: [seedImage('Vestido', '#FCE4EC', '#C21875')],
      stock: 8, sizes: ['S', 'M', 'L'], colors: ['Rosa'], featured: true, active: true,
      createdAt: new Date().toISOString()
    },
    {
      id: 'prod_reloj', name: 'Reloj Dorado Clásico', category: 'relojes',
      description: 'Reloj elegante con detalles dorados y correa ajustable.',
      price: 49.99, offerPrice: 0, inOffer: false,
      images: [seedImage('Reloj', '#D4AF37', '#333333')],
      stock: 5, sizes: [], colors: ['Dorado'], featured: false, active: true,
      createdAt: new Date().toISOString()
    },
    {
      id: 'prod_tomatodo', name: 'Tomatodo Acero Jamery', category: 'tomatodos',
      description: 'Tomatodo de acero inoxidable, mantiene la temperatura por horas.',
      price: 18.50, offerPrice: 0, inOffer: false,
      images: [seedImage('Tomatodo', '#BDBDBD', '#121212')],
      stock: 15, sizes: [], colors: ['Gris'], featured: false, active: true,
      createdAt: new Date().toISOString()
    }
  ];

  function requestToPromise(req) {
    return new Promise((resolve, reject) => {
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  function openDB() {
    return new Promise((resolve, reject) => {
      if (!('indexedDB' in window)) {
        reject(new Error('IndexedDB no disponible'));
        return;
      }
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains('categories')) {
          db.createObjectStore('categories', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('products')) {
          db.createObjectStore('products', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('settings')) {
          db.createObjectStore('settings', { keyPath: 'key' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error || new Error('Error abriendo IndexedDB'));
      req.onblocked = () => reject(new Error('IndexedDB bloqueada'));
    });
  }

  async function getDB() {
    if (fallback) throw new Error('Usando fallback localStorage');
    if (!dbPromise) {
      dbPromise = openDB().catch(err => {
        fallback = true;
        ensureFallback();
        throw err;
      });
    }
    return dbPromise;
  }

  function ensureFallback() {
    let data = null;
    try { data = JSON.parse(localStorage.getItem(FALLBACK_KEY) || 'null'); } catch (_) {}
    if (!data || !Array.isArray(data.categories) || !Array.isArray(data.products) || !Array.isArray(data.settings)) {
      data = { categories: [], products: [], settings: [] };
      localStorage.setItem(FALLBACK_KEY, JSON.stringify(data));
    }
    return data;
  }

  async function getAll(store) {
    if (fallback) return ensureFallback()[store] || [];
    const db = await getDB();
    const tx = db.transaction(store, 'readonly');
    return requestToPromise(tx.objectStore(store).getAll());
  }

  async function get(store, key) {
    if (fallback) {
      const arr = ensureFallback()[store] || [];
      return arr.find(item => (store === 'settings' ? item.key : item.id) === key) || null;
    }
    const db = await getDB();
    const tx = db.transaction(store, 'readonly');
    return requestToPromise(tx.objectStore(store).get(key));
  }

  async function put(store, value) {
    if (fallback) {
      const data = ensureFallback();
      const arr = data[store] || (data[store] = []);
      const key = store === 'settings' ? (value.key || 'store') : value.id;
      const idx = arr.findIndex(item => (store === 'settings' ? item.key : item.id) === key);
      const record = store === 'settings' ? { ...value, key } : value;
      if (idx >= 0) arr[idx] = record; else arr.push(record);
      localStorage.setItem(FALLBACK_KEY, JSON.stringify(data));
      return record;
    }
    const db = await getDB();
    const tx = db.transaction(store, 'readwrite');
    await requestToPromise(tx.objectStore(store).put(value));
    return value;
  }

  async function remove(store, key) {
    if (fallback) {
      const data = ensureFallback();
      data[store] = (data[store] || []).filter(item =>
        (store === 'settings' ? item.key : item.id) !== key
      );
      localStorage.setItem(FALLBACK_KEY, JSON.stringify(data));
      return;
    }
    const db = await getDB();
    const tx = db.transaction(store, 'readwrite');
    await requestToPromise(tx.objectStore(store).delete(key));
  }

  async function clearStore(store) {
    if (fallback) {
      const data = ensureFallback();
      data[store] = [];
      localStorage.setItem(FALLBACK_KEY, JSON.stringify(data));
      return;
    }
    const db = await getDB();
    const tx = db.transaction(store, 'readwrite');
    await requestToPromise(tx.objectStore(store).clear());
  }

  async function getSettings() {
    const s = await get('settings', 'store');
    return {
      ...DEFAULT_SETTINGS,
      ...(s || {}),
      key: 'store',
      socials: Array.isArray(s && s.socials) ? s.socials : []
    };
  }

  async function saveSettings(settings) {
    const value = {
      ...DEFAULT_SETTINGS,
      ...settings,
      key: 'store',
      socials: Array.isArray(settings && settings.socials) ? settings.socials : []
    };
    return put('settings', value);
  }

  async function seedIfEmpty() {
    const cats = await getAll('categories');
    if (!cats.length) {
      for (const c of DEFAULT_CATEGORIES) await put('categories', c);
    }
    const prods = await getAll('products');
    if (!prods.length) {
      for (const p of DEFAULT_PRODUCTS) await put('products', p);
    }
    const s = await get('settings', 'store');
    if (!s) await put('settings', { ...DEFAULT_SETTINGS, socials: [] });
  }

  async function init() {
    try {
      await getDB();
    } catch (err) {
      fallback = true;
      ensureFallback();
      console.warn('IndexedDB no disponible. Usando localStorage.', err);
    }
    await seedIfEmpty();
  }

  async function exportAll() {
    return {
      app: 'Jamery Store',
      version: 1,
      exportedAt: new Date().toISOString(),
      categories: await getAll('categories'),
      products: await getAll('products'),
      settings: await getSettings()
    };
  }

  async function importAll(data) {
    if (!data || !Array.isArray(data.categories) || !Array.isArray(data.products)) {
      throw new Error('Backup inválido: faltan categories o products');
    }
    await clearStore('categories');
    await clearStore('products');
    await clearStore('settings');
    for (const c of data.categories) await put('categories', c);
    for (const p of data.products) await put('products', p);
    const s = data.settings && typeof data.settings === 'object' ? data.settings : {};
    await put('settings', {
      ...DEFAULT_SETTINGS,
      ...s,
      key: 'store',
      socials: Array.isArray(s.socials) ? s.socials : []
    });
  }

  window.JameryDB = {
    init,
    getAll,
    get,
    put,
    delete: remove,
    clearStore,
    getSettings,
    saveSettings,
    exportAll,
    importAll,
    uid,
    isFallback: () => fallback
  };
})();