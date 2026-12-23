/* Modo en línea (Supabase). Vacío = modo local, como antes. */
(function () {
  'use strict';
  const URL_BASE = 'https://quysbsaygniwiyvowynq.supabase.co';
  const KEY = 'sb_publishable_nsjrwvBM2gtA7VE_f-AMhA_C2jn02gu'; // sb_publishable_...
  if (!URL_BASE || !KEY) return;

  const db = window.JameryDB;
  const isAdmin = () => !!document.getElementById('adminApp');
  let session = JSON.parse(sessionStorage.getItem('jamery_session') || 'null');

  async function auth(grant, body) {
    const r = await fetch(`${URL_BASE}/auth/v1/token?grant_type=${grant}`, {
      method: 'POST',
      headers: { apikey: KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
    if (!r.ok) throw new Error('No se pudo iniciar sesión');
    session = await r.json();
    sessionStorage.setItem('jamery_session', JSON.stringify(session));
  }

  async function api(path, opts = {}, retry = true) {
    const headers = { apikey: KEY, ...opts.headers };
    if (session && isAdmin()) headers.Authorization = 'Bearer ' + session.access_token;
    const r = await fetch(URL_BASE + path, { ...opts, headers });
    if (r.status === 401 && retry && session) {
      await auth('refresh_token', { refresh_token: session.refresh_token });
      return api(path, opts, false);
    }
    if (!r.ok) throw new Error(`Error del servidor (${r.status}): ${await r.text()}`);
    return r;
  }

  const rows = async q => (await api('/rest/v1/' + q)).json();
  const upsert = (table, row) => api('/rest/v1/' + table, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates' },
    body: JSON.stringify(row)
  });
  const idOf = (store, v) => store === 'settings' ? 'store' : v.id;

  async function getAll(store) {
    const list = (await rows(`items?select=data&store=eq.${store}`)).map(r => r.data);
    if (!isAdmin() || store !== 'products') return list;
    const costs = await rows('private_items?select=*');
    return list.map(p => ({ ...p, ...costs.find(c => c.id === p.id)?.data }));
  }

  /* Sube JPEG, PNG o WebP a Supabase Storage conservando su MIME */
  async function upload(src) {
    const m = /^data:(image\/(?:jpeg|jpg|png|webp));base64,/.exec(src || '');
    if (!m) return src;
    const mime = m[1] === 'image/jpg' ? 'image/jpeg' : m[1];
    const ext = mime === 'image/png' ? 'png' : mime === 'image/webp' ? 'webp' : 'jpg';
    const name = crypto.randomUUID() + '.' + ext;
    const blob = await (await fetch(src)).blob();
    await api('/storage/v1/object/fotos/' + name, {
      method: 'POST',
      headers: { 'Content-Type': mime },
      body: blob
    });
    return `${URL_BASE}/storage/v1/object/public/fotos/${name}`;
  }

  async function put(store, value) {
    const { costPrice, marginPercent, adminPin, ...data } = value;
    if (store === 'products') {
      data.images = await Promise.all((data.images || []).map(upload));
      if (data.tryOnImage) data.tryOnImage = await upload(data.tryOnImage);
      await upsert('private_items', { id: data.id, data: { costPrice, marginPercent } });
    }
    await upsert('items', { store, id: idOf(store, data), data });
    return value;
  }

  async function remove(store, id) {
    await api(`/rest/v1/items?store=eq.${store}&id=eq.${encodeURIComponent(id)}`, { method: 'DELETE' });
    if (store === 'products') {
      await api('/rest/v1/private_items?id=eq.' + encodeURIComponent(id), { method: 'DELETE' });
    }
  }

  async function getSettings() {
    const [s] = await getAll('settings');
    return {
      key: 'store',
      storeName: 'Jamery Store',
      currency: 'S/',
      welcomeText: 'Compra, disfruta, siempre.',
      whatsapp: '',
      ...s,
      adminPin: '',
      socials: s?.socials || []
    };
  }

  async function exportAll() {
    return {
      app: 'Jamery Store',
      version: 1,
      categories: await getAll('categories'),
      products: await getAll('products'),
      settings: await getSettings()
    };
  }

  async function importAll(d) {
    if (!Array.isArray(d?.categories) || !Array.isArray(d?.products)) throw new Error('Backup inválido');
    for (const store of ['categories', 'products']) {
      const old = await getAll(store);
      for (const v of d[store]) await put(store, v);
      for (const v of old) if (!d[store].some(n => n.id === v.id)) await remove(store, v.id);
    }
    await put('settings', { ...d.settings, key: 'store' });
  }

  function login() {
    return new Promise(done => {
      const box = document.createElement('div');
      box.className = 'modal';
      box.innerHTML = '<form class="modal-card card checkout-form"><h2>Acceso de la tienda</h2><label>Correo<input type="email" required></label><label>Contraseña<input type="password" required></label><button class="btn btn-primary">Entrar</button></form>';
      box.firstChild.onsubmit = async e => {
        e.preventDefault();
        const [email, password] = [...box.querySelectorAll('input')].map(i => i.value);
        try {
          await auth('password', { email, password });
          box.remove();
          done();
        } catch (err) {
          alert(err.message);
        }
      };
      document.body.append(box);
    });
  }

  if (isAdmin()) {
    window.addEventListener('unhandledrejection', e => alert(e.reason.message));
  }

  Object.assign(db, {
    init: async () => { if (isAdmin() && !session) await login(); },
    getAll,
    put,
    delete: remove,
    getSettings,
    saveSettings: s => put('settings', { ...s, key: 'store' }),
    exportAll,
    importAll
  });

  /* Puente para el probador con IA.
     La API key de Gemini vive SOLO en la Edge Function de Supabase. */
  window.JameryAI = {
    enabled: true,
    tryOn: async ({ personImage, garmentImage, prompt }) => {
      const r = await fetch(`${URL_BASE}/functions/v1/tryon`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: KEY,
          Authorization: `Bearer ${KEY}`
        },
        body: JSON.stringify({ personImage, garmentImage, prompt })
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) {
        const msg = typeof data.error === 'string'
          ? data.error
          : (data.error?.message || JSON.stringify(data.error || data));
        throw new Error(msg || `Error ${r.status}`);
      }
      if (!data.image) throw new Error('La IA no devolvió imagen');
      return data.image;
    }
  };
})();
