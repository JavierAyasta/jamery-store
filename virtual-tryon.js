/* Probador virtual Jamery Store.
   Fallback 100% Canvas: no usa IA ni envía fotos a servidores.
   El vestido se dibuja con drawImage() usando la imagen original del producto:
   no se regenera, no se recolorea y no se altera su diseño. */
(function () {
  'use strict';

  let cfg = null;
  let customerImg = null;
  let dressImg = null;

  function el(id) { return document.getElementById(id); }

  function init(options) {
    cfg = options || {};
    const photo = el(cfg.photoInputId);
    if (photo) photo.addEventListener('change', handlePhoto);

    const reset = el(cfg.resetId);
    if (reset) reset.addEventListener('click', resetControls);

    [cfg.scaleId, cfg.xId, cfg.yId, cfg.rotateId, cfg.opacityId].forEach(id => {
      const input = el(id);
      if (input) input.addEventListener('input', draw);
    });

    draw();
  }

  function open(product) {
    if (!cfg) return;
    const modal = el(cfg.modalId);
    if (modal) modal.classList.remove('hidden');
    document.body.classList.add('modal-open');

    const status = el(cfg.statusId);
    if (status) status.textContent = 'Sube una foto tuya. La imagen se procesa solo en tu dispositivo.';

    if (!product || !product.image) {
      dressImg = null;
      if (status) status.textContent = 'Este producto no tiene imagen para probar.';
      draw();
      return;
    }

    const img = new Image();
    img.onload = () => {
      dressImg = img;
      resetControls();
      if (status) status.textContent = 'Ajusta escala, posición, rotación y opacidad.';
      draw();
    };
    img.onerror = () => {
      dressImg = null;
      if (status) status.textContent = 'No se pudo cargar la imagen del vestido.';
      draw();
    };
    img.src = product.image;
  }

  function handlePhoto(e) {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      alert('Selecciona una imagen válida.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        customerImg = img;
        draw();
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  }

  function resetControls() {
    const scale = el(cfg.scaleId);
    const x = el(cfg.xId);
    const y = el(cfg.yId);
    const rotate = el(cfg.rotateId);
    const opacity = el(cfg.opacityId);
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
    const canvas = el(cfg.canvasId);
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
      const scale = Number(el(cfg.scaleId)?.value || 0.55);
      const x = Number(el(cfg.xId)?.value || 0);
      const y = Number(el(cfg.yId)?.value || 0);
      const rotate = Number(el(cfg.rotateId)?.value || 0);
      const opacity = Number(el(cfg.opacityId)?.value || 0.95);

      const base = Math.min(w / dressImg.width, h / dressImg.height);
      const dw = dressImg.width * base * scale;
      const dh = dressImg.height * base * scale;

      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, opacity));
      ctx.translate(w / 2 + x, h / 2 + y);
      ctx.rotate((rotate * Math.PI) / 180);
      // Imagen original del producto: drawImage no modifica color, textura ni forma.
      ctx.drawImage(dressImg, -dw / 2, -dh / 2, dw, dh);
      ctx.restore();
    }
  }

  window.JameryTryOn = { init, open };
})();