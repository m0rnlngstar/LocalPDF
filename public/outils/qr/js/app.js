/* Studio QR — génération, personnalisation, fichiers hors-ligne, séquences, export. */
(function () {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const { TYPES, normalizeUrl, cleanUrl } = window.Payloads;
  const C = window.Codec;
  const PREVIEW = 300;

  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* stockage indisponible */ } },
  };

  // ======================= Toast / vues =======================
  let toastT;
  function toast(msg, ms = 2600) {
    const t = $('#toast');
    t.textContent = msg; t.classList.add('show');
    clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), ms);
  }
  function showView(v) {
    $$('.tab').forEach((b) => b.classList.toggle('active', b.dataset.view === v));
    $('#view-create').hidden = v !== 'create';
    $('#view-scan').hidden = v !== 'scan';
    if (v !== 'scan' && window.Scanner) window.Scanner.stop();
  }
  $$('.tab').forEach((b) => b.addEventListener('click', () => showView(b.dataset.view)));

  function netStatus() {
    const n = $('#net');
    n.textContent = navigator.onLine ? '● En ligne' : '● Hors-ligne';
    n.classList.toggle('off', !navigator.onLine);
  }
  addEventListener('online', netStatus); addEventListener('offline', netStatus); netStatus();

  // ======================= État =======================
  let typeId = 'url';
  const vals = {};
  const currentType = () => TYPES.find((t) => t.id === typeId);
  const currentEcc = () => currentType().forceEcc || S.ecc;

  // ======================= Style =======================
  const DEFAULT_STYLE = {
    dotsType: 'rounded', dotsFill: 'solid', dotsC1: '#1E1B4B', dotsC2: '#4F46E5', dotsRot: 45,
    csType: 'extra-rounded', csColor: '#1E1B4B', cdType: 'dot', cdColor: '#1E1B4B', cornersFollow: false,
    shape: 'square', bgFill: 'solid', bgC1: '#FFFFFF', bgC2: '#EEF2FF', bgRound: 0, margin: 12,
    logo: '', logoSize: 0.3, logoMargin: 4, logoHideDots: true,
    frame: 'none', frameText: 'SCANNEZ-MOI', frameColor: '#4F46E5', frameTextColor: '#FFFFFF',
    ecc: 'M', version: '0',
  };
  const PRESETS = [
    { name: 'Défaut', s: {} },
    { name: 'Classique', s: { dotsType: 'square', dotsC1: '#000000', csType: 'square', csColor: '#000000', cdType: 'square', cdColor: '#000000' } },
    { name: 'Dégradé', s: { dotsType: 'classy-rounded', dotsFill: 'linear', dotsC1: '#4F46E5', dotsC2: '#1E1B4B', dotsRot: 45, cornersFollow: true, csType: 'extra-rounded', cdType: 'dot' } },
    { name: 'Bulles', s: { dotsType: 'dots', dotsC1: '#1E1B4B', csType: 'dot', csColor: '#4F46E5', cdType: 'dot', cdColor: '#4F46E5' } },
    { name: 'Rond', s: { shape: 'circle', dotsType: 'dots', dotsFill: 'radial', dotsC1: '#4F46E5', dotsC2: '#1E1B4B', cornersFollow: true, csType: 'extra-rounded', cdType: 'dot', margin: 4 } },
    { name: 'Carte', s: { dotsType: 'extra-rounded', bgFill: 'linear', bgC1: '#FFFFFF', bgC2: '#E0E7FF', bgRound: 0.12, frame: 'bottom', frameText: 'SCANNEZ-MOI' } },
    { name: 'Noir & blanc', s: { dotsType: 'classy', dotsC1: '#000000', csType: 'extra-rounded', csColor: '#000000', cdType: 'dot', cdColor: '#000000', frame: 'border', frameColor: '#000000', frameText: 'SCAN ME' } },
  ];
  let S = Object.assign({}, DEFAULT_STYLE, store.get('qr.style', {}));

  function grad(fill, c1, c2, rot) {
    if (fill !== 'linear' && fill !== 'radial') return undefined;
    return { type: fill, rotation: (rot * Math.PI) / 180, colorStops: [{ offset: 0, color: c1 }, { offset: 1, color: c2 }] };
  }

  function qrOptions(data, size, type) {
    const k = size / PREVIEW;
    const dotsGrad = grad(S.dotsFill, S.dotsC1, S.dotsC2, +S.dotsRot);
    const ecc = currentEcc();
    const o = {
      width: size, height: size, type: type || 'svg', shape: S.shape, margin: Math.round(S.margin * k), data,
      qrOptions: { typeNumber: +S.version, mode: C.qrMode(data), errorCorrectionLevel: ecc },
      imageOptions: { hideBackgroundDots: !!S.logoHideDots, imageSize: +S.logoSize, margin: Math.round(S.logoMargin * k), crossOrigin: 'anonymous', saveAsBlob: true },
      dotsOptions: { type: S.dotsType, color: S.dotsC1, gradient: dotsGrad },
      cornersSquareOptions: { type: S.csType || undefined, color: S.cornersFollow ? S.dotsC1 : S.csColor, gradient: S.cornersFollow ? dotsGrad : undefined },
      cornersDotOptions: { type: S.cdType || undefined, color: S.cornersFollow ? S.dotsC1 : S.cdColor, gradient: S.cornersFollow ? dotsGrad : undefined },
      backgroundOptions: { round: +S.bgRound, color: S.bgFill === 'none' ? 'rgba(0,0,0,0)' : S.bgC1, gradient: S.bgFill === 'none' ? undefined : grad(S.bgFill, S.bgC1, S.bgC2, 90) },
    };
    if (S.logo) o.image = S.logo;
    return o;
  }

  // Crée une instance en injectant les segments mixtes (patch vendor/qr-code-styling.js).
  function makeQR(data, size, type) {
    const o = qrOptions(data, size, type);
    const inst = new QRCodeStyling(Object.assign({}, o, { data: '' }));
    const segs = C.segments(data);
    if (segs.length > 1) inst._segments = segs;
    inst.update({ data });
    return inst;
  }

  // ---- Liaison des contrôles data-k ----
  function syncStyleInputs() {
    $$('[data-k]').forEach((el) => {
      const v = S[el.dataset.k];
      if (el.type === 'checkbox') el.checked = !!v; else el.value = v;
    });
    $$('[data-o]').forEach((o) => { o.textContent = S[o.dataset.o]; });
    $$('[data-grad="dots"]').forEach((e) => { e.hidden = S.dotsFill === 'solid'; });
    $$('[data-grad="bg"]').forEach((e) => { e.hidden = !(S.bgFill === 'linear' || S.bgFill === 'radial'); });
    const th = $('#logo-thumb'); th.hidden = !S.logo; if (S.logo) th.src = S.logo;
  }
  const selV = $('#sel-version');
  for (let v = 1; v <= 40; v++) selV.add(new Option(`${v} (${17 + 4 * v}×${17 + 4 * v})`, String(v)));
  $$('[data-k]').forEach((el) => {
    const ev = el.type === 'range' || el.type === 'text' || el.type === 'color' ? 'input' : 'change';
    el.addEventListener(ev, () => {
      const k = el.dataset.k;
      S[k] = el.type === 'checkbox' ? el.checked : el.type === 'range' ? +el.value : el.value;
      if (k === 'ecc' && currentType().special) refreshData(); else if (k === 'ecc') scheduleRender(); else scheduleRender();
      syncStyleInputs();
      store.set('qr.style', S);
    });
  });

  // Préréglages : vignettes générées dynamiquement
  PRESETS.forEach((p) => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'preset';
    const sw = document.createElement('div'); sw.className = 'sw';
    b.append(sw, p.name);
    b.addEventListener('click', () => {
      const keep = { logo: S.logo, ecc: S.ecc, version: S.version };
      S = Object.assign({}, DEFAULT_STYLE, p.s, keep);
      syncStyleInputs(); scheduleRender(); store.set('qr.style', S);
    });
    $('#presets').append(b);
    const saved = S; S = Object.assign({}, DEFAULT_STYLE, p.s);
    // Vignette en canvas : des SVG multiples partageraient les mêmes id de clipPath que l'aperçu.
    const o = qrOptions('STUDIO-QR', 88, 'canvas'); o.margin = 4; o.qrOptions.errorCorrectionLevel = 'L'; o.qrOptions.typeNumber = 0;
    new QRCodeStyling(o).append(sw);
    S = saved;
  });
  $('#style-save').addEventListener('click', () => { store.set('qr.style', S); toast('Style mémorisé sur ce navigateur'); });
  $('#style-reset').addEventListener('click', () => { S = Object.assign({}, DEFAULT_STYLE); syncStyleInputs(); scheduleRender(); store.set('qr.style', S); });

  // ---- Logo ----
  function readAsDataURL(file) { return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(file); }); }
  $('#logo-input').addEventListener('change', async (e) => {
    const f = e.target.files[0]; if (!f) return;
    S.logo = await downscaleDataURL(await readAsDataURL(f), 512);
    if (S.ecc === 'L' || S.ecc === 'M') { S.ecc = 'H'; toast('Correction d\'erreur passée à H pour compenser le logo'); }
    syncStyleInputs(); scheduleRender(); store.set('qr.style', S); e.target.value = '';
  });
  $('#logo-clear').addEventListener('click', () => { S.logo = ''; syncStyleInputs(); scheduleRender(); store.set('qr.style', S); });
  function downscaleDataURL(url, max) {
    return new Promise((res) => {
      const img = new Image();
      img.onload = () => {
        if (/svg/.test(url.slice(0, 30)) || Math.max(img.width, img.height) <= max) return res(url);
        const k = max / Math.max(img.width, img.height);
        const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        res(c.toDataURL('image/png'));
      };
      img.onerror = () => res(url);
      img.src = url;
    });
  }

  // ======================= Contenu =======================

  TYPES.forEach((t) => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'chip' + (t.special ? ' special' : ''); b.dataset.id = t.id;
    b.innerHTML = `<span aria-hidden="true">${t.icon}</span>${t.label}`;
    b.addEventListener('click', () => selectType(t.id));
    $('#type-chips').append(b);
  });

  function selectType(id) {
    typeId = id;
    const t = currentType();
    $$('.chip').forEach((c) => c.classList.toggle('active', c.dataset.id === id));
    $('#type-note').hidden = !t.note; $('#type-note').textContent = t.note || '';
    $('#smart-url').hidden = !t.smartUrl;
    $('#file-panel').hidden = !(id === 'file' || id === 'app');
    $('#drop').hidden = id !== 'file';
    $('#app-panel').hidden = id !== 'app';
    if (id === 'app' && !$('#app-code').value) loadTemplate('carburant');
    const form = $('#fields'); form.innerHTML = ''; form.hidden = !!t.special;
    if (!t.special) {
      vals[id] = vals[id] || {};
      t.fields.forEach((f) => {
        if (vals[id][f.id] === undefined) vals[id][f.id] = f.value !== undefined ? f.value : (f.type === 'checkbox' ? false : '');
        const lab = document.createElement('label');
        lab.className = (f.type === 'checkbox' ? 'check' : 'fld') + (f.full ? ' full' : '');
        let el;
        if (f.type === 'textarea') { el = document.createElement('textarea'); el.rows = f.rows || 3; }
        else if (f.type === 'select') { el = document.createElement('select'); f.options.forEach(([v, l]) => el.add(new Option(l, v))); }
        else { el = document.createElement('input'); el.type = f.type; }
        el.id = 'v-' + f.id;
        if (f.placeholder) el.placeholder = f.placeholder;
        if (f.maxlength) el.maxLength = f.maxlength;
        if (f.type === 'checkbox') { el.checked = !!vals[id][f.id]; lab.append(el, ' ' + f.label); }
        else { el.value = vals[id][f.id]; lab.append(f.label, el); }
        el.addEventListener(f.type === 'select' || f.type === 'checkbox' ? 'change' : 'input', () => {
          vals[id][f.id] = f.type === 'checkbox' ? el.checked : el.value;
          refreshData();
        });
        form.append(lab);
      });
      if (t.action) {
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'btn ghost sm full'; b.textContent = t.action.label;
        b.addEventListener('click', () => typeAction(t.action.id));
        form.append(b);
      }
    }
    refreshData();
  }

  function typeAction(a) {
    if (a === 'locate') {
      if (!navigator.geolocation) return toast('Géolocalisation indisponible');
      navigator.geolocation.getCurrentPosition((p) => {
        vals.geo.lat = p.coords.latitude.toFixed(6); vals.geo.lng = p.coords.longitude.toFixed(6);
        $('#v-lat').value = vals.geo.lat; $('#v-lng').value = vals.geo.lng; refreshData();
      }, (e) => toast('Position refusée : ' + e.message));
    }
  }

  // ---- Lien intelligent ----
  let shortUndo = null, lastShort = null;
  async function shorten(url, svc) {
    return new Promise((res, rej) => {
      const cb = '__qrcb' + Date.now();
      const sc = document.createElement('script');
      const done = () => { delete window[cb]; sc.remove(); clearTimeout(to); };
      const to = setTimeout(() => { done(); rej(new Error('délai dépassé (hors-ligne ?)')); }, 9000);
      window[cb] = (d) => { done(); d && d.shorturl ? res(d.shorturl) : rej(new Error((d && d.errormessage) || 'réponse invalide')); };
      sc.onerror = () => { done(); rej(new Error('service injoignable')); };
      sc.src = `https://${svc}/create.php?format=json&callback=${cb}&url=${encodeURIComponent(url)}`;
      document.head.append(sc);
    });
  }
  function setUrl(u) { vals.url.url = u; const el = $('#v-url'); if (el) el.value = u; refreshData(); }
  $('#btn-clean').addEventListener('click', () => {
    const { url, removed } = cleanUrl(vals.url.url);
    if (!removed.length) return toast('Aucun paramètre de pistage détecté');
    setUrl(url); toast(`${removed.length} paramètre(s) retiré(s) : ${removed.join(', ')}`);
  });
  async function doShorten(silent) {
    const u = normalizeUrl(vals.url.url);
    if (!u) return;
    const btn = $('#btn-short'); btn.disabled = true; btn.textContent = '…';
    try {
      const s = await shorten(u, $('#short-svc').value);
      shortUndo = u; lastShort = s; setUrl(s);
      $('#smart-info').innerHTML = `Lien raccourci : <b>${u.length}</b> → <b>${s.length}</b> caractères. <a href="#" id="undo-short">Rétablir l'original</a>`;
      $('#undo-short').onclick = (e) => { e.preventDefault(); setUrl(shortUndo); shortUndo = null; };
    } catch (e) {
      if (!silent) toast('Raccourcissement impossible : ' + e.message);
    } finally { btn.disabled = false; btn.textContent = '✂️ Raccourcir'; }
  }
  $('#btn-short').addEventListener('click', () => doShorten(false));
  $('#auto-short').checked = store.get('qr.autoshort', false);
  $('#auto-short').addEventListener('change', (e) => { store.set('qr.autoshort', e.target.checked); refreshData(); });
  let autoShortT;
  function smartUrlInfo(u) {
    const info = $('#smart-info');
    if (shortUndo && u === lastShort) return; // lien court en place : on garde le message « Rétablir »
    shortUndo = null; info.textContent = '';
    if (!u) return;
    const { removed } = cleanUrl(u);
    const msgs = [];
    if (removed.length) msgs.push(`🧹 ${removed.length} paramètre(s) de pistage détecté(s).`);
    if (u.length > 80 && !shortUndo) msgs.push(`✂️ Lien long (${u.length} car.) : le raccourcir donnerait un QR bien moins dense.`);
    if (msgs.length && !shortUndo) info.textContent = msgs.join(' ');
    clearTimeout(autoShortT);
    if ($('#auto-short').checked && u.length > 80 && !shortUndo && navigator.onLine) autoShortT = setTimeout(() => doShorten(true), 1000);
  }

  // ======================= Fichiers hors-ligne =======================
  let files = [];
  const F = {
    mode: $('#f-mode'), enc: $('#f-enc'), overflow: $('#f-overflow'), base: $('#f-base'),
    deflate: $('#f-deflate'), minify: $('#f-minify'), img: $('#f-img'), gray: $('#f-gray'),
    quality: $('#f-quality'), maxw: $('#f-maxw'), chunk: $('#f-chunk'), maxv: $('#f-maxv'),
  };
  const defBase = /^https?:/.test(location.protocol) ? location.origin + location.pathname.replace(/index\.html$/, '') : '';
  F.base.value = store.get('qr.base', defBase) || defBase;
  Object.values(F).forEach((el) => el.addEventListener(el.type === 'range' ? 'input' : 'change', () => {
    if (el === F.base) store.set('qr.base', F.base.value);
    $('#o-quality').textContent = +F.quality.value ? (+F.quality.value / 100).toFixed(2).replace('.', ',') : 'auto';
    refreshData();
  }));

  const drop = $('#drop');
  drop.addEventListener('dragover', (e) => { e.preventDefault(); drop.classList.add('over'); });
  drop.addEventListener('dragleave', () => drop.classList.remove('over'));
  drop.addEventListener('drop', (e) => { e.preventDefault(); drop.classList.remove('over'); setFiles(e.dataTransfer.files); });
  drop.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') $('#file-input').click(); });
  $('#file-input').addEventListener('change', (e) => { setFiles(e.target.files); e.target.value = ''; });
  function setFiles(list) { files = [...list]; if (files.length) { selectType('file'); } }

  const TEXT_EXT = /\.(txt|md|csv|tsv|json|xml|svg|html?|css|js|mjs|ts|ya?ml|ini|cfg|conf|log|vcf|ics|sql|py|sh|bat|ps1|tex|rtf|gpx|kml|geojson)$/i;
  const IMG_EXT = /\.(png|jpe?g|webp|gif|bmp|avif)$/i;
  const isText = (f) => TEXT_EXT.test(f.name) || /^text\//.test(f.type) || /json|xml|javascript/.test(f.type);
  const isImg = (f) => IMG_EXT.test(f.name) && !/svg/.test(f.type);

  function minifyText(name, s) {
    const ext = (name.split('.').pop() || '').toLowerCase();
    s = s.replace(/\r\n?/g, '\n');
    try {
      if (ext === 'json' || ext === 'geojson') return JSON.stringify(JSON.parse(s));
      if (ext === 'svg' || ext === 'xml' || ext === 'gpx' || ext === 'kml') return s.replace(/<!--[\s\S]*?-->/g, '').replace(/>\s+</g, '><').replace(/\s{2,}/g, ' ').trim();
      if (ext === 'html' || ext === 'htm') return minifyHtml(s);
      if (ext === 'xhtml') return s.replace(/<!--[\s\S]*?-->/g, '').replace(/>\s+</g, '> <').replace(/[ \t]{2,}/g, ' ').replace(/\n\s*\n/g, '\n').trim();
      if (ext === 'css') return s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\s*([{}:;,])\s*/g, '$1').replace(/;}/g, '}').trim();
    } catch { /* contenu non conforme : on garde le texte brut */ }
    return s.split('\n').map((l) => l.replace(/[ \t]+$/, '')).join('\n').replace(/\n+$/, '');
  }

  // Minification HTML prudente : commentaires, CSS interne, indentation et lignes vides du JS.
  function minifyCss(css) {
    return css.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\s+/g, ' ').replace(/\s*([{}:;,>])\s*/g, '$1').replace(/;}/g, '}').trim();
  }
  function minifyJs(js) {
    // Retours ligne conservés (insertion automatique des « ; ») ; on retire indentation, lignes vides et commentaires de ligne entière.
    return js.split('\n').map((l) => l.trim()).filter((l) => l && !/^\/\//.test(l)).join('\n');
  }
  function minifyHtml(s) {
    const keep = [];
    s = s.replace(/<(script|style|pre|textarea)\b([^>]*)>([\s\S]*?)<\/\1>/gi, (m, tag, attrs, body) => {
      const t = tag.toLowerCase();
      const b = t === 'style' ? minifyCss(body) : t === 'script' && !/src=/i.test(attrs) ? minifyJs(body) : body;
      keep.push('<' + tag + attrs + '>' + b + '</' + tag + '>');
      return '\u0001' + (keep.length - 1) + '\u0001';
    });
    s = s.replace(/<!--[\s\S]*?-->/g, '').replace(/>\s+</g, '><').replace(/\s{2,}/g, ' ').trim();
    return s.replace(/\u0001(\d+)\u0001/g, (m, i) => keep[+i]);
  }

  // ======================= Mini-apps HTML =======================
  // Fichier à encoder : déposé (type « fichier ») ou code de l'éditeur (type « mini-app »)
  function srcFiles() {
    if (typeId !== 'app') return files;
    const code = $('#app-code').value;
    if (!code.trim()) return [];
    const name = ($('#app-name').value.trim() || 'mini-app').replace(/[\\/:*?"<>|]+/g, '-').replace(/\.html?$/i, '') + '.html';
    return [new File([code], name, { type: 'text/html' })];
  }
  const T = window.Templates;
  Object.entries(T).forEach(([k, t]) => $('#app-tpl').add(new Option(t.label, k)));
  function loadTemplate(k) {
    $('#app-tpl').value = k; $('#app-code').value = T[k].code; $('#app-name').value = T[k].name;
    appSize();
  }
  function appSize() {
    const b = C.te.encode($('#app-code').value).length;
    $('#app-size').textContent = b ? 'Source : ' + C.humanSize(b) : '';
  }
  let appT;
  $('#app-tpl').addEventListener('change', (e) => { loadTemplate(e.target.value); refreshData(); if (!$('#app-preview').hidden) runPreview(); });
  $('#app-code').addEventListener('input', () => { appSize(); clearTimeout(appT); appT = setTimeout(refreshData, 400); });
  $('#app-code').addEventListener('keydown', (e) => {
    if (e.key === 'Tab') { e.preventDefault(); const el = e.target; el.setRangeText('  ', el.selectionStart, el.selectionEnd, 'end'); }
  });
  $('#app-name').addEventListener('change', refreshData);
  function runPreview() { const f = $('#app-preview'); f.hidden = false; f.srcdoc = $('#app-code').value; }
  $('#app-run').addEventListener('click', runPreview);
  $('#app-file').addEventListener('change', async (e) => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    $('#app-code').value = await f.text(); $('#app-name').value = f.name.replace(/\.html?$/i, '');
    appSize(); refreshData();
  });

  let webpOK = null;
  function canWebp() {
    if (webpOK === null) { const c = document.createElement('canvas'); c.width = c.height = 1; webpOK = c.toDataURL('image/webp').startsWith('data:image/webp'); }
    return webpOK;
  }
  async function loadBitmap(file) {
    if (window.createImageBitmap) { try { return await createImageBitmap(file); } catch { /* repli */ } }
    const url = URL.createObjectURL(file);
    try { return await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; }); }
    finally { setTimeout(() => URL.revokeObjectURL(url), 1000); }
  }
  async function encodeImage(bmp, scale, q, gray) {
    const w = Math.max(8, Math.round(bmp.width * scale)), h = Math.max(8, Math.round(bmp.height * scale));
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const x = c.getContext('2d');
    const type = canWebp() ? 'image/webp' : 'image/jpeg';
    if (type === 'image/jpeg') { x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); }
    if (gray) x.filter = 'grayscale(1)';
    x.imageSmoothingQuality = 'high';
    x.drawImage(bmp, 0, 0, w, h);
    const blob = await new Promise((r) => c.toBlob(r, type, q));
    return { bytes: new Uint8Array(await blob.arrayBuffer()), w, h, type };
  }
  // Ré-encode une image ; si target est fourni, cherche la meilleure taille/qualité qui tient.
  async function optimizeImage(file, target, notes) {
    const bmp = await loadBitmap(file);
    const maxW = Math.max(16, +F.maxw.value || 1024);
    const s0 = Math.min(1, maxW / Math.max(bmp.width, bmp.height));
    const fixedQ = +F.quality.value / 100;
    const gray = F.gray.checked;
    const ext = canWebp() ? 'webp' : 'jpg';
    let best = null;
    if (!target) {
      best = await encodeImage(bmp, s0, fixedQ || 0.8, gray);
    } else {
      // Passe 1 : qualité correcte, on réduit d'abord la taille (jusqu'à 96 px).
      // Passe 2 : si ça ne tient toujours pas, on sacrifie la qualité.
      const passes = fixedQ ? [[[fixedQ], 12]] : [[[0.75, 0.6, 0.45, 0.35], 96], [[0.25, 0.15, 0.08], 12]];
      const fits = () => best && best.bytes.length <= target;
      for (const [qs, minDim] of passes) {
        for (let s = s0; Math.max(bmp.width, bmp.height) * s >= minDim && !fits(); s *= 0.8) {
          for (const q of qs) {
            const r = await encodeImage(bmp, s, q, gray);
            if (r.bytes.length <= target) { best = r; best.q = q; break; }
            best = best && best.bytes.length < r.bytes.length ? best : r;
          }
        }
        if (fits()) break;
      }
    }
    const name = file.name.replace(/\.[^.]+$/, '') + '.' + ext;
    notes.push(`Image ${bmp.width}×${bmp.height} → ${best.w}×${best.h} ${ext.toUpperCase()}${best.q ? ' q=' + best.q.toFixed(2).replace('.', ',') : ''}${gray ? ', gris' : ''}`);
    return { name, bytes: best.bytes };
  }

  // Prépare un fichier (minification / image), sans compression générale.
  async function prepareOne(file, imgTarget, notes) {
    const raw = new Uint8Array(await file.arrayBuffer());
    if (isImg(file) && F.img.checked) {
      const r = await optimizeImage(file, imgTarget, notes);
      if (imgTarget || r.bytes.length < raw.length) return r;
      notes.pop(); notes.push('Image d\'origine conservée (déjà plus légère)');
      return { name: file.name, bytes: raw };
    }
    if (isText(file) && F.minify.checked) {
      const t = minifyText(file.name, C.td.decode(raw));
      const b = C.te.encode(t);
      if (b.length < raw.length) notes.push(`Minification : −${C.humanSize(raw.length - b.length)}`);
      return { name: file.name, bytes: b.length < raw.length ? b : raw };
    }
    return { name: file.name, bytes: raw };
  }

  function linkBase() {
    let b = (F.base.value || '').trim();
    if (!b) return null;
    if (!/^https?:\/\//i.test(b)) b = 'https://' + b;
    if (!/[/#]$/.test(b) && !/\.[a-z0-9]+$/i.test(new URL(b).pathname)) b += '/';
    return b.replace(/#.*$/, '');
  }

  let fileJob = 0;
  async function buildFileData() {
    const job = ++fileJob;
    const files = srcFiles();
    const ecc = currentEcc();
    const mode = F.mode.value;
    const notes = [];
    if (!files.length) return { empty: true, msg: typeId === 'app' ? 'Écrivez ou importez une page HTML.' : 'Déposez un fichier pour l\'intégrer au QR.' };
    const origSize = files.reduce((a, f) => a + f.size, 0);

    // Préfixe et capacité disponibles
    let base = null, compact = false, prefix = '';
    if (mode === 'link') {
      base = linkBase();
      if (!base) return { error: 'Indiquez l\'URL où l\'appli est publiée (ex. https://qr.votre-domaine.fr/). Le fichier reste dans le QR ; cette adresse sert seulement à ouvrir le lecteur.' };
      compact = F.enc.value !== 'compat';
      prefix = base + '#';
    }
    const capPacket = mode === 'link' ? C.maxPacketBytes(prefix.length + 1, ecc, compact, +F.maxv.value) : C.CAP40.Byte[ecc];

    // Préparation (avec ajustement auto des images pour tenir dans 1 QR)
    let prepared;
    const single = files.length === 1;
    const nameOverhead = 2 + C.te.encode(files[0].name).length + 8;
    const wantFit = single && isImg(files[0]) && F.img.checked && (mode !== 'link' || F.overflow.value === 'shrink' || !+F.quality.value);
    prepared = await Promise.all(files.map((f) => prepareOne(f, null, notes)));
    if (job !== fileJob) return null;

    let name, data;
    if (single) { name = prepared[0].name; data = prepared[0].bytes; }
    else {
      const z = {}; prepared.forEach((p) => { let n = p.name, i = 1; while (z[n]) n = p.name.replace(/(\.[^.]*)?$/, `-${i++}$1`); z[n] = p.bytes; });
      data = window.fflate.zipSync(z, { level: 9 }); name = 'fichiers.zip';
      notes.push(`${files.length} fichiers regroupés en ZIP`);
    }

    // Images : si trop gros, on cherche taille/qualité optimales pour 1 QR
    if (wantFit && data.length + nameOverhead > capPacket) {
      notes.length = 0;
      const r = await optimizeImage(files[0], capPacket - nameOverhead, notes);
      if (job !== fileJob) return null;
      name = r.name; data = r.bytes;
    }

    if (mode === 'text') {
      if (!single || !isText(files[0])) return { error: 'Le mode « texte brut » est réservé à un seul fichier texte (txt, csv, json, vcf…).' };
      const bin = C.bytesToBin(data);
      return { data: bin, display: C.td.decode(data), stats: statsHtml({ origSize, opt: data.length, encoded: bin.length, notes, qr: '1 QR' }), notes };
    }
    if (mode === 'raw') {
      const bin = C.bytesToBin(data);
      return { data: bin, display: `[${data.length} octets bruts]`, stats: statsHtml({ origSize, opt: data.length, encoded: bin.length, notes, qr: '1 QR' }), notes };
    }

    // Compression Deflate si gain
    let deflated = false;
    if (F.deflate.checked) {
      const z = window.fflate.deflateSync(data, { level: 9, mem: 12 });
      if (z.length < data.length) { notes.push(`Deflate : ${C.humanSize(data.length)} → ${C.humanSize(z.length)} (−${Math.round((1 - z.length / data.length) * 100)} %)`); data = z; deflated = true; }
    }
    const packet = C.packFile(name, data, deflated);
    const optSize = packet.length;

    if (packet.length <= capPacket) {
      const s = prefix + C.encodeFileFragment(packet, compact);
      return { data: s, display: s, stats: statsHtml({ origSize, opt: optSize, encoded: s.length, notes, qr: '1 seul QR', compact }), notes };
    }

    // Séquence
    const id = Math.random().toString(36).slice(2, 6).toUpperCase();
    const chunkMax = C.maxPacketBytes(prefix.length + 16, ecc, compact, +F.maxv.value);
    const chunk = Math.min(+F.chunk.value, chunkMax);
    const n = Math.ceil(packet.length / chunk);
    const frames = [];
    for (let i = 0; i < n; i++) frames.push(prefix + C.encodeChunkFragment(id, i + 1, n, packet.subarray(i * chunk, (i + 1) * chunk), compact));
    if (n > 80) notes.push(`⚠ ${n} QR : c'est beaucoup. Réduisez le fichier ou augmentez la taille des fragments.`);
    return {
      seq: frames, display: frames[0],
      stats: statsHtml({ origSize, opt: optSize, encoded: frames.reduce((a, f) => a + f.length, 0), notes, qr: `Séquence de ${n} QR`, compact }),
      notes,
    };
  }

  function statsHtml({ origSize, opt, encoded, notes, qr, compact }) {
    const gain = origSize ? Math.round((1 - opt / origSize) * 100) : 0;
    return `<ul class="flist">${srcFiles().map((f) => `<li><span>${escapeHtml(f.name)}</span><span>${C.humanSize(f.size)}</span></li>`).join('')}</ul>
      <table>
        <tr><td>Taille d'origine</td><td>${C.humanSize(origSize)}</td></tr>
        <tr><td>Après optimisation</td><td>${C.humanSize(opt)} ${gain > 0 ? `<span class="accent">(−${gain} %)</span>` : ''}</td></tr>
        <tr><td>Caractères encodés${compact !== undefined ? (compact ? ' (compact)' : ' (base64)') : ''}</td><td>${encoded.toLocaleString('fr-FR')}</td></tr>
        <tr><td>Résultat</td><td class="big">${qr}</td></tr>
      </table>
      ${notes.length ? `<ul class="flist">${notes.map((n) => `<li><span>• ${escapeHtml(n)}</span></li>`).join('')}</ul>` : ''}`;
  }
  function escapeHtml(s) { return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

  // ======================= Calcul + rendu =======================
  let current = { data: '', display: '' };
  let seq = null;

  let refreshTok = 0;
  async function refreshData() {
    const tok = ++refreshTok;
    const t = currentType();
    const warn = $('#type-warn'); warn.hidden = true;
    let res;
    if (t.special) {
      $('#file-stats').hidden = false;
      $('#file-stats').innerHTML = srcFiles().length ? '<span class="muted">Optimisation en cours…</span>' : '';
      try { res = await buildFileData(); } catch (e) { res = { error: 'Erreur de traitement : ' + e.message }; }
      if (!res || tok !== refreshTok) return; // tâche périmée
      $('#file-stats').innerHTML = res.stats || '';
      $('#file-stats').hidden = !res.stats;
      if (res.error) { warn.textContent = res.error; warn.hidden = false; }
    } else {
      const v = vals[t.id] || {};
      const str = t.build(v);
      res = { data: str ? C.utf8Bin(str) : '', display: str };
      const w = t.validate ? t.validate(v) : [];
      if (w.length) { warn.textContent = w.join(' '); warn.hidden = false; }
      if (t.smartUrl) smartUrlInfo(str);
    }
    stopSeq();
    if (res.seq) {
      seq = { frames: res.seq.map((s) => s), i: 0, playing: true, timer: null };
      current = { data: seq.frames[0], display: res.display };
      startSeq();
    } else {
      current = { data: res.data || '', display: res.display || '' };
    }
    $('#seq-ctl').hidden = !seq; $('#seq-export').hidden = !seq;
    scheduleRender();
  }

  let renderT;
  function scheduleRender() { clearTimeout(renderT); renderT = setTimeout(render, 70); }

  let qrInst = null;
  function render() {
    const holder = $('#qr');
    const data = current.data;
    const warnings = [];
    $('#empty').hidden = !!data;
    updateFrame();
    $('#raw').value = seq ? seq.frames.join('\n\n') : current.display;
    if (!data) { holder.innerHTML = ''; qrInst = null; metrics(null); renderWarnings([]); return; }

    const ecc = currentEcc();
    const cap = C.fit(data, ecc);
    if (cap.used > cap.max) {
      holder.innerHTML = ''; qrInst = null; $('#empty').hidden = false;
      $('#empty').textContent = 'Contenu trop volumineux';
      metrics({ over: true, cap });
      warnings.push(['bad', `Trop de données : ${Math.round(cap.used / cap.max * 100)} % de la capacité maximale (${cap.chars.toLocaleString('fr-FR')} car., mode ${modeFr(cap.mode)}, correction ${ecc}). ${currentType().id === 'url' ? 'Raccourcissez le lien.' : 'Baissez la correction d\'erreur ou utilisez le mode fichier (compression / séquence).'}`]);
      renderWarnings(warnings);
      return;
    }
    $('#empty').textContent = 'Saisissez un contenu…';
    try {
      const inst = makeQR(data, PREVIEW, 'svg');
      holder.innerHTML = '';
      inst.append(holder);
      qrInst = inst;
      if (!seq) { holder.classList.remove('pulse'); void holder.offsetWidth; holder.classList.add('pulse'); }
    } catch (e) {
      holder.innerHTML = ''; qrInst = null; $('#empty').hidden = false;
      $('#empty').textContent = /overflow/.test(String(e)) ? 'Version forcée trop petite' : 'Erreur : ' + e;
      metrics(null); renderWarnings([['bad', 'La version forcée ne peut pas contenir ces données : repassez en « Auto ».']]);
      return;
    }
    const modules = qrInst._qr.getModuleCount();
    const version = (modules - 17) / 4;
    metrics({ cap, modules, version });

    // Avertissements de lisibilité
    const fg = S.dotsC1, bg = S.bgFill === 'none' ? '#FFFFFF' : S.bgC1;
    const ratio = contrast(fg, bg);
    const cols = [fg]; if (S.dotsFill !== 'solid') cols.push(S.dotsC2); if (!S.cornersFollow) cols.push(S.csColor, S.cdColor);
    if (S.bgFill === 'linear' || S.bgFill === 'radial') cols.push(...cols.map(() => null));
    const minR = Math.min(...cols.filter(Boolean).flatMap((c) => [contrast(c, bg)].concat(S.bgFill === 'linear' || S.bgFill === 'radial' ? [contrast(c, S.bgC2)] : [])));
    if (minR < 4) warnings.push([minR < 3 ? 'bad' : '', `Contraste ${minR < 3 ? 'faible' : 'limite'} (${minR.toFixed(1).replace('.', ',')}:1) entre une couleur du QR et le fond : visez ≥ 4:1 pour une lecture fiable.`]);
    if (lum(fg) > lum(bg)) warnings.push(['bad', 'Couleurs inversées (clair sur foncé) : certains lecteurs ne le décodent pas.']);
    if (S.logo && (ecc === 'L' || ecc === 'M')) warnings.push(['bad', `Logo avec correction ${ecc} : passez en H pour une lecture fiable.`]);
    if (S.logo && S.logoSize > 0.4) warnings.push(['', 'Logo très grand : testez la lecture avant impression.']);
    if (version >= 25) warnings.push(['', `QR très dense (version ${version}) : imprimez-le grand et évitez le logo.`]);
    if (S.margin < 8 && S.frame === 'none' && S.shape === 'square') warnings.push(['', 'Zone calme réduite : laissez une marge claire autour du QR.']);
    if (S.bgFill === 'none') warnings.push(['', 'Fond transparent : à poser sur un support clair et uni.']);
    if (currentType().forceEcc && S.ecc !== currentType().forceEcc) warnings.push(['', `Correction forcée à ${currentType().forceEcc} pour ce type de QR.`]);
    if (seq) warnings.push(['', `Séquence : ouvrez « Scanner / Recevoir » sur l'appareil récepteur et filmez l'animation, ou scannez chaque QR un par un avec l'appareil photo.`]);
    renderWarnings(warnings);
  }

  function modeFr(m) { return { Numeric: 'numérique', Alphanumeric: 'alphanumérique', Byte: 'octet', Mixte: 'mixte' }[m] || m; }
  function metrics(m) {
    const el = $('#metrics'); const bar = $('#gauge-bar');
    if (!m) { el.innerHTML = ''; bar.style.width = '0'; return; }
    const pct = Math.min(100, (m.cap.used / m.cap.max) * 100);
    bar.style.width = pct + '%';
    bar.className = m.over ? 'over' : pct > 70 ? 'hot' : '';
    if (m.over) { el.innerHTML = `<div class="metric"><b>${Math.round(m.cap.used / m.cap.max * 100)} %</b><span>capacité</span></div>`; return; }
    const cm = ((m.modules + 8) * 0.05).toFixed(1).replace('.', ',');
    el.innerHTML = `
      <div class="metric"><b>V${m.version}</b><span>${m.modules}×${m.modules} modules</span></div>
      <div class="metric"><b>${Math.round(pct)} %</b><span>${m.cap.chars.toLocaleString('fr-FR')} car. · ${modeFr(m.cap.mode)}</span></div>
      <div class="metric"><b>${cm} cm</b><span>impression min.</span></div>`;
  }
  function renderWarnings(w) { $('#warnings').innerHTML = w.map(([c, t]) => `<li class="${c}">${escapeHtml(t)}</li>`).join(''); }

  function hexRgb(h) { h = h.replace('#', ''); if (h.length === 3) h = [...h].map((c) => c + c).join(''); return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255); }
  function lum(h) { const [r, g, b] = hexRgb(h).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; }
  function contrast(a, b) { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); }

  function updateFrame() {
    const fr = $('#frame');
    fr.className = 'frame' + (S.frame !== 'none' ? ' f-' + S.frame : '');
    fr.style.background = S.frame === 'top' || S.frame === 'bottom' ? S.frameColor : S.frame === 'border' ? '#fff' : '';
    fr.style.borderColor = S.frame === 'border' ? S.frameColor : '';
    const top = $('#cap-top'), bot = $('#cap-bottom');
    top.hidden = S.frame !== 'top'; bot.hidden = !(S.frame === 'bottom' || S.frame === 'border');
    [top, bot].forEach((c) => { c.textContent = S.frameText; c.style.color = S.frame === 'border' ? S.frameColor : S.frameTextColor; });
  }

  // ---- Séquence ----
  function startSeq() {
    if (!seq) return;
    clearInterval(seq.timer);
    seq.timer = seq.playing ? setInterval(() => stepSeq(1), 1000 / +$('#seq-fps').value) : null;
    $('#seq-play').textContent = seq.playing ? '⏸ Pause' : '▶ Lecture';
    $('#seq-pos').textContent = `${seq.i + 1} / ${seq.frames.length}`;
  }
  function stopSeq() { if (seq) clearInterval(seq.timer); seq = null; }
  function stepSeq(d) {
    if (!seq) return;
    seq.i = (seq.i + d + seq.frames.length) % seq.frames.length;
    current.data = seq.frames[seq.i];
    $('#seq-pos').textContent = `${seq.i + 1} / ${seq.frames.length}`;
    render();
  }
  $('#seq-play').addEventListener('click', () => { if (seq) { seq.playing = !seq.playing; startSeq(); } });
  $('#seq-prev').addEventListener('click', () => { if (seq) { seq.playing = false; startSeq(); stepSeq(-1); } });
  $('#seq-next').addEventListener('click', () => { if (seq) { seq.playing = false; startSeq(); stepSeq(1); } });
  $('#seq-fps').addEventListener('input', (e) => { $('#o-fps').textContent = e.target.value; startSeq(); });

  // ======================= Export =======================
  async function exportBlob(data, fmt, size) {
    const inner = makeQR(data, size, fmt === 'svg' ? 'svg' : 'canvas');
    if (S.frame === 'none' && !(fmt === 'jpeg' && S.bgFill === 'none')) return inner.getRawData(fmt);
    if (fmt === 'svg') return framedSvg(inner, size);
    return framedRaster(inner, size, fmt);
  }
  function frameGeom(size) {
    const pad = S.frame === 'none' ? 0 : Math.round(size * 0.05);
    const capH = S.frame === 'none' ? 0 : Math.round(size * 0.15);
    const bw = S.frame === 'border' ? Math.round(size * 0.025) : 0;
    const W = size + 2 * pad + 2 * bw;
    const H = size + 2 * pad + capH + 2 * bw;
    const qy = (S.frame === 'top' ? capH : 0) + pad + bw;
    const ty = S.frame === 'top' ? pad + bw + capH * 0.55 : qy + size + capH * 0.55;
    const fs = Math.round(size * 0.075);
    return { pad, capH, bw, W, H, qx: pad + bw, qy, ty, fs, r: Math.round(size * 0.06) };
  }
  async function framedRaster(inner, size, fmt) {
    await document.fonts.load(`600 20px Montserrat`).catch(() => {});
    const g = frameGeom(size);
    const blob = await inner.getRawData('png');
    const img = await createImageBitmap(blob);
    const c = document.createElement('canvas'); c.width = g.W; c.height = g.H;
    const x = c.getContext('2d');
    if (fmt === 'jpeg') { x.fillStyle = '#fff'; x.fillRect(0, 0, g.W, g.H); }
    if (S.frame !== 'none') {
      x.beginPath(); x.roundRect(g.bw / 2, g.bw / 2, g.W - g.bw, g.H - g.bw, g.r);
      if (S.frame === 'border') { x.fillStyle = '#fff'; x.fill(); x.lineWidth = g.bw; x.strokeStyle = S.frameColor; x.stroke(); }
      else { x.fillStyle = S.frameColor; x.fill(); }
    }
    x.drawImage(img, g.qx, g.qy, size, size);
    if (S.frame !== 'none' && S.frameText) {
      x.fillStyle = S.frame === 'border' ? S.frameColor : S.frameTextColor;
      x.font = `600 ${g.fs}px Montserrat, sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle';
      x.fillText(S.frameText, g.W / 2, g.ty, g.W - 2 * g.pad);
    }
    return new Promise((r) => c.toBlob(r, 'image/' + fmt, 0.95));
  }
  async function framedSvg(inner, size) {
    const g = frameGeom(size);
    let svg = await (await inner.getRawData('svg')).text();
    svg = svg.replace(/<\?xml[^>]*\?>/, '');
    const col = S.frame === 'border' ? S.frameColor : S.frameTextColor;
    const bgEl = S.frame === 'border'
      ? `<rect x="${g.bw / 2}" y="${g.bw / 2}" width="${g.W - g.bw}" height="${g.H - g.bw}" rx="${g.r}" fill="#fff" stroke="${S.frameColor}" stroke-width="${g.bw}"/>`
      : `<rect width="${g.W}" height="${g.H}" rx="${g.r}" fill="${S.frameColor}"/>`;
    const out = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${g.W}" height="${g.H}" viewBox="0 0 ${g.W} ${g.H}">${bgEl}<g transform="translate(${g.qx} ${g.qy})">${svg}</g>${S.frameText ? `<text x="${g.W / 2}" y="${g.ty}" text-anchor="middle" dominant-baseline="middle" font-family="Montserrat, Arial, sans-serif" font-weight="600" font-size="${g.fs}" fill="${col}">${escapeHtml(S.frameText)}</text>` : ''}</svg>`;
    return new Blob([out], { type: 'image/svg+xml' });
  }
  function fileBase() { return 'qr-' + currentType().id + '-' + new Date().toISOString().slice(0, 10); }
  function saveBlob(blob, name) {
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
    document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }
  $('#btn-dl').addEventListener('click', async () => {
    if (!qrInst) return toast('Rien à exporter');
    const fmt = $('#ex-fmt').value, size = +$('#ex-size').value;
    const b = await exportBlob(current.data, fmt, size);
    saveBlob(b, `${fileBase()}${seq ? '-' + (seq.i + 1) : ''}.${fmt === 'jpeg' ? 'jpg' : fmt}`);
  });
  $('#btn-copy').addEventListener('click', async () => {
    if (!qrInst) return;
    try {
      const b = await exportBlob(current.data, 'png', +$('#ex-size').value);
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': b })]);
      toast('Image copiée dans le presse-papiers');
    } catch (e) { toast('Copie impossible : ' + e.message); }
  });
  async function printImages(list, cols) {
    const area = $('#print-area'); area.innerHTML = ''; area.style.setProperty('--cols', cols);
    for (const [blob, label] of list) {
      const fig = document.createElement('figure');
      const img = new Image(); img.src = URL.createObjectURL(blob);
      await img.decode().catch(() => {});
      fig.append(img); if (label) { const c = document.createElement('figcaption'); c.textContent = label; fig.append(c); }
      area.append(fig);
    }
    window.print();
  }
  $('#btn-print').addEventListener('click', async () => {
    if (!qrInst) return;
    printImages([[await exportBlob(current.data, 'png', 1024), '']], 1);
  });
  $('#btn-zip').addEventListener('click', async () => {
    if (!seq) return;
    toast('Génération des images…');
    const fmt = $('#ex-fmt').value, size = +$('#ex-size').value, z = {};
    const pad = String(seq.frames.length).length;
    for (let i = 0; i < seq.frames.length; i++) {
      const b = await exportBlob(seq.frames[i], fmt, size);
      z[`qr-${String(i + 1).padStart(pad, '0')}.${fmt === 'jpeg' ? 'jpg' : fmt}`] = new Uint8Array(await b.arrayBuffer());
    }
    saveBlob(new Blob([window.fflate.zipSync(z, { level: 0 })], { type: 'application/zip' }), fileBase() + '-sequence.zip');
  });
  $('#btn-sheet').addEventListener('click', async () => {
    if (!seq) return;
    toast('Préparation de la planche…');
    const list = [];
    for (let i = 0; i < seq.frames.length; i++) list.push([await exportBlob(seq.frames[i], 'png', 600), `${i + 1} / ${seq.frames.length}`]);
    printImages(list, seq.frames.length > 6 ? 4 : 3);
  });

  // ======================= Démarrage =======================
  syncStyleInputs();
  vals.url = { url: 'https://example.com' };
  selectType('url');

  if ('serviceWorker' in navigator && /^https?:/.test(location.protocol)) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
  if (location.protocol === 'file:') toast('Ouvert en local (file://) : servez le dossier en HTTP pour le mode hors-ligne et les liens fichier.', 6000);

  window.App = { toast, showView, saveBlob, escapeHtml };
})();
