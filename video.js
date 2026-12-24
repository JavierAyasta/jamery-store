/* Video del producto en el admin */
window.JameryVideo = (function () {
  'use strict';
  const input = document.getElementById('productVideoInput');
  const box = document.getElementById('productVideoPreview');
  const player = box.querySelector('video');
  let value = '';

  function set(v) {
    value = v || '';
    input.value = '';
    if (value) player.src = value;
    else { player.removeAttribute('src'); player.load(); }
    box.classList.toggle('hidden', !value);
  }

  input.addEventListener('change', () => {
    const file = input.files[0];
    if (!file) return;
    if (!['video/mp4', 'video/webm'].includes(file.type) || file.size > 15 * 1024 * 1024) {
      input.value = '';
      JameryUI.alert('Usa un video MP4 o WebM de máximo 15 MB.', 'No se pudo agregar el video');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => set(reader.result);
    reader.readAsDataURL(file);
  });
  document.getElementById('productVideoRemove').addEventListener('click', () => set(''));

  return { set, get: () => value };
})();
