/* Probador de maquillaje. La foto se analiza en el dispositivo (MediaPipe); no se sube. */
(function () {
  'use strict';
  const CDN = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14';
  const MODEL = 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';
  const OUTER = [61,185,40,39,37,0,267,269,270,409,291,375,321,405,314,17,84,181,91,146];
  const INNER = [78,191,80,81,82,13,312,311,310,415,308,324,318,402,317,14,87,178,88,95];
  const $ = id => document.getElementById(id);
  let detector, photo, face, type, job = 0;

  function typeOf(p) {
    if (p.makeupType) return p.makeupType === 'none' ? '' : p.makeupType;
    if (p.category !== 'maquillaje') return '';
    return /labial/i.test(p.name) ? 'lips' : /rubor/i.test(p.name) ? 'blush' : '';
  }

  function loadDetector() {
    detector ||= (async () => {
      const v = await import(CDN + '/vision_bundle.mjs');
      const files = await v.FilesetResolver.forVisionTasks(CDN + '/wasm');
      return v.FaceLandmarker.createFromOptions(files, { baseOptions: { modelAssetPath: MODEL }, runningMode: 'IMAGE', numFaces: 1 });
    })().catch(err => { detector = null; throw err; });
    return detector;
  }

  function draw() {
    const c = $('makeupCanvas'), ctx = c.getContext('2d');
    if (!photo) { ctx.clearRect(0, 0, c.width, c.height); return; }
    ctx.drawImage(photo, 0, 0, c.width, c.height);
    if (!face || $('makeupOriginal').checked) return;

    const color = $('makeupColor').value, k = Number($('makeupIntensity').value);
    const pt = i => [face[i].x * c.width, face[i].y * c.height];
    const width = Math.hypot(pt(454)[0] - pt(234)[0], pt(454)[1] - pt(234)[1]);
    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    if (type === 'lips') {
      ctx.globalAlpha = k;
      ctx.filter = `blur(${Math.max(1, width * 0.004)}px)`;
      ctx.fillStyle = color;
      ctx.beginPath();
      [OUTER, INNER].forEach(ring => {
        ring.forEach((i, n) => n ? ctx.lineTo(...pt(i)) : ctx.moveTo(...pt(i)));
        ctx.closePath();
      });
      ctx.fill('evenodd'); // deja libres los dientes
    } else {
      ctx.globalAlpha = k * 0.7;
      [50, 280].forEach(i => {
        const [x, y] = pt(i), r = width * 0.17;
        const g = ctx.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, color); g.addColorStop(1, color + '00');
        ctx.fillStyle = g;
        ctx.fillRect(x - r, y - r, r * 2, r * 2);
      });
    }
    ctx.restore();
  }

  async function handlePhoto(e) {
    const file = e.target.files[0];
    if (!file) return;
    const current = ++job, status = $('makeupStatus');
    const url = URL.createObjectURL(file);
    try {
      const img = new Image(); img.src = url; await img.decode();
      if (current !== job) return;
      const c = $('makeupCanvas'), s = Math.min(1, 1200 / Math.max(img.width, img.height));
      c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
      photo = img; face = null; draw();
      status.textContent = 'Buscando el rostro… la primera vez puede tardar.';
      const found = (await loadDetector()).detect(c).faceLandmarks[0];
      if (current !== job) return;
      face = found; draw();
      status.textContent = face ? 'Listo. Ajusta la intensidad a tu gusto.' : 'No encontramos un rostro. Usa una foto de frente y con buena luz.';
    } catch (err) {
      console.error(err);
      if (current === job) status.textContent = 'No se pudo preparar el probador. Revisa tu conexión y vuelve a elegir la foto.';
    } finally { URL.revokeObjectURL(url); }
  }

  function open(p) {
    job++; type = typeOf(p); photo = face = null;
    $('makeupPhoto').value = ''; $('makeupOriginal').checked = false;
    $('makeupColor').value = p.makeupColor || (type === 'lips' ? '#c2185b' : '#e8737f');
    const shades = (p.shades || []).map(t => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'btn-small'; b.textContent = t.name;
      b.style.borderBottom = '6px solid ' + t.color;
      b.onclick = () => { $('makeupColor').value = t.color; draw(); };
      return b;
    });
    $('makeupShades').replaceChildren(...shades);
    if (p.shades?.length) $('makeupColor').value = p.shades[0].color;
    $('makeupTitle').textContent = 'Probar: ' + p.name;
    $('makeupStatus').textContent = 'Toma o sube una foto de frente, sin filtros.';
    draw();
  }

  document.addEventListener('DOMContentLoaded', () => {
    $('makeupPhoto').addEventListener('change', handlePhoto);
    ['makeupColor', 'makeupIntensity', 'makeupOriginal'].forEach(id => $(id).addEventListener('input', draw));
  });
  window.JameryMakeup = { typeOf, open };
})();
