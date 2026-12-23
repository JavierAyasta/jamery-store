/* Probador virtual Jamery Store
   - Modo manual: Canvas local, no envía fotos a ningún servidor.
   - Modo IA: envía la foto de la usuaria y la del vestido a la Edge Function
     `tryon` de Supabase, que llama a Google Gemini. Requiere consentimiento.
   - El vestido se toma de product.image (tryOnImage si existe, si no images[0]). */
(function () {
  'use strict';

  let cfg = null;
  let customerImg = null;
  let customerDataUrl = '';
  let dressImg = null;
  let currentProduct = null;
  let aiBusy = false;

  const $ = id => document.getElementById(id);

  function init(options) {
    cfg = Object.assign({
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
    }, options || {});

    $(cfg.photoInputId)?.addEventListener('change', handlePhoto);
    $(cfg.resetId)?.addEventListener('click', resetControls);
    [cfg.scaleId, cfg.xId, cfg.yId, cfg.rotateId, cfg.opacityId].forEach(id => {
      $(id)?.addEventListener('input', draw);
    });
    $(cfg.aiBtnId)?.addEventListener('click', runAi);
    $(cfg.aiBackId)?.addEventListener('click', () => showCanvasView(true));

    updatePrivacy();
    draw();
  }

  function updatePrivacy() {
    const p = $(cfg.privacyId);
    if (!p) return;
    const ai = !!(window.JameryAI && window.JameryAI.enabled);
    p.textContent = ai
      ? 'Privacidad: el ajuste manual se procesa en tu dispositivo. Si usas «Probar con IA», tu foto y la imagen del vestido se envían a Google Gemini para generar la imagen; no se guardan en esta tienda.'
      : 'Privacidad: tu foto se procesa localmente en el navegador. No se envía a ningún servidor.';
  }

  function showCanvasView(showManual) {
    const canvas = $(cfg.canvasId);
    const res = $(cfg.aiResultId);
    if (!canvas || !res) return;
    canvas.classList.toggle('hidden', !showManual);
    res.classList.toggle('hidden', showManual);
  }

  function open(product) {
    if (!cfg) return;
    currentProduct = product || null;

    $(cfg.modalId)?.classList.remove('hidden');
    document.body.classList.add('modal-open');
    updatePrivacy();
    showCanvasView(true);

    const status = $(cfg.statusId);
    if (status) status.textContent = 'Sube una foto tuya. La imagen se procesa solo en tu dispositivo.';

    const aiWrap = $(cfg.aiBtnId)?.closest('.ai-tryon');
    const aiEnabled = !!(window.JameryAI && window.JameryAI.enabled);
    if (aiWrap) aiWrap.classList.toggle('hidden', !aiEnabled);
    const aiStatus = $(cfg.aiStatusId);
    if (aiStatus) aiStatus.textContent = '';
    const aiBtn = $(cfg.aiBtnId);
    if (aiBtn) {
      aiBtn.disabled = false;
      aiBtn.textContent = '✨ Probar con IA (foto realista)';
    }

    if (!product || !product.image) {
      dressImg = null;
      if (status) status.textContent = 'Este producto no tiene imagen para probar.';
      draw();
      return;
    }

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      dressImg = img;
      resetControls();
      if (status) status.textContent = 'Ajusta escala, posición, rotación y opacidad, o prueba con IA.';
      draw();
    };
    img.onerror = () => {
      dressImg = null;
      if (status) status.textContent = 'No se pudo cargar la imagen del vestido.';
      draw();
    };
    img.src = product.image;
  }

  /* ---------- Carga y redimensionado de imágenes ---------- */
  function loadImage(src, crossOrigin) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      if (crossOrigin) img.crossOrigin = 'anonymous';
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('No se pudo cargar la imagen'));
      img.src = src;
    });
  }

  function drawToDataUrl(img, max, mime, quality, fillWhite) {
    const scale = Math.min(1, max / Math.max(img.width, img.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(img.width * scale);
    canvas.height = Math.round(img.height * scale);
    const ctx = canvas.getContext('2d');
    if (fillWhite || mime === 'image/jpeg') {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL(mime, quality);
  }

  function fileToDataUrl(file, max, mime, quality) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('No se pudo leer el archivo'));
      reader.onload = async () => {
        try {
          const img = await loadImage(reader.result);
          const keepPng = (mime === 'image/png' && (file.type === 'image/png' || file.type === 'image/webp'));
          const outMime = keepPng ? 'image/png' : 'image/jpeg';
          let out = drawToDataUrl(img, max, outMime, quality, !keepPng);
          // Si el PNG resultante es muy pesado para la Edge Function, lo pasamos a JPEG con fondo blanco
          if (keepPng && out.length > 900000) {
            out = drawToDataUrl(img, max, 'image/jpeg', 0.85, true);
          }
          resolve(out);
        } catch (err) {
          reject(err);
        }
      };
      reader.readAsDataURL(file);
    });
  }

  async function urlToDataUrl(url, max) {
    if (!url) throw new Error('Sin imagen');
    if (url.startsWith('data:')) {
      const img = await loadImage(url);
      const isPng = /^data:image\/(png|webp)/i.test(url);
      let out = drawToDataUrl(img, max, isPng ? 'image/png' : 'image/jpeg', 0.86, !isPng);
      if (isPng && out.length > 900000) out = drawToDataUrl(img, max, 'image/jpeg', 0.85, true);
      return out;
    }
    // URL remota (Supabase Storage u otro)
    try {
      const r = await fetch(url, { mode: 'cors' });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const blob = await r.blob();
      const dataUrl = await new Promise((res, rej) => {
        const fr = new FileReader();
        fr.onload = () => res(fr.result);
        fr.onerror = rej;
        fr.readAsDataURL(blob);
      });
      const img = await loadImage(dataUrl);
      const isPng = /png|webp/i.test(blob.type);
      let out = drawToDataUrl(img, max, isPng ? 'image/png' : 'image/jpeg', 0.86, !isPng);
      if (isPng && out.length > 900000) out = drawToDataUrl(img, max, 'image/jpeg', 0.85, true);
      return out;
    } catch (_) {
      const img = await loadImage(url, true);
      return drawToDataUrl(img, max, 'image/jpeg', 0.85, true);
    }
  }

  function handlePhoto(e) {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      alert('Selecciona una imagen válida.');
      return;
    }
    fileToDataUrl(file, 900, 'image/jpeg', 0.82)
      .then(url => {
        const img = new Image();
        img.onload = () => {
          customerImg = img;
          customerDataUrl = url;
          showCanvasView(true);
          const aiStatus = $(cfg.aiStatusId);
          if (aiStatus) aiStatus.textContent = '';
          draw();
        };
        img.src = url;
      })
      .catch(err => alert('No se pudo leer la imagen: ' + err.message));
  }

  function resetControls() {
    const scale = $(cfg.scaleId);
    const x = $(cfg.xId);
    const y = $(cfg.yId);
    const rotate = $(cfg.rotateId);
    const opacity = $(cfg.opacityId);
    if (scale) scale.value = '0.55';
    if (x) x.value = '0';
    if (y) y.value = '0';
    if (rotate) rotate.value = '0';
    if (opacity) opacity.value = '0.95';
    draw();
  }

  function drawCover(ctx, img, w, h) {
    const ratio = Math.max(w / img.width, h / img.height);
    const nw = img.width * ratio;
    const nh = img.height * ratio;
    ctx.drawImage(img, (w - nw) / 2, (h - nh) / 2, nw, nh);
  }

  function draw() {
    if (!cfg) return;
    const canvas = $(cfg.canvasId);
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const w = canvas.width;
    const h = canvas.height;

    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#f4f4f4';
    ctx.fillRect(0, 0, w, h);

    if (customerImg) {
      drawCover(ctx, customerImg, w, h);
    } else {
      ctx.fillStyle = '#777';
      ctx.font = '20px Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Sube una foto para probar', w / 2, h / 2);
    }

    if (dressImg) {
      const scale = Number($(cfg.scaleId)?.value || 0.55);
      const x = Number($(cfg.xId)?.value || 0);
      const y = Number($(cfg.yId)?.value || 0);
      const rotate = Number($(cfg.rotateId)?.value || 0);
      const opacity = Number($(cfg.opacityId)?.value || 0.95);

      const base = Math.min(w / dressImg.width, h / dressImg.height);
      const dw = dressImg.width * base * scale;
      const dh = dressImg.height * base * scale;

      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, opacity));
      ctx.translate(w / 2 + x, h / 2 + y);
      ctx.rotate((rotate * Math.PI) / 180);
      ctx.drawImage(dressImg, -dw / 2, -dh / 2, dw, dh);
      ctx.restore();
    }
  }

  /* ---------- IA ---------- */
  async function runAi() {
    if (aiBusy) return;
    const status = $(cfg.aiStatusId);
    const btn = $(cfg.aiBtnId);
    const setStatus = msg => { if (status) status.textContent = msg; };

    if (!window.JameryAI || !window.JameryAI.enabled) {
      setStatus('La prueba con IA no está configurada.');
      return;
    }
    if (!customerDataUrl) {
      setStatus('Primero sube tu foto en «Foto del cliente».');
      return;
    }
    const consent = $(cfg.consentId);
    if (consent && !consent.checked) {
      setStatus('Marca la casilla para aceptar el envío de tu foto a Google Gemini.');
      return;
    }
    if (!currentProduct || !currentProduct.image) {
      setStatus('Este producto no tiene imagen para probar.');
      return;
    }

    aiBusy = true;
    if (btn) {
      btn.disabled = true;
      btn.textContent = 'Generando con IA…';
    }
    setStatus('Generando imagen con IA. Puede tardar entre 10 y 30 segundos…');

    try {
      const garmentDataUrl = await urlToDataUrl(currentProduct.image, 800);
      const result = await window.JameryAI.tryOn({
        personImage: customerDataUrl,
        garmentImage: garmentDataUrl
      });
      if (!result) throw new Error('La IA no devolvió imagen');

      const img = $(cfg.aiImageId);
      const dl = $(cfg.aiDownloadId);
      if (img) img.src = result;
      if (dl) dl.href = result;
      showCanvasView(false);
      setStatus('Listo. Puedes descargar la imagen o volver al ajuste manual.');
    } catch (err) {
      console.error(err);
      setStatus('No se pudo generar con IA: ' + (err.message || err) + '. Puedes usar el ajuste manual.');
    } finally {
      aiBusy = false;
      if (btn) {
        btn.disabled = false;
        btn.textContent = '✨ Probar con IA (foto realista)';
      }
    }
  }

  window.JameryTryOn = { init, open };
})();
