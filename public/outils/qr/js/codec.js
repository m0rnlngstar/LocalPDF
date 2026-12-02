/* Codec : encodages compacts, format de paquet fichier, capacités QR.
 * Tout est local : aucune donnée ne quitte le navigateur. */
(function (global) {
  'use strict';

  // ---------- UTF-8 <-> "chaîne binaire" (1 caractère = 1 octet) ----------
  // qr-code-styling encode chaque caractère sur un octet (charCode & 0xFF) :
  // on lui passe donc toujours une chaîne binaire pour garantir l'UTF-8 / le binaire exact.
  const te = new TextEncoder();
  const td = new TextDecoder();
  function bytesToBin(bytes) {
    let s = '';
    for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return s;
  }
  function binToBytes(s) {
    const b = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i) & 0xff;
    return b;
  }
  const utf8Bin = (str) => bytesToBin(te.encode(str));

  // ---------- Base43 : sous-ensemble du mode alphanumérique QR, sûr dans un fragment d'URL ----------
  // 2 octets -> 3 caractères (43^3 = 79 507 ≥ 65 536). En mode alphanumérique (5,5 bits/car.),
  // cela coûte 16,5 bits pour 16 bits utiles, contre 21,3 bits en base64 mode octet : ~29 % de capacité en plus.
  const B43 = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ$*+-./:';
  const B43_IDX = Object.fromEntries([...B43].map((c, i) => [c, i]));
  function b43enc(bytes) {
    let out = '';
    let i = 0;
    for (; i + 1 < bytes.length; i += 2) {
      let v = bytes[i] * 256 + bytes[i + 1];
      out += B43[v % 43]; v = Math.floor(v / 43);
      out += B43[v % 43]; v = Math.floor(v / 43);
      out += B43[v];
    }
    if (i < bytes.length) {
      const v = bytes[i];
      out += B43[v % 43] + B43[Math.floor(v / 43)];
    }
    return out;
  }
  function b43dec(str) {
    str = str.toUpperCase();
    if (str.length % 3 === 1) throw new Error('Base43 invalide (longueur)');
    const out = new Uint8Array(Math.floor(str.length / 3) * 2 + (str.length % 3 === 2 ? 1 : 0));
    let o = 0;
    const idx = (c) => { const v = B43_IDX[c]; if (v === undefined) throw new Error('Base43 invalide (car. « ' + c + ' »)'); return v; };
    let i = 0;
    for (; i + 2 < str.length; i += 3) {
      const v = idx(str[i]) + idx(str[i + 1]) * 43 + idx(str[i + 2]) * 1849;
      if (v > 0xffff) throw new Error('Base43 invalide (valeur)');
      out[o++] = v >> 8; out[o++] = v & 0xff;
    }
    if (i < str.length) {
      const v = idx(str[i]) + idx(str[i + 1]) * 43;
      if (v > 0xff) throw new Error('Base43 invalide (valeur)');
      out[o++] = v;
    }
    return out;
  }

  // ---------- Base64url ----------
  function b64uEnc(bytes) {
    return btoa(bytesToBin(bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function b64uDec(str) {
    str = str.replace(/-/g, '+').replace(/_/g, '/');
    while (str.length % 4) str += '=';
    return binToBytes(atob(str));
  }

  // ---------- Paquet fichier ----------
  // [octet flags][longueur nom][nom UTF-8][données]
  // flags : bit0 = deflate brut ; bits 4-7 = version (1)
  const FLAG_DEFLATE = 1;
  const VERSION = 1 << 4;
  function packFile(name, data, deflated) {
    let nb = te.encode(name || 'fichier');
    if (nb.length > 255) nb = nb.subarray(0, 255);
    const out = new Uint8Array(2 + nb.length + data.length);
    out[0] = VERSION | (deflated ? FLAG_DEFLATE : 0);
    out[1] = nb.length;
    out.set(nb, 2);
    out.set(data, 2 + nb.length);
    return out;
  }
  function unpackFile(bytes) {
    if (bytes.length < 2 || (bytes[0] >> 4) !== 1) throw new Error('Paquet inconnu ou version non prise en charge');
    const deflated = !!(bytes[0] & FLAG_DEFLATE);
    const nl = bytes[1];
    const name = td.decode(bytes.subarray(2, 2 + nl));
    let data = bytes.subarray(2 + nl);
    if (deflated) data = global.fflate.inflateSync(data);
    return { name, data, deflated };
  }

  // ---------- Liens « fichier » et « séquence » ----------
  // #F<base43>   fichier, encodage compact      | #f<base64url> fichier, encodage compatible
  // #S/ID/I/N/<base43> fragment de séquence     | #s/ID/I/N/<base64url>
  function encodeFileFragment(packet, compact) {
    return compact ? 'F' + b43enc(packet) : 'f' + b64uEnc(packet);
  }
  function encodeChunkFragment(id, i, n, bytes, compact) {
    return compact ? `S/${id}/${i}/${n}/` + b43enc(bytes) : `s/${id}/${i}/${n}/` + b64uEnc(bytes);
  }
  // Analyse un texte scanné ou un hash : renvoie {kind:'file', packet} | {kind:'chunk', ...} | null
  function parseFragment(text) {
    if (!text) return null;
    const h = text.indexOf('#');
    let frag = h >= 0 ? text.slice(h + 1) : text;
    if (!frag) return null;
    try {
      if (frag[0] === 'F' || frag[0] === 'f') {
        if (h < 0) return null; // un texte nu commençant par F n'est pas un paquet
        const packet = frag[0] === 'F' ? b43dec(frag.slice(1)) : b64uDec(frag.slice(1));
        return { kind: 'file', packet };
      }
      const m = /^([Ss])\/([0-9A-Za-z]{2,8})\/(\d+)\/(\d+)\/(.*)$/.exec(frag);
      if (m) {
        const bytes = m[1] === 'S' ? b43dec(m[5]) : b64uDec(m[5]);
        return { kind: 'chunk', id: m[2].toUpperCase(), i: +m[3], n: +m[4], bytes };
      }
    } catch (e) {
      return { kind: 'error', error: e };
    }
    return null;
  }

  // ---------- Capacité QR ----------
  // Mode choisi par qr-code-styling (même logique) sur la chaîne passée.
  function qrMode(s) {
    if (/^[0-9]*$/.test(s)) return 'Numeric';
    if (/^[0-9A-Z $%*+\-./:]*$/.test(s)) return 'Alphanumeric';
    return 'Byte';
  }
  // Capacité maximale (version 40) par mode et niveau de correction.
  const CAP40 = {
    Numeric: { L: 7089, M: 5596, Q: 3993, H: 3057 },
    Alphanumeric: { L: 4296, M: 3391, Q: 2420, H: 1852 },
    Byte: { L: 2953, M: 2331, Q: 1663, H: 1273 },
  };
  function capacity(s, ecc) {
    const mode = qrMode(s);
    return { mode, max: CAP40[mode][ecc], used: s.length };
  }
  // ---------- Segments mixtes ----------
  // « #» n'existe pas en mode alphanumérique : un lien « https://hôte/#F<base43> » est donc découpé
  // en un segment octet (le préfixe) + un segment alphanumérique (les données). Gain ≈ 29 %.
  const ALNUM = /^[0-9A-Z $%*+\-./:]*$/;
  function segments(s) {
    if (qrMode(s) !== 'Byte') return [[s, qrMode(s)]];
    const h = s.indexOf('#');
    if (h >= 0 && s.length - h > 24 && ALNUM.test(s.slice(h + 1))) return [[s.slice(0, h + 1), 'Byte'], [s.slice(h + 1), 'Alphanumeric']];
    return [[s, 'Byte']];
  }
  // Bits nécessaires (en-têtes de version 10-40, cas le plus défavorable).
  function segBits(str, mode) {
    const n = str.length;
    if (mode === 'Numeric') return 4 + 14 + 10 * Math.floor(n / 3) + [0, 4, 7][n % 3];
    if (mode === 'Alphanumeric') return 4 + 13 + 11 * Math.floor(n / 2) + 6 * (n % 2);
    return 4 + 16 + 8 * n;
  }
  // Mots de code de données par version (ISO/IEC 18004, tableau 7).
  const DCW = {
    L: [19, 34, 55, 80, 108, 136, 156, 194, 232, 274, 324, 370, 428, 461, 523, 589, 647, 721, 795, 861, 932, 1006, 1094, 1174, 1276, 1370, 1468, 1531, 1631, 1735, 1843, 1955, 2071, 2191, 2306, 2434, 2566, 2702, 2812, 2956],
    M: [16, 28, 44, 64, 86, 108, 124, 154, 182, 216, 254, 290, 334, 365, 415, 453, 507, 563, 627, 669, 714, 782, 860, 914, 1000, 1062, 1128, 1193, 1267, 1373, 1455, 1541, 1631, 1725, 1812, 1914, 1992, 2102, 2216, 2334],
    Q: [13, 22, 34, 48, 62, 76, 88, 110, 132, 154, 180, 206, 244, 261, 295, 325, 367, 397, 445, 485, 512, 568, 614, 664, 718, 754, 808, 871, 911, 985, 1033, 1115, 1171, 1231, 1286, 1354, 1426, 1502, 1582, 1666],
    H: [9, 16, 26, 36, 46, 60, 66, 86, 100, 122, 140, 158, 180, 197, 223, 253, 283, 313, 341, 385, 406, 442, 464, 514, 538, 596, 628, 661, 701, 745, 793, 845, 901, 961, 986, 1054, 1096, 1142, 1222, 1276],
  };
  const DCW40 = { L: DCW.L[39], M: DCW.M[39], Q: DCW.Q[39], H: DCW.H[39] };
  function fit(s, ecc) {
    const segs = segments(s);
    const used = segs.reduce((a, [d, m]) => a + segBits(d, m), 0);
    return { segs, mode: segs.length > 1 ? 'Mixte' : segs[0][1], used, max: DCW40[ecc] * 8, chars: s.length };
  }
  // Nb d'octets utiles maximum pour un paquet derrière un préfixe d'URL.
  function maxPacketBytes(prefixLen, ecc, compact, maxV) {
    const avail = DCW[ecc][Math.min(40, Math.max(10, maxV || 40)) - 1] * 8 - (4 + 16 + 8 * prefixLen);
    if (compact) {
      let chars = Math.floor(((avail - 17) * 2) / 11);
      while (chars > 0 && segBits('x'.repeat(chars), 'Alphanumeric') > avail) chars--;
      if (chars % 3 === 1) chars--;
      return Math.floor(chars / 3) * 2 + (chars % 3 === 2 ? 1 : 0);
    }
    return Math.floor((Math.floor(avail / 8) * 6) / 8);
  }

  function humanSize(n) {
    if (n < 1024) return n + ' o';
    if (n < 1048576) return (n / 1024).toFixed(n < 10240 ? 2 : 1).replace('.', ',') + ' Ko';
    return (n / 1048576).toFixed(2).replace('.', ',') + ' Mo';
  }

  global.Codec = {
    te, td, bytesToBin, binToBytes, utf8Bin,
    B43, b43enc, b43dec, b64uEnc, b64uDec,
    packFile, unpackFile, encodeFileFragment, encodeChunkFragment, parseFragment,
    qrMode, capacity, CAP40, segments, fit, maxPacketBytes, humanSize,
  };
})(window);
