/* Scanner caméra / image + réception des fichiers et séquences (100 % local). */
(function () {
  'use strict';
  const $ = (s) => document.querySelector(s);
  const C = window.Codec;
  const { toast, showView, saveBlob, escapeHtml } = window.App;

  const MIME = {
    txt: 'text/plain', md: 'text/markdown', csv: 'text/csv', json: 'application/json', xml: 'application/xml', svg: 'image/svg+xml',
    html: 'text/html', htm: 'text/html', css: 'text/css', js: 'text/javascript', vcf: 'text/vcard', ics: 'text/calendar',
    png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif', bmp: 'image/bmp', avif: 'image/avif',
    pdf: 'application/pdf', zip: 'application/zip', gpx: 'application/gpx+xml', kml: 'application/vnd.google-earth.kml+xml',
  };
  const mimeOf = (name) => MIME[(name.split('.').pop() || '').toLowerCase()] || 'application/octet-stream';

  // ======================= Réception d'un fichier =======================
  function showFile(packet) {
    let f;
    try { f = C.unpackFile(packet); } catch (e) { return toast('QR fichier illisible : ' + e.message, 5000); }
    const mime = mimeOf(f.name);
    const blob = new Blob([f.data], { type: mime });
    if (mime === 'text/html') return runApp(f.name, C.td.decode(f.data), blob);
    const url = URL.createObjectURL(blob);
    const body = $('#rcv-body');
    body.innerHTML = `
      <table class="stats" style="width:100%"><tbody>
        <tr><td>Nom</td><td><b>${escapeHtml(f.name)}</b></td></tr>
        <tr><td>Taille</td><td>${C.humanSize(f.data.length)}${f.deflated ? ` <span class="muted">(transmis compressé : ${C.humanSize(packet.length)})</span>` : ''}</td></tr>
        <tr><td>Type</td><td>${mime}</td></tr>
      </tbody></table>
      <div class="row-btns">
        <button class="btn" id="rcv-dl">⬇ Enregistrer</button>
        ${navigator.canShare && navigator.canShare({ files: [new File([blob], f.name, { type: mime })] }) ? '<button class="btn ghost" id="rcv-share">↗ Partager</button>' : ''}
        ${/svg|xml/.test(mime) ? '' : `<a class="btn ghost" href="${url}" target="_blank" rel="noopener">Ouvrir</a>`}
      </div>
      <div class="preview-box" id="rcv-prev"></div>`;
    const prev = $('#rcv-prev');
    if (/^image\//.test(mime) && mime !== 'image/svg+xml') { const i = new Image(); i.src = url; i.alt = f.name; prev.append(i); }
    else if (/^text\/|json|xml|vcard|calendar/.test(mime)) { const p = document.createElement('pre'); p.textContent = C.td.decode(f.data).slice(0, 20000); prev.append(p); }
    else if (mime === 'application/zip') {
      try {
        const z = window.fflate.unzipSync(f.data);
        prev.innerHTML = '<ul class="flist">' + Object.entries(z).map(([n, d]) => `<li><span>${escapeHtml(n)}</span><span><a href="#" data-n="${escapeHtml(n)}">${C.humanSize(d.length)} ⬇</a></span></li>`).join('') + '</ul>';
        prev.querySelectorAll('a[data-n]').forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); saveBlob(new Blob([z[a.dataset.n]], { type: mimeOf(a.dataset.n) }), a.dataset.n); }));
      } catch { prev.textContent = 'Archive ZIP'; }
    } else prev.hidden = true;
    $('#rcv-dl').onclick = () => saveBlob(blob, f.name);
    const sh = $('#rcv-share');
    if (sh) sh.onclick = () => navigator.share({ files: [new File([blob], f.name, { type: mime })], title: f.name }).catch(() => {});
    $('#rcv-title').textContent = 'FICHIER REÇU';
    $('#receive').hidden = false;
  }
  // Mini-app HTML : exécutée dans une iframe sandbox SANS allow-same-origin
  // → aucun accès au stockage ni au code de Studio QR, et aucun réseau requis.
  function runApp(name, html, blob) {
    if (window.Scanner) window.Scanner.stop();
    $('#receive').hidden = true;
    $('#runner-name').textContent = name.replace(/\.html?$/i, '');
    $('#runner-frame').srcdoc = html;
    $('#runner-save').onclick = () => saveBlob(blob, name);
    $('#runner').hidden = false;
    document.body.style.overflow = 'hidden';
  }
  $('#runner-close').addEventListener('click', () => {
    $('#runner').hidden = true; $('#runner-frame').srcdoc = ''; document.body.style.overflow = '';
  });
  $('#rcv-close').addEventListener('click', () => { $('#receive').hidden = true; });
  $('#receive').addEventListener('click', (e) => { if (e.target.id === 'receive') $('#receive').hidden = true; });

  // ======================= Séquences =======================
  const KEY = 'qr.seq.';
  function seqLoad(id) { try { return JSON.parse(localStorage.getItem(KEY + id)) || null; } catch { return null; } }
  const memSeq = {};
  function addChunk(c) {
    const s = memSeq[c.id] || seqLoad(c.id) || { n: c.n, parts: {}, t: Date.now() };
    const isNew = !s.parts[c.i];
    s.parts[c.i] = C.b64uEnc(c.bytes);
    memSeq[c.id] = s;
    try { localStorage.setItem(KEY + c.id, JSON.stringify(s)); } catch { /* mémoire seule */ }
    const got = Object.keys(s.parts).length;
    renderSeqProgress(c.id, s);
    if (got === s.n) {
      const chunks = [];
      for (let i = 1; i <= s.n; i++) chunks.push(C.b64uDec(s.parts[i]));
      const total = chunks.reduce((a, b) => a + b.length, 0);
      const packet = new Uint8Array(total); let o = 0;
      chunks.forEach((b) => { packet.set(b, o); o += b.length; });
      try { localStorage.removeItem(KEY + c.id); } catch { /* ignore */ }
      delete memSeq[c.id];
      toast('Séquence complète ✔');
      showFile(packet);
      return { complete: true, isNew };
    }
    return { complete: false, isNew, got, n: s.n };
  }
  function renderSeqProgress(id, s) {
    const got = Object.keys(s.parts).length;
    let box = document.getElementById('seq-' + id);
    if (!box) {
      box = document.createElement('div'); box.className = 'seqbox'; box.id = 'seq-' + id;
      $('#seq-progress').append(box);
    }
    box.innerHTML = `<b>Séquence ${id}</b> — ${got} / ${s.n} QR reçus
      <div class="cells">${Array.from({ length: s.n }, (_, i) => `<i class="${s.parts[i + 1] ? 'ok' : ''}" title="${i + 1}"></i>`).join('')}</div>`;
    if (got === s.n) setTimeout(() => box.remove(), 1500);
  }
  // Séquences commencées lors de visites précédentes (via l'appareil photo)
  try {
    Object.keys(localStorage).filter((k) => k.startsWith(KEY)).forEach((k) => {
      const s = seqLoad(k.slice(KEY.length));
      if (s && Date.now() - s.t < 7 * 864e5) renderSeqProgress(k.slice(KEY.length), s); else localStorage.removeItem(k);
    });
  } catch { /* ignore */ }

  // ======================= Traitement d'un texte scanné =======================
  let last = '', lastT = 0;
  function handle(text, bytes) {
    if (text === last && Date.now() - lastT < 2500) return;
    last = text; lastT = Date.now();
    const p = C.parseFragment(text);
    if (p && p.kind === 'file') { flash(); return showFile(p.packet); }
    if (p && p.kind === 'chunk') {
      const r = addChunk(p);
      if (r.isNew) flash();
      return;
    }
    flash();
    addResult(text, bytes);
  }
  function flash() {
    const f = $('#scan-flash'); f.classList.add('on'); setTimeout(() => f.classList.remove('on'), 60);
    if (navigator.vibrate) navigator.vibrate(40);
  }
  function classify(t) {
    if (/^https?:\/\//i.test(t)) return ['LIEN', `<a class="btn sm" href="${escapeHtml(t)}" target="_blank" rel="noopener noreferrer">Ouvrir</a>`];
    if (/^WIFI:/i.test(t)) {
      const g = (k) => ((new RegExp(k + ':((?:\\\\.|[^;])*)').exec(t) || [])[1] || '').replace(/\\(.)/g, '$1');
      return ['WI-FI', `Réseau : <b>${escapeHtml(g('S'))}</b> · Mot de passe : <b>${escapeHtml(g('P'))}</b>`];
    }
    if (/^BEGIN:VCARD/i.test(t) || /^MECARD:/i.test(t)) return ['CONTACT', `<button class="btn sm" data-dl="contact.vcf">Ajouter (.vcf)</button>`];
    if (/BEGIN:VEVENT/i.test(t)) return ['ÉVÉNEMENT', `<button class="btn sm" data-dl="evenement.ics">Ajouter à l'agenda (.ics)</button>`];
    if (/^BCD\n/.test(t)) { const l = t.split('\n'); return ['VIREMENT SEPA', `Bénéficiaire : <b>${escapeHtml(l[5] || '')}</b> · IBAN : <b>${escapeHtml(l[6] || '')}</b> · Montant : <b>${escapeHtml((l[7] || '').replace('EUR', '') || '—')} €</b>`]; }
    if (/^(mailto|tel|sms|smsto|geo):/i.test(t)) return [t.split(':')[0].toUpperCase(), `<a class="btn sm" href="${escapeHtml(t.replace(/^SMSTO:([^:]*):/i, 'sms:$1?body='))}">Ouvrir</a>`];
    return ['TEXTE', ''];
  }
  function addResult(text, bytes) {
    const [kind, actions] = classify(text);
    const el = document.createElement('div'); el.className = 'result';
    el.innerHTML = `<div class="kind">${kind}</div><pre></pre><div class="row-btns" style="margin-top:6px">${actions}<button class="btn ghost sm" data-copy>Copier</button>${bytes ? '<button class="btn ghost sm" data-bin>Octets bruts (.bin)</button>' : ''}</div>`;
    el.querySelector('pre').textContent = text;
    el.querySelector('[data-copy]').onclick = () => navigator.clipboard.writeText(text).then(() => toast('Copié'));
    const dl = el.querySelector('[data-dl]');
    if (dl) dl.onclick = () => saveBlob(new Blob([text], { type: mimeOf(dl.dataset.dl) }), dl.dataset.dl);
    const bin = el.querySelector('[data-bin]');
    if (bin) bin.onclick = () => saveBlob(new Blob([bytes], { type: 'application/octet-stream' }), 'qr-donnees.bin');
    $('#scan-results').prepend(el);
  }

  // ======================= Caméra =======================
  let stream = null, raf = 0, detector = null, busy = false;
  const video = $('#video');
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d', { willReadFrequently: true });

  async function start(deviceId) {
    try {
      stop();
      stream = await navigator.mediaDevices.getUserMedia({ video: deviceId ? { deviceId: { exact: deviceId } } : { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 960 } } });
      video.srcObject = stream; await video.play();
      $('#scan-start').hidden = true; $('#scan-stop').hidden = false;
      if ('BarcodeDetector' in window) {
        try { const f = await BarcodeDetector.getSupportedFormats(); if (f.includes('qr_code')) detector = new BarcodeDetector({ formats: ['qr_code'] }); } catch { detector = null; }
      }
      const devs = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'videoinput');
      const sel = $('#cam-select');
      if (devs.length > 1) {
        sel.innerHTML = ''; devs.forEach((d, i) => sel.add(new Option(d.label || 'Caméra ' + (i + 1), d.deviceId)));
        const cur = stream.getVideoTracks()[0].getSettings().deviceId; if (cur) sel.value = cur;
        sel.hidden = false;
      }
      loop();
    } catch (e) { toast('Caméra indisponible : ' + e.message, 4000); }
  }
  function stop() {
    cancelAnimationFrame(raf);
    if (stream) stream.getTracks().forEach((t) => t.stop());
    stream = null; video.srcObject = null;
    $('#scan-start').hidden = false; $('#scan-stop').hidden = true;
  }
  // jsQR fournit les octets exacts (utile pour le binaire) ; BarcodeDetector est plus rapide.
  function decodeCanvas(w, h) {
    const img = ctx.getImageData(0, 0, w, h);
    const r = window.jsQR(img.data, w, h, { inversionAttempts: 'attemptBoth' });
    if (!r) return null;
    const bytes = new Uint8Array(r.binaryData);
    const ascii = bytes.every((b) => b < 128);
    let text = r.data;
    if (!ascii) { try { text = new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch { text = r.data; } }
    return { text, bytes: ascii ? null : bytes };
  }
  async function loop() {
    if (!stream) return;
    raf = requestAnimationFrame(loop);
    if (busy || video.readyState < 2) return;
    busy = true;
    try {
      if (detector) {
        const codes = await detector.detect(video);
        codes.forEach((c) => handle(c.rawValue));
        if (!codes.length) scanJs();
      } else scanJs();
    } catch { scanJs(); } finally { busy = false; }
  }
  function scanJs() {
    const vw = video.videoWidth, vh = video.videoHeight; if (!vw) return;
    const k = Math.min(1, 900 / Math.max(vw, vh));
    canvas.width = Math.round(vw * k); canvas.height = Math.round(vh * k);
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const r = decodeCanvas(canvas.width, canvas.height);
    if (r) handle(r.text, r.bytes);
  }
  $('#scan-start').addEventListener('click', () => start());
  $('#scan-stop').addEventListener('click', stop);
  $('#cam-select').addEventListener('change', (e) => start(e.target.value));
  $('#scan-file').addEventListener('change', async (e) => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    const bmp = await createImageBitmap(f);
    let found = null;
    for (const max of [1600, 1000, 2400, 600]) {
      const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
      canvas.width = Math.round(bmp.width * k); canvas.height = Math.round(bmp.height * k);
      ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
      found = decodeCanvas(canvas.width, canvas.height);
      if (found) break;
    }
    if (found) { last = ''; handle(found.text, found.bytes); } else toast('Aucun QR détecté dans l\'image');
  });

  // ======================= Ouverture via lien (#F… / #S…) =======================
  function fromHash() {
    if (!location.hash || location.hash.length < 3) return;
    const p = C.parseFragment(location.href);
    if (!p) return;
    history.replaceState(null, '', location.pathname + location.search); // on retire les données de l'URL
    if (p.kind === 'error') return toast('Lien QR corrompu : ' + p.error.message, 5000);
    if (p.kind === 'file') return showFile(p.packet);
    if (p.kind === 'chunk') {
      const r = addChunk(p);
      if (!r.complete) {
        showView('scan');
        toast(`QR ${p.i}/${p.n} reçu (${r.got}/${r.n}). Scannez les suivants — ici avec la caméra ou via l'appareil photo.`, 6000);
      }
    }
  }
  addEventListener('hashchange', fromHash);
  fromHash();

  window.Scanner = { stop };
})();
