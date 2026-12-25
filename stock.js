/* Cantidad y "Agotado" por cada color o modelo */
window.JameryStock = (function () {
  'use strict';
  const input = document.getElementById('productVariants');
  const box = document.getElementById('variantStock');

  function render() {
    const rows = input.value.split(/[,\n]/).map(s => s.split('|').map(x => x.trim())).filter(r => r[0]);
    box.replaceChildren(...rows.map((row, i) => {
      const line = document.createElement('div');
      line.innerHTML = '<strong></strong><input type="number" min="0" step="1" placeholder="Sin límite"><label class="check"><input type="checkbox"> Agotado</label>';
      line.querySelector('strong').textContent = row[0];
      const [qty, out] = line.querySelectorAll('input');
      qty.setAttribute('aria-label', 'Cantidad de ' + row[0]);
      qty.value = row[2] || '';
      out.checked = row[2] === '0';
      const save = () => {
        rows[i] = [row[0], row[1] || String(i + 1), qty.value];
        row = rows[i];
        input.value = rows.map(r => r.filter((x, k) => k < 2 || x !== '').join('|')).join(', ');
      };
      qty.addEventListener('input', () => { out.checked = qty.value === '0'; save(); });
      out.addEventListener('change', () => { qty.value = out.checked ? '0' : ''; save(); });
      return line;
    }));
  }

  input.addEventListener('input', render);
  return { render };
})();
