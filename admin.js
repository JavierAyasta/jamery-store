<!DOCTYPE html>
<html lang="es" data-theme="day">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Jamery Store | Administración</title>
  <link rel="icon" type="image/png" href="assets/favicon.png">
  <link rel="apple-touch-icon" href="assets/favicon.png">
  <meta name="theme-color" content="#E91E8A">
  <script>try{document.documentElement.dataset.theme=localStorage.getItem('jamery_theme')||'day'}catch(e){}</script>
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Figtree:wght@400;600;700&family=Gloock&display=swap">
  <link rel="stylesheet" href="styles.css?v=12">
</head>
<body class="admin-body">
  <header class="site-header">
    <div class="header-inner">
      <a class="brand brand-text" href="index.html" aria-label="Jamery Store">
        <span class="brand-name" id="headerStoreName">Jamery Store</span>
        <span class="brand-tagline" id="headerTagline">COMPRA, DISFRUTA, SIEMPRE</span>
      </a>
      <div class="header-actions">
        <a class="icon-btn" href="index.html">Ver tienda</a>
      </div>
    </div>
  </header>

  <main class="container admin-main">
    <div id="adminFallback" class="warning hidden">
      IndexedDB no está disponible. El admin usa localStorage como respaldo.
    </div>

    <section id="pinGate" class="card gate hidden">
      <h1>Acceso administrador</h1>
      <p>Ingresa el PIN configurado.</p>
      <form id="pinForm" class="inline-form">
        <input id="pinInput" type="password" placeholder="PIN" required>
        <button class="btn btn-primary" type="submit">Entrar</button>
      </form>
    </section>

    <section id="adminApp" class="hidden">
      <nav class="tabs" aria-label="Secciones del admin">
        <button class="tab active" type="button" data-tab="productos">Productos</button>
        <button class="tab" type="button" data-tab="categorias">Categorías</button>
        <button class="tab" type="button" data-tab="tienda">Tienda</button>
        <button class="tab" type="button" data-tab="redes">Redes sociales</button>
        <button class="tab" type="button" data-tab="backup">Backup</button>
      </nav>

      <!-- Productos -->
      <section id="tab-productos" class="tab-panel card">
        <h2>Productos</h2>
        <p class="muted small">El costo y el % de ganancia solo se usan en el admin para calcular el precio de venta; no se muestran en el catálogo público.</p>
        <form id="productForm" class="form-grid">
          <input id="productId" type="hidden">
          <label>Nombre *
            <input id="productName" required>
          </label>
          <label>Categoría *
            <select id="productCategory" required></select>
          </label>
          <label>Descripción
            <textarea id="productDescription" rows="3"></textarea>
          </label>
          <label>Costo del producto (solo admin)
            <input id="productCost" type="number" min="0" step="0.01" placeholder="Ej. 5.00">
          </label>
          <label>% Ganancia
            <input id="productMargin" type="number" min="0" step="0.01" value="30">
          </label>
          <label>Precio de venta * (calculado, editable)
            <input id="productPrice" type="number" min="0" step="0.01" required>
            <small class="muted">Costo × (1 + %Ganancia / 100). Puedes editarlo antes de publicar.</small>
          </label>
          <label>Precio oferta
            <input id="productOfferPrice" type="number" min="0" step="0.01">
          </label>
          <label class="check"><input id="productInOffer" type="checkbox"> En oferta</label>
          <label>Stock opcional
            <input id="productStock" type="number" min="0" step="1">
          </label>
          <label>Tallas (separadas por coma)
            <input id="productSizes" placeholder="S, M, L">
          </label>
          <label>Tipo de opción (color o modelo)
            <select id="productVariantType">
              <option value="color">Color</option>
              <option value="modelo">Modelo</option>
            </select>
          </label>
          <label class="full">Colores o modelos (separados por coma). Opcional: Nombre|N para usar la foto N
            <input id="productVariants" placeholder="Lila con Ondas|1, Rosado|2, Verde|3">
          </label>
          <label class="check"><input id="productFeatured" type="checkbox"> Destacado</label>
          <label class="check"><input id="productActive" type="checkbox" checked> Activo (visible en catálogo)</label>
          <label class="check"><input id="productSoldOut" type="checkbox"> Agotado (no disponible para venta)</label>

          <label class="full">Imágenes del producto (se muestran en el catálogo)
            <input id="productImagesInput" type="file" accept="image/*" multiple>
          </label>
          <div id="productImagesPreview" class="image-preview full"></div>

          <div class="form-actions full">
            <button id="productSubmit" class="btn btn-primary" type="submit">Guardar producto</button>
            <button id="productCancel" class="btn btn-secondary hidden" type="button">Cancelar edición</button>
          </div>
        </form>
        <div class="table-wrap">
          <table class="admin-table">
            <thead>
              <tr>
                <th>Imagen</th>
                <th>Nombre</th>
                <th>Categoría</th>
                <th title="Solo visible en admin">Costo / %</th>
                <th>Precio venta</th>
                <th>Oferta</th>
                <th>Activo</th>
                <th>Acciones</th>
              </tr>
            </thead>
            <tbody id="productList"></tbody>
          </table>
        </div>
      </section>

      <!-- Categorías -->
      <section id="tab-categorias" class="tab-panel card hidden">
        <h2>Categorías</h2>
        <form id="categoryForm" class="form-grid">
          <input id="categoryId" type="hidden">
          <label>Nombre *
            <input id="categoryName" required>
          </label>
          <label>Slug
            <input id="categorySlug" placeholder="maquillaje">
          </label>
          <label class="check"><input id="categoryActive" type="checkbox" checked> Activa</label>
          <div class="form-actions full">
            <button id="categorySubmit" class="btn btn-primary" type="submit">Guardar categoría</button>
            <button id="categoryCancel" class="btn btn-secondary hidden" type="button">Cancelar</button>
          </div>
        </form>
        <div class="table-wrap">
          <table class="admin-table">
            <thead><tr><th>Nombre</th><th>Slug</th><th>Activa</th><th>Acciones</th></tr></thead>
            <tbody id="categoryList"></tbody>
          </table>
        </div>
      </section>

      <!-- Tienda -->
      <section id="tab-tienda" class="tab-panel card hidden">
        <h2>Configuración de la tienda</h2>
        <form id="settingsForm" class="form-grid">
          <label>Nombre de tienda
            <input id="storeNameInput">
          </label>
          <label>WhatsApp (con código de país, solo números)
            <input id="storeWhatsapp" placeholder="5215512345678">
          </label>
          <label>Moneda
            <input id="storeCurrency" placeholder="$">
          </label>
          <label>% Ganancia por defecto (nuevos productos)
            <input id="storeDefaultMargin" type="number" min="0" step="0.01" placeholder="30">
          </label>
          <label>Días para mostrar “Nuevo ingreso”
            <input id="storeNewDays" type="number" min="0" max="365" step="1" value="14">
            <small class="muted">0 oculta la etiqueta de nuevo ingreso.</small>
          </label>
          <label>PIN de administrador (opcional, vacío = sin PIN)
            <input id="storeAdminPin" type="password" placeholder="Ej. 1234">
          </label>
          <label class="full">Frase / Lema de la tienda (se muestra arriba y debajo del logo)
            <input id="storeWelcome" placeholder="COMPRA, DISFRUTA, SIEMPRE">
          </label>
          <div class="form-actions full">
            <button class="btn btn-primary" type="submit">Guardar configuración</button>
          </div>
        </form>
      </section>

      <!-- Redes sociales -->
      <section id="tab-redes" class="tab-panel card hidden">
        <h2>Redes sociales</h2>
        <p class="muted">Se muestran en la página pública solo si están activas y tienen una URL http/https válida.</p>
        <form id="socialForm" class="form-grid">
          <input id="socialId" type="hidden">
          <label>Plataforma
            <select id="socialPlatform">
              <option value="instagram">Instagram</option>
              <option value="facebook">Facebook</option>
              <option value="tiktok">TikTok</option>
              <option value="whatsapp">WhatsApp</option>
              <option value="youtube">YouTube</option>
              <option value="x">X / Twitter</option>
              <option value="pinterest">Pinterest</option>
              <option value="telegram">Telegram</option>
              <option value="otra">Otra / personalizada</option>
            </select>
          </label>
          <label>Etiqueta visible (opcional)
            <input id="socialLabel" placeholder="Ej. Síguenos en Instagram">
          </label>
          <label>URL *
            <input id="socialUrl" type="url" placeholder="https://instagram.com/tutienda" required>
          </label>
          <label>Orden
            <input id="socialOrder" type="number" value="0" step="1">
          </label>
          <label class="check"><input id="socialActive" type="checkbox" checked> Activa</label>
          <div class="form-actions full">
            <button id="socialSubmit" class="btn btn-primary" type="submit">Guardar red social</button>
            <button id="socialCancel" class="btn btn-secondary hidden" type="button">Cancelar</button>
          </div>
        </form>
        <div class="table-wrap">
          <table class="admin-table">
            <thead><tr><th>Orden</th><th>Plataforma</th><th>Etiqueta</th><th>URL</th><th>Activa</th><th>Acciones</th></tr></thead>
            <tbody id="socialList"></tbody>
          </table>
        </div>
      </section>

      <!-- Backup -->
      <section id="tab-backup" class="tab-panel card hidden">
        <h2>Backup y restauración</h2>
        <p>Exporta productos, categorías, configuración y redes sociales en JSON.</p>
        <div class="form-actions">
          <button id="exportBtn" class="btn btn-primary" type="button">Exportar JSON</button>
          <label class="btn btn-secondary file-btn">Importar JSON
            <input id="importInput" type="file" accept="application/json">
          </label>
        </div>
        <p class="warning">Importar reemplaza todos los datos actuales. Haz primero una exportación.</p>
      </section>
    </section>
  </main>

  <script src="db.js?v=12"></script>
  <script src="cloud.js?v=12"></script>
  <script src="admin.js?v=12"></script>
</body>
</html>
