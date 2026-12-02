/* Définition des types de contenu : champs du formulaire + construction de la chaîne QR. */
(function (global) {
  'use strict';

  // Échappement des formats MECARD / WIFI : \ ; , : "
  const escMe = (s) => String(s || '').replace(/([\\;,:"])/g, '\\$1');
  // Échappement vCard / iCal : \ ; , et retours ligne
  const escV = (s) => String(s || '').replace(/([\\;,])/g, '\\$1').replace(/\r?\n/g, '\\n');
  const digits = (s) => String(s || '').replace(/[^\d+]/g, '');
  const enc = encodeURIComponent;

  function normalizeUrl(u) {
    u = String(u || '').trim();
    if (!u) return '';
    if (!/^[a-z][a-z0-9+.-]*:/i.test(u)) u = 'https://' + u;
    return u;
  }

  // Paramètres de suivi supprimés par le « nettoyage intelligent »
  const TRACKING = /^(utm_[a-z_]+|fbclid|gclid|gbraid|wbraid|dclid|msclkid|mc_cid|mc_eid|igshid|igsh|si|_hsenc|_hsmi|mkt_tok|yclid|ref_src|ref_url|trk|trkCampaign|spm|scid|vero_id|oly_anon_id|oly_enc_id|_ga|_gl|s_cid|cmpid)$/i;
  function cleanUrl(u) {
    try {
      const url = new URL(normalizeUrl(u));
      const removed = [];
      [...url.searchParams.keys()].forEach((k) => { if (TRACKING.test(k)) { removed.push(k); url.searchParams.delete(k); } });
      let out = url.toString();
      if (!url.search && out.endsWith('?')) out = out.slice(0, -1);
      return { url: out, removed };
    } catch { return { url: u, removed: [] }; }
  }

  // Format AAAAMMJJTHHMMSS depuis un input datetime-local
  function icalDate(v, allDay) {
    if (!v) return '';
    const d = v.replace(/[-:]/g, '');
    return allDay ? d.slice(0, 8) : (d.length === 13 ? d + '00' : d.slice(0, 15));
  }

  function ibanValid(iban) {
    const s = iban.replace(/\s+/g, '').toUpperCase();
    if (!/^[A-Z]{2}\d{2}[A-Z0-9]{10,30}$/.test(s)) return false;
    const r = s.slice(4) + s.slice(0, 4);
    let mod = 0;
    for (const c of r) {
      const v = /\d/.test(c) ? c : String(c.charCodeAt(0) - 55);
      for (const d of v) mod = (mod * 10 + +d) % 97;
    }
    return mod === 1;
  }

  const SOCIAL = {
    linkedin: (u) => `https://www.linkedin.com/in/${u}`,
    linkedinco: (u) => `https://www.linkedin.com/company/${u}`,
    instagram: (u) => `https://www.instagram.com/${u}`,
    facebook: (u) => `https://www.facebook.com/${u}`,
    x: (u) => `https://x.com/${u}`,
    youtube: (u) => `https://www.youtube.com/@${u}`,
    tiktok: (u) => `https://www.tiktok.com/@${u}`,
    github: (u) => `https://github.com/${u}`,
  };

  const TYPES = [
    {
      id: 'url', label: 'Lien', icon: '🔗',
      fields: [{ id: 'url', label: 'Adresse web', type: 'url', placeholder: 'https://www.exemple.fr/page', full: true }],
      build: (v) => normalizeUrl(v.url),
      smartUrl: true,
    },
    {
      id: 'text', label: 'Texte', icon: '📝',
      fields: [{ id: 'text', label: 'Texte libre', type: 'textarea', rows: 6, placeholder: 'Votre texte… (accents et emojis pris en charge)', full: true }],
      build: (v) => v.text || '',
    },
    {
      id: 'wifi', label: 'Wi-Fi', icon: '📶',
      fields: [
        { id: 'ssid', label: 'Nom du réseau (SSID)', type: 'text', placeholder: 'Wifi-Invités' },
        { id: 'password', label: 'Mot de passe', type: 'text', placeholder: '••••••••' },
        { id: 'enc', label: 'Sécurité', type: 'select', options: [['WPA', 'WPA / WPA2 / WPA3'], ['WEP', 'WEP'], ['nopass', 'Aucune']], value: 'WPA' },
        { id: 'hidden', label: 'Réseau masqué', type: 'checkbox' },
      ],
      build: (v) => `WIFI:T:${v.enc};S:${escMe(v.ssid)};${v.enc !== 'nopass' ? 'P:' + escMe(v.password) + ';' : ''}${v.hidden ? 'H:true;' : ''};`,
    },
    {
      id: 'vcard', label: 'Contact', icon: '👤',
      fields: [
        { id: 'first', label: 'Prénom', type: 'text' },
        { id: 'last', label: 'Nom', type: 'text' },
        { id: 'org', label: 'Société', type: 'text' },
        { id: 'title', label: 'Fonction', type: 'text' },
        { id: 'tel', label: 'Téléphone fixe', type: 'tel' },
        { id: 'mobile', label: 'Mobile', type: 'tel' },
        { id: 'email', label: 'E-mail', type: 'email' },
        { id: 'web', label: 'Site web', type: 'url' },
        { id: 'street', label: 'Adresse', type: 'text', full: true },
        { id: 'zip', label: 'Code postal', type: 'text' },
        { id: 'city', label: 'Ville', type: 'text' },
        { id: 'country', label: 'Pays', type: 'text', value: 'France' },
        { id: 'note', label: 'Note', type: 'textarea', rows: 2, full: true },
        { id: 'fmt', label: 'Format', type: 'select', options: [['vcard', 'vCard 3.0 (complet)'], ['mecard', 'MeCard (plus compact)']], value: 'vcard' },
      ],
      build: (v) => {
        if (v.fmt === 'mecard') {
          const p = [`N:${escMe(v.last)},${escMe(v.first)}`];
          if (v.org) p.push('ORG:' + escMe(v.org));
          if (v.tel) p.push('TEL:' + digits(v.tel));
          if (v.mobile) p.push('TEL:' + digits(v.mobile));
          if (v.email) p.push('EMAIL:' + escMe(v.email));
          if (v.web) p.push('URL:' + escMe(normalizeUrl(v.web)));
          const adr = [v.street, v.zip, v.city, v.country].filter(Boolean).join(', ');
          if (adr) p.push('ADR:' + escMe(adr));
          if (v.note) p.push('NOTE:' + escMe(v.note));
          return 'MECARD:' + p.join(';') + ';;';
        }
        const L = ['BEGIN:VCARD', 'VERSION:3.0', `N:${escV(v.last)};${escV(v.first)};;;`, `FN:${escV([v.first, v.last].filter(Boolean).join(' '))}`];
        if (v.org) L.push('ORG:' + escV(v.org));
        if (v.title) L.push('TITLE:' + escV(v.title));
        if (v.tel) L.push('TEL;TYPE=WORK,VOICE:' + v.tel.trim());
        if (v.mobile) L.push('TEL;TYPE=CELL:' + v.mobile.trim());
        if (v.email) L.push('EMAIL;TYPE=INTERNET:' + v.email.trim());
        if (v.web) L.push('URL:' + normalizeUrl(v.web));
        if (v.street || v.city || v.zip) L.push(`ADR;TYPE=WORK:;;${escV(v.street)};${escV(v.city)};;${escV(v.zip)};${escV(v.country)}`);
        if (v.note) L.push('NOTE:' + escV(v.note));
        L.push('END:VCARD');
        return L.join('\n');
      },
    },
    {
      id: 'email', label: 'E-mail', icon: '✉️',
      fields: [
        { id: 'to', label: 'Destinataire', type: 'email', placeholder: 'contact@exemple.fr', full: true },
        { id: 'subject', label: 'Objet', type: 'text', full: true },
        { id: 'body', label: 'Message', type: 'textarea', rows: 4, full: true },
      ],
      build: (v) => {
        const q = [];
        if (v.subject) q.push('subject=' + enc(v.subject));
        if (v.body) q.push('body=' + enc(v.body));
        return `mailto:${(v.to || '').trim()}${q.length ? '?' + q.join('&') : ''}`;
      },
    },
    {
      id: 'tel', label: 'Appel', icon: '📞',
      fields: [{ id: 'num', label: 'Numéro', type: 'tel', placeholder: '+33 2 33 00 00 00', full: true }],
      build: (v) => 'tel:' + digits(v.num),
    },
    {
      id: 'sms', label: 'SMS', icon: '💬',
      fields: [
        { id: 'num', label: 'Numéro', type: 'tel', placeholder: '+33 6 00 00 00 00', full: true },
        { id: 'msg', label: 'Message pré-rempli', type: 'textarea', rows: 3, full: true },
      ],
      build: (v) => `SMSTO:${digits(v.num)}:${v.msg || ''}`,
    },
    {
      id: 'whatsapp', label: 'WhatsApp', icon: '🟢',
      fields: [
        { id: 'num', label: 'Numéro international', type: 'tel', placeholder: '33600000000', full: true },
        { id: 'msg', label: 'Message pré-rempli', type: 'textarea', rows: 3, full: true },
      ],
      build: (v) => `https://wa.me/${digits(v.num).replace(/^\+/, '')}${v.msg ? '?text=' + enc(v.msg) : ''}`,
    },
    {
      id: 'geo', label: 'Lieu', icon: '📍',
      fields: [
        { id: 'lat', label: 'Latitude', type: 'text', placeholder: '48.8378' },
        { id: 'lng', label: 'Longitude', type: 'text', placeholder: '-1.5975' },
        { id: 'label', label: 'Libellé (facultatif)', type: 'text', full: true },
        { id: 'fmt', label: 'Format', type: 'select', options: [['geo', 'geo: (natif, ouvre l\'appli de cartes)'], ['gmaps', 'Lien Google Maps'], ['osm', 'Lien OpenStreetMap']], value: 'geo' },
      ],
      action: { id: 'locate', label: '📍 Ma position' },
      build: (v) => {
        const lat = String(v.lat || '').replace(',', '.').trim();
        const lng = String(v.lng || '').replace(',', '.').trim();
        if (!lat || !lng) return '';
        if (v.fmt === 'gmaps') return `https://maps.google.com/?q=${lat},${lng}`;
        if (v.fmt === 'osm') return `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=17/${lat}/${lng}`;
        return `geo:${lat},${lng}${v.label ? '?q=' + lat + ',' + lng + '(' + enc(v.label) + ')' : ''}`;
      },
    },
    {
      id: 'event', label: 'Événement', icon: '📅',
      fields: [
        { id: 'title', label: 'Titre', type: 'text', full: true },
        { id: 'start', label: 'Début', type: 'datetime-local' },
        { id: 'end', label: 'Fin', type: 'datetime-local' },
        { id: 'allday', label: 'Journée entière', type: 'checkbox' },
        { id: 'loc', label: 'Lieu', type: 'text', full: true },
        { id: 'desc', label: 'Description', type: 'textarea', rows: 3, full: true },
      ],
      build: (v) => {
        const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'BEGIN:VEVENT', 'SUMMARY:' + escV(v.title)];
        if (v.start) L.push((v.allday ? 'DTSTART;VALUE=DATE:' : 'DTSTART:') + icalDate(v.start, v.allday));
        if (v.end) L.push((v.allday ? 'DTEND;VALUE=DATE:' : 'DTEND:') + icalDate(v.end, v.allday));
        if (v.loc) L.push('LOCATION:' + escV(v.loc));
        if (v.desc) L.push('DESCRIPTION:' + escV(v.desc));
        L.push('END:VEVENT', 'END:VCALENDAR');
        return L.join('\n');
      },
    },
    {
      id: 'epc', label: 'Virement SEPA', icon: '💶',
      note: 'QR « EPC069-12 » (GiroCode) lu par la plupart des applis bancaires européennes. Niveau de correction forcé à M (norme).',
      forceEcc: 'M',
      fields: [
        { id: 'name', label: 'Bénéficiaire (70 car. max)', type: 'text', maxlength: 70, full: true },
        { id: 'iban', label: 'IBAN', type: 'text', placeholder: 'FR76 …', full: true },
        { id: 'bic', label: 'BIC (facultatif en zone SEPA)', type: 'text' },
        { id: 'amount', label: 'Montant (€)', type: 'text', placeholder: '1234,56' },
        { id: 'ref', label: 'Libellé / référence (140 car. max)', type: 'text', maxlength: 140, full: true },
      ],
      validate: (v) => {
        const w = [];
        if (v.iban && !ibanValid(v.iban)) w.push('IBAN invalide (clé de contrôle).');
        const a = parseFloat(String(v.amount || '').replace(/\s/g, '').replace(',', '.'));
        if (v.amount && (isNaN(a) || a < 0.01 || a > 999999999.99)) w.push('Montant hors limites (0,01 à 999 999 999,99 €).');
        return w;
      },
      build: (v) => {
        if (!v.name || !v.iban) return '';
        const a = parseFloat(String(v.amount || '').replace(/\s/g, '').replace(',', '.'));
        return ['BCD', '002', '1', 'SCT', (v.bic || '').replace(/\s/g, '').toUpperCase(), v.name.slice(0, 70),
          v.iban.replace(/\s/g, '').toUpperCase(), isNaN(a) ? '' : 'EUR' + a.toFixed(2), '', '', (v.ref || '').slice(0, 140)].join('\n').replace(/\n+$/, '');
      },
    },
    {
      id: 'social', label: 'Réseau social', icon: '🌐',
      fields: [
        { id: 'net', label: 'Réseau', type: 'select', options: [['linkedin', 'LinkedIn (profil)'], ['linkedinco', 'LinkedIn (entreprise)'], ['instagram', 'Instagram'], ['facebook', 'Facebook'], ['x', 'X / Twitter'], ['youtube', 'YouTube'], ['tiktok', 'TikTok'], ['github', 'GitHub']], value: 'linkedin' },
        { id: 'user', label: 'Identifiant', type: 'text', placeholder: 'mon-entreprise' },
      ],
      build: (v) => (v.user ? SOCIAL[v.net](enc(v.user.replace(/^@/, '').trim())) : ''),
    },
    { id: 'app', label: 'Mini-app HTML', icon: '🧩', special: true },
    { id: 'file', label: 'Fichier hors-ligne', icon: '📦', special: true },
  ];

  global.Payloads = { TYPES, normalizeUrl, cleanUrl, ibanValid };
})(window);
