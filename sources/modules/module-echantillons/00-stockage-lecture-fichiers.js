/* FICHIER FABRIQUÉ — NE PAS MODIFIER À LA MAIN.
 * Découpé dans sources/modules/module-echantillons/ ; relancer : node outils/assembler.js
 */
/* TAMBOUR·5 — module ÉCHANTILLONS : lecteur d'échantillons multiformat et banques de sons, sur n'importe quelle piste.
 *
 * Formats lus :
 *   fichiers son   WAV (8, 16, 24, 32 bits, flottant ; boucle et note de base du bloc « smpl »), AIFF / AIFC (aussi sous Chrome, avec boucle INST/MARK),
 *                  et tout ce que le navigateur sait décoder : MP3, OGG, OPUS, FLAC, M4A / AAC, WEBM…
 *   banques        SoundFont 2 (.sf2 : un preset = une banque, zones de notes et de vélocité, boucles, accord, panoramique, atténuation),
 *                  SFZ (.sfz avec ses fichiers, dans un dossier ou un ZIP), ZIP (tout ce qui précède à l'intérieur),
 *                  plusieurs fichiers ou un dossier : un KIT (un son par fichier) ou un INSTRUMENT si les noms portent des notes (« Piano C4.wav », « 60.wav »).
 * Les banques sont gardées dans le navigateur (IndexedDB) : elles restent d'une séance à l'autre ; le son de la piste ne garde que leur identifiant.
 * Lecture : dans le fil principal (une source par note), comme les batteries ; même chemin vers l'insert de piste, l'envoi et le mix,
 *   aussi pendant l'export WAV (rendu hors ligne). Pistes 1–4 : un coup par pas (la note du pas transpose) ; pistes 5–8 : notes tenues,
 *   CLAVIER (zones de la banque) ou UN ÉCHANTILLON transposé ; ONE-SHOT, TENU ou BOUCLE ; à l'envers ; début, fin ; enveloppe, filtre, polyphonie.
 * Licence : GPL-3.0 (voir CREDITS.md).
 */
const SMP = (() => {
  'use strict';
  const clamp = TBX.clamp;
  const BANKS = new Map();          // id → { id, name, kind: 'kit'|'instrument', samples: [{ n, buf }], zones: [...], size }
  const subs = []; let rev = 0, loading = null;
  const changed = () => { rev++; for (const f of subs) { try { f(); } catch (e) { /* rien */ } } };
  const str = (v, o, n) => { let s = ''; for (let i = 0; i < n && o + i < v.byteLength; i++) s += String.fromCharCode(v.getUint8(o + i)); return s; };
  const uid = () => 'b' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

  // ================= stockage (IndexedDB) =================
  // [ALLÈGEMENT] version 2 : les sons sont rangés à part (magasin « sons », un enregistrement par son) ; une banque de pads ne
  // garde que ses réglages et les numéros de ses sons. Toucher un réglage de pad n'écrit plus tout l'audio de la banque, et un son
  // partagé par plusieurs banques (découpe sur A à D) n'est rangé qu'une fois. Les banques de la version 1 (sons dedans) se lisent
  // toujours ; elles passent au nouveau format à leur prochain enregistrement.
  const DBN = 'tambour5-echantillons', STO = 'banques', SONS = 'sons';
  let dbp = null;
  function db() {
    if (dbp) return dbp;
    dbp = new Promise((res, rej) => {
      if (typeof indexedDB === 'undefined') { rej(new Error('stockage indisponible')); return; }
      const r = indexedDB.open(DBN, 2);
      r.onupgradeneeded = () => { const d = r.result; if (!d.objectStoreNames.contains(STO)) d.createObjectStore(STO, { keyPath: 'id' }); if (!d.objectStoreNames.contains(SONS)) d.createObjectStore(SONS, { keyPath: 'id' }); };
      r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
    });
    dbp.catch(() => { dbp = null; });
    return dbp;
  }
  const req = (q) => new Promise((res, rej) => { q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); });
  async function dbAll() { const d = await db(); return req(d.transaction(STO).objectStore(STO).getAll()); }
  async function dbPut(rec) { const d = await db(); return req(d.transaction(STO, 'readwrite').objectStore(STO).put(rec)); }
  async function dbDel(id) { const d = await db(); return req(d.transaction(STO, 'readwrite').objectStore(STO).delete(id)); }
  async function dbSons() { const d = await db(); return req(d.transaction(SONS).objectStore(SONS).getAll()); }
  async function dbPutSon(rec) { const d = await db(); return req(d.transaction(SONS, 'readwrite').objectStore(SONS).put(rec)); }
  async function dbDelSon(id) { const d = await db(); return req(d.transaction(SONS, 'readwrite').objectStore(SONS).delete(id)); }

  // ================= tampons =================
  // les tampons n'ont pas besoin d'un contexte audio ; en dessous de 22 050 Hz on suréchantillonne (Safari refuse les fréquences basses)
  function mkBuf(ch, sr) {
    let k = 1; while (sr * k < 22050) k++;
    if (k > 1) ch = ch.map((d) => { const o = new Float32Array(d.length * k); for (let i = 0; i < o.length; i++) { const x = i / k, j = x | 0, u = x - j; o[i] = d[j] + ((d[j + 1] || 0) - d[j]) * u; } return o; });
    const len = Math.max(1, ch[0].length), opt = { numberOfChannels: ch.length, length: len, sampleRate: sr * k };
    let b; try { b = new AudioBuffer(opt); } catch (e) { const C = window.OfflineAudioContext || window.webkitOfflineAudioContext; b = new C(1, 1, 44100).createBuffer(opt.numberOfChannels, len, opt.sampleRate); }
    ch.forEach((d, c) => { if (b.copyToChannel) b.copyToChannel(d, c); else b.getChannelData(c).set(d); });
    b._k = k; return b;
  }
  function revBuf(S) { if (S.rbuf) return S.rbuf; const b = S.buf, ch = []; for (let c = 0; c < b.numberOfChannels; c++) ch.push(b.getChannelData(c).slice().reverse()); S.rbuf = mkBuf(ch, b.sampleRate); return S.rbuf; }
  // [BOUCLES] tampon de boucle tout prêt, de a à b (en images) : une source Web Audio ne sait boucler qu'en avant et d'un coup sec.
  //   'pp' : PING-PONG, aller puis retour (sans répéter les extrémités), bouclé en entier ;
  //   'xf' : FONDU DE BOUCLE, la fin de la boucle se fond (puissance constante) dans son début sur xf × longueur (au plus la moitié) ;
  //          le premier passage garde l'attaque d'origine (début de boucle = F, fin = N).
  // Rend { ch, ls, le } (début et fin de boucle en images, dans le nouveau tampon). Fonction pure : testable sans audio.
  function boucle(chs, a, b, mode, xf) {
    const N = b - a;
    if (N < 8) return { ch: chs.map((d) => d.slice(a, Math.max(a + 1, b))), ls: 0, le: Math.max(1, N) };
    if (mode === 'pp') {
      const M = N + N - 2;
      return { ch: chs.map((d) => { const o = new Float32Array(M); o.set(d.subarray(a, b)); for (let j = 0; j < N - 2; j++) o[N + j] = d[b - 2 - j]; return o; }), ls: 0, le: M };
    }
    const F = Math.max(1, Math.min(Math.floor(N / 2) - 1, Math.round(N * clamp(+xf || 0, 0, 0.5))));
    return { ch: chs.map((d) => { const o = new Float32Array(N); o.set(d.subarray(a, b - F));
      for (let j = 0; j < F; j++) { const u = 0.5 * Math.PI * j / F; o[N - F + j] = d[b - F + j] * Math.cos(u) + d[a + j] * Math.sin(u); } return o; }), ls: F, le: N };
  }
  // tampons de boucle gardés par son (les 8 derniers), refaits seulement si la boucle change
  function loopBuf(S, RV, a, b, mode, xf) {
    const src = RV ? revBuf(S) : S.buf, key = [RV ? 1 : 0, a | 0, b | 0, mode, mode === 'xf' ? Math.round(xf * 1000) : 0].join('|');
    if (!S.lps) S.lps = new Map(); let L = S.lps.get(key); if (L) return L;
    const chs = []; for (let c = 0; c < src.numberOfChannels; c++) chs.push(src.getChannelData(c));
    const r = boucle(chs, a | 0, b | 0, mode, xf), sr = src.sampleRate, buf = mkBuf(r.ch, sr), k = buf._k || 1;
    L = { buf, ls: r.ls * k / buf.sampleRate, le: r.le * k / buf.sampleRate };
    if (S.lps.size >= 8) S.lps.delete(S.lps.keys().next().value); S.lps.set(key, L); AUDIT.boucles++; return L;
  }

  // ================= fichiers son =================
  function parseWav(ab) {
    const v = new DataView(ab); let p = 12, fmt = null, data = null, smpl = null, inst = null;
    while (p + 8 <= v.byteLength) {
      const id = str(v, p, 4), sz = v.getUint32(p + 4, true), b = p + 8;
      if (id === 'fmt ') fmt = { tag: v.getUint16(b, true), nc: v.getUint16(b + 2, true), sr: v.getUint32(b + 4, true), bits: v.getUint16(b + 14, true), sub: sz >= 26 ? v.getUint16(b + 24, true) : 0 };
      else if (id === 'data') data = { o: b, n: Math.min(sz, v.byteLength - b) };
      else if (id === 'smpl' && sz >= 36) smpl = { note: v.getUint32(b + 12, true), frac: v.getUint32(b + 16, true), n: v.getUint32(b + 28, true), s: sz >= 60 ? v.getUint32(b + 44, true) : 0, e: sz >= 60 ? v.getUint32(b + 48, true) : 0 };
      else if (id === 'inst' && sz >= 7) inst = { note: v.getUint8(b), fine: v.getInt8(b + 1), lo: v.getUint8(b + 3), hi: v.getUint8(b + 4) };
      if (sz > v.byteLength) break;
      p = b + sz + (sz & 1);
    }
    if (!fmt || !data) return null;
    const tag = fmt.tag === 0xFFFE ? fmt.sub : fmt.tag, nc = fmt.nc, bits = fmt.bits, bps = bits >> 3, fr = Math.floor(data.n / (bps * nc));
    if (!(tag === 1 || tag === 3) || !nc || !fr || ![8, 16, 24, 32, 64].includes(bits)) return null;
    const ch = []; for (let c = 0; c < nc; c++) ch.push(new Float32Array(fr));
    let o = data.o;
    for (let i = 0; i < fr; i++) for (let c = 0; c < nc; c++) {
      let x;
      if (tag === 3) x = bits === 64 ? v.getFloat64(o, true) : v.getFloat32(o, true);
      else if (bits === 8) x = (v.getUint8(o) - 128) / 128;
      else if (bits === 16) x = v.getInt16(o, true) / 32768;
      else if (bits === 24) x = (v.getUint8(o) | (v.getUint8(o + 1) << 8) | (v.getInt8(o + 2) << 16)) / 8388608;
      else x = v.getInt32(o, true) / 2147483648;
      ch[c][i] = x; o += bps;
    }
    const root = smpl && smpl.note > 0 && smpl.note < 128 ? smpl.note : inst ? inst.note : null;
    return { ch, sr: fmt.sr, root, tune: inst ? inst.fine : smpl ? Math.round(smpl.frac / 4294967296 * 100) : 0, loop: smpl && smpl.n > 0 && smpl.e > smpl.s ? [smpl.s, smpl.e + 1] : null };
  }
  function ext80(v, o) {
    const e = v.getUint16(o) & 0x7FFF, s = v.getUint16(o) & 0x8000 ? -1 : 1, hi = v.getUint32(o + 2), lo = v.getUint32(o + 6);
    if (!e && !hi && !lo) return 0; return s * (hi * 4294967296 + lo) * Math.pow(2, e - 16383 - 63);
  }
  function parseAiff(ab) {
    const v = new DataView(ab), aifc = str(v, 8, 4) === 'AIFC'; let p = 12, comm = null, ssnd = null, inst = null; const marks = {};
    while (p + 8 <= v.byteLength) {
      const id = str(v, p, 4), sz = v.getUint32(p + 4), b = p + 8;
      if (id === 'COMM') comm = { nc: v.getInt16(b), fr: v.getUint32(b + 2), bits: v.getInt16(b + 6), sr: ext80(v, b + 8), comp: aifc && sz >= 22 ? str(v, b + 18, 4) : 'NONE' };
      else if (id === 'SSND') ssnd = { o: b + 8 + v.getUint32(b) };
      else if (id === 'MARK') { let q = b + 2; const n = v.getUint16(b); for (let k = 0; k < n && q + 7 <= b + sz; k++) { const L = v.getUint8(q + 6); marks[v.getInt16(q)] = v.getUint32(q + 2); q += 7 + L + ((L + 1) & 1); } }
      else if (id === 'INST' && sz >= 14) inst = { note: v.getInt8(b), det: v.getInt8(b + 1), mode: v.getInt16(b + 8), s: v.getInt16(b + 10), e: v.getInt16(b + 12) };
      if (sz > v.byteLength) break;
      p = b + sz + (sz & 1);
    }
    if (!comm || !ssnd) return null;
    const le = comm.comp === 'sowt', fl = /^fl(32|64)$/i.test(comm.comp), bits = fl ? (/64/.test(comm.comp) ? 64 : 32) : comm.bits, bps = Math.ceil(bits / 8), nc = comm.nc;
    if (!['NONE', 'sowt', 'twos', 'fl32', 'FL32', 'fl64', 'FL64', 'in24', 'in32'].includes(comm.comp) && comm.comp !== 'NONE') return null;
    const fr = Math.min(comm.fr, Math.floor((v.byteLength - ssnd.o) / (bps * nc))); if (!fr || !nc) return null;
    const ch = []; for (let c = 0; c < nc; c++) ch.push(new Float32Array(fr));
    let o = ssnd.o;
    for (let i = 0; i < fr; i++) for (let c = 0; c < nc; c++) {
      let x;
      if (fl) x = bits === 64 ? v.getFloat64(o, le) : v.getFloat32(o, le);
      else if (bps === 1) x = v.getInt8(o) / 128;
      else if (bps === 2) x = v.getInt16(o, le) / 32768;
      else if (bps === 3) x = le ? (v.getUint8(o) | (v.getUint8(o + 1) << 8) | (v.getInt8(o + 2) << 16)) / 8388608 : ((v.getInt8(o) << 16) | (v.getUint8(o + 1) << 8) | v.getUint8(o + 2)) / 8388608;
      else x = v.getInt32(o, le) / 2147483648;
      ch[c][i] = x; o += bps;
    }
    const loop = inst && inst.mode > 0 && marks[inst.s] != null && marks[inst.e] > marks[inst.s] ? [marks[inst.s], marks[inst.e]] : null;
    return { ch, sr: Math.round(comm.sr) || 44100, root: inst && inst.note > 0 ? inst.note : null, tune: inst ? inst.det : 0, loop };
  }
  let DC = null;
  async function decode(ab) {
    const v = new DataView(ab), a = str(v, 0, 4), b = str(v, 8, 4);
    try {
      if (a === 'RIFF' && b === 'WAVE') { const r = parseWav(ab); if (r) return r; }
      if (a === 'FORM' && (b === 'AIFF' || b === 'AIFC')) { const r = parseAiff(ab); if (r) return r; }
    } catch (e) { /* on essaie le décodeur du navigateur */ }
    if (!DC) { const C = window.OfflineAudioContext || window.webkitOfflineAudioContext; DC = new C(1, 1, 48000); }
    const buf = await new Promise((res, rej) => { const q = DC.decodeAudioData(ab.slice(0), res, rej); if (q && q.then) q.then(res, rej); });
    const ch = []; for (let c = 0; c < buf.numberOfChannels; c++) ch.push(buf.getChannelData(c).slice());
    return { ch, sr: buf.sampleRate, root: null, tune: 0, loop: null };
  }

  // ================= noms de notes =================
  const PC = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 };
  function noteName(s) {
    const m = String(s).trim().match(/^([a-g])(#|♯|b|♭)?(-?\d+)$/i); if (m) return (parseInt(m[3], 10) + 1) * 12 + PC[m[1].toLowerCase()] + (m[2] ? (/[#♯]/.test(m[2]) ? 1 : -1) : 0);
    const n = parseInt(s, 10); return isNaN(n) ? null : n;
  }
  // note dans un nom de fichier : « Piano C4 », « Str_A#2 », « bass-48 » (do4 = 60)
  function noteInName(name) {
    const b = name.replace(/^.*\//, '').replace(/\.[a-z0-9]+$/i, '');
    let m = b.match(/(?:^|[^a-z])([a-g])(#|♯|b|♭|s)?(-?[0-8])(?![0-9])/i);
    if (m) return (parseInt(m[3], 10) + 1) * 12 + PC[m[1].toLowerCase()] + (m[2] ? (/[#♯s]/i.test(m[2]) ? 1 : -1) : 0);
    m = b.match(/(?:^|[^0-9])(\d{2,3})(?:[^0-9]|$)/); if (m && +m[1] >= 21 && +m[1] <= 108) return +m[1];
    return null;
  }
  const base = (n) => n.replace(/^.*\//, '').replace(/\.[a-z0-9]+$/i, '');

  // ================= ZIP =================
  async function unzip(ab) {
    const v = new DataView(ab), u8 = new Uint8Array(ab); let e = -1;
    for (let i = ab.byteLength - 22; i >= Math.max(0, ab.byteLength - 65557); i--) if (v.getUint32(i, true) === 0x06054b50) { e = i; break; }
    if (e < 0) throw new Error('ZIP illisible');
    const n = v.getUint16(e + 10, true); let p = v.getUint32(e + 16, true); const out = [], td = new TextDecoder();
    for (let k = 0; k < n; k++) {
      if (v.getUint32(p, true) !== 0x02014b50) break;
      const meth = v.getUint16(p + 10, true), csz = v.getUint32(p + 20, true), nl = v.getUint16(p + 28, true), xl = v.getUint16(p + 30, true), cl = v.getUint16(p + 32, true), lo = v.getUint32(p + 42, true);
      const name = td.decode(u8.subarray(p + 46, p + 46 + nl)); p += 46 + nl + xl + cl;
      if (name.endsWith('/') || /(^|\/)__MACOSX\//.test(name) || /(^|\/)\._/.test(name)) continue;
      const d = lo + 30 + v.getUint16(lo + 26, true) + v.getUint16(lo + 28, true);
      out.push({ name, get: async () => {
        const raw = u8.subarray(d, d + csz);
        if (meth === 0) return raw.slice().buffer;
        if (meth !== 8) throw new Error('compression ZIP ' + meth + ' non lue');
        if (typeof DecompressionStream === 'undefined') throw new Error('ce navigateur ne décompresse pas les ZIP');
        return new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer();
      } });
    }
    return out;
  }

  // ================= SFZ =================
  function parseSfz(text) {
    text = text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
    const parts = text.split(/(<[a-z_]+>)/i), L = { control: {}, global: {}, master: {}, group: {} }, regions = []; let cur = null;
    for (const t of parts) {
      const h = t.match(/^<([a-z_]+)>$/i);
      if (h) {
        const k = h[1].toLowerCase();
        if (k === 'region') { cur = {}; regions.push({ o: cur, c: Object.assign({}, L.control), g: Object.assign({}, L.global, L.master, L.group) }); }
        else if (L[k]) { if (k === 'group') L.group = {}; if (k === 'master') { L.master = {}; L.group = {}; } cur = L[k]; }
        else cur = null;
        continue;
      }
      if (!cur) continue;
      const re = /([a-z0-9_]+)=([\s\S]*?)(?=\s+[a-z0-9_]+=|\s*$)/gi; let m; const s = t.trim();
      while ((m = re.exec(s))) cur[m[1].toLowerCase()] = m[2].trim();
    }
    return regions.map((r) => ({ c: r.c, o: Object.assign({}, r.g, r.o) }));
  }

  // ================= SoundFont 2 =================
  function parseSf2(ab) {
    const v = new DataView(ab);
    if (str(v, 0, 4) !== 'RIFF' || str(v, 8, 4) !== 'sfbk') throw new Error('SoundFont illisible');
    const C = {}; let p = 12;
    while (p + 8 <= v.byteLength) {
      const id = str(v, p, 4), sz = v.getUint32(p + 4, true);
      if (id === 'LIST') { let q = p + 12; const end = Math.min(v.byteLength, p + 8 + sz); while (q + 8 <= end) { const cid = str(v, q, 4), cs = v.getUint32(q + 4, true); C[cid] = { o: q + 8, n: cs }; q += 8 + cs + (cs & 1); } }
      p += 8 + sz + (sz & 1);
    }
    const rec = (id, size, f) => { const c = C[id], o = []; if (!c) return o; for (let q = c.o; q + size <= c.o + c.n; q += size) o.push(f(q)); return o; };
    const nm = (o) => { let s = ''; for (let i = 0; i < 20; i++) { const b = v.getUint8(o + i); if (!b) break; s += String.fromCharCode(b); } return s.trim(); };
    const gen = (o) => ({ op: v.getUint16(o, true), a: v.getInt16(o + 2, true), u: v.getUint16(o + 2, true), lo: v.getUint8(o + 2), hi: v.getUint8(o + 3) });
    const phdr = rec('phdr', 38, (o) => ({ n: nm(o), pre: v.getUint16(o + 20, true), bank: v.getUint16(o + 22, true), bag: v.getUint16(o + 24, true) }));
    const pbag = rec('pbag', 4, (o) => v.getUint16(o, true)), pgen = rec('pgen', 4, gen);
    const inst = rec('inst', 22, (o) => ({ n: nm(o), bag: v.getUint16(o + 20, true) })), ibag = rec('ibag', 4, (o) => v.getUint16(o, true)), igen = rec('igen', 4, gen);
    const shdr = rec('shdr', 46, (o) => ({ n: nm(o), s: v.getUint32(o + 20, true), e: v.getUint32(o + 24, true), ls: v.getUint32(o + 28, true), le: v.getUint32(o + 32, true), sr: v.getUint32(o + 36, true), key: v.getUint8(o + 40), corr: v.getInt8(o + 41), type: v.getUint16(o + 44, true) }));
    const sm = C.smpl;
    const zones = (bags, gens, a, b) => { const z = []; for (let k = a; k < b && k + 1 < bags.length + 1; k++) { const m = {}; for (let g = bags[k]; g < (bags[k + 1] == null ? gens.length : bags[k + 1]); g++) if (gens[g]) m[gens[g].op] = gens[g]; z.push(m); } return z; };
    const presets = phdr.slice(0, -1).map((h, k) => ({ k, n: h.n || 'PRESET ' + (k + 1), bank: h.bank, pre: h.pre })).sort((a, b) => a.bank - b.bank || a.pre - b.pre);
    function build(k) {
      const P = phdr[k], pz = zones(pbag, pgen, P.bag, phdr[k + 1].bag), pg = pz.length && pz[0][41] == null ? pz.shift() : {};
      const samples = [], smap = new Map(), out = [];
      const val = (G, PG, op) => (G[op] ? G[op].a : 0) + (PG[op] ? PG[op].a : 0);
      for (const z of pz) {
        if (!z[41]) continue; const ii = z[41].u, I = inst[ii]; if (!I || !inst[ii + 1]) continue;
        const iz = zones(ibag, igen, I.bag, inst[ii + 1].bag), ig = iz.length && iz[0][53] == null ? iz.shift() : {};
        const PG = Object.assign({}, pg, z);
        for (const q of iz) {
          if (!q[53]) continue; const G = Object.assign({}, ig, q), sh = shdr[G[53].u]; if (!sh || sh.e <= sh.s || !sm) continue;
          const kr = [Math.max(G[43] ? G[43].lo : 0, PG[43] ? PG[43].lo : 0), Math.min(G[43] ? G[43].hi : 127, PG[43] ? PG[43].hi : 127)];
          const vr = [Math.max(G[44] ? G[44].lo : 0, PG[44] ? PG[44].lo : 0), Math.min(G[44] ? G[44].hi : 127, PG[44] ? PG[44].hi : 127)];
          if (kr[0] > kr[1] || vr[0] > vr[1]) continue;
          let si = smap.get(G[53].u);
          if (si == null) {
            const n = sh.e - sh.s, d = new Float32Array(n), o = sm.o + sh.s * 2;
            for (let i = 0; i < n && o + i * 2 + 1 < v.byteLength; i++) d[i] = v.getInt16(o + i * 2, true) / 32768;
            si = samples.length; samples.push({ n: sh.n, ch: [d], sr: sh.sr || 44100 }); smap.set(G[53].u, si);
          }
          const off = (op, co) => (G[op] ? G[op].a : 0) + 32768 * (G[co] ? G[co].a : 0);
          const s0 = Math.max(0, off(0, 4)), e0 = sh.e - sh.s + off(1, 12), ls = sh.ls - sh.s + off(2, 45), le = sh.le - sh.s + off(3, 50);
          const mode = G[54] ? G[54].u & 3 : 0, root = G[58] && G[58].a >= 0 && G[58].a < 128 ? G[58].a : sh.key < 128 ? sh.key : 60;
          out.push({ n: sh.n, smp: si, root, lo: kr[0], hi: kr[1], vlo: vr[0], vhi: vr[1], tune: val(G, PG, 51) * 100 + val(G, PG, 52) + sh.corr,
            loop: (mode === 1 || mode === 3) && le > ls ? [ls, le] : null, s0, e0: Math.max(s0 + 16, e0), gain: Math.pow(10, -Math.max(0, val(G, PG, 48)) / 200), pan: clamp(val(G, PG, 17) / 500, -1, 1) });
        }
      }
      return { name: P.n, kind: 'instrument', samples, zones: out };
    }
    return { presets, build };
  }

  // ================= construire une banque =================
  function zoneOf(r, i, n) { return { n: n || base(r.name || 'son ' + (i + 1)), smp: i, root: r.root != null ? r.root : 60, lo: 0, hi: 127, vlo: 0, vhi: 127, tune: r.tune || 0, loop: r.loop || null, s0: 0, e0: r.ch[0].length, gain: 1, pan: 0 }; }
  // plusieurs fichiers : un instrument si les noms portent des notes, sinon un kit
  function fromFiles(list, name) {
    const samples = list.map((r) => ({ n: base(r.name), ch: r.ch, sr: r.sr })), zones = list.map((r, i) => zoneOf(r, i));
    const notes = list.map((r) => (r.root != null ? r.root : noteInName(r.name)));
    const inst = list.length > 1 && notes.filter((x) => x != null).length >= list.length * 0.66 && new Set(notes.filter((x) => x != null)).size > 1;
    if (inst) {
      const zs = zones.map((z, i) => Object.assign(z, { root: notes[i] != null ? notes[i] : 60 })).sort((a, b) => a.root - b.root);
      zs.forEach((z, k) => { z.lo = k ? Math.floor((zs[k - 1].root + z.root) / 2) + 1 : 0; z.hi = k < zs.length - 1 ? Math.floor((z.root + zs[k + 1].root) / 2) : 127; });
      return { name, kind: 'instrument', samples, zones: zs };
    }
    return { name, kind: 'kit', samples, zones };
  }
  async function fromSfz(text, sfzPath, files) {
    const R = parseSfz(text), dir = sfzPath.includes('/') ? sfzPath.slice(0, sfzPath.lastIndexOf('/') + 1) : '';
    const find = (rel) => {
      const p = (dir + rel.replace(/\\/g, '/')).split('/').reduce((a, x) => { if (x === '..') a.pop(); else if (x && x !== '.') a.push(x); return a; }, []).join('/').toLowerCase();
      return files.find((f) => f.name.toLowerCase() === p) || files.find((f) => f.name.toLowerCase().endsWith('/' + base(rel).toLowerCase() + rel.slice(rel.lastIndexOf('.')).toLowerCase())) || files.find((f) => base(f.name).toLowerCase() === base(rel).toLowerCase());
    };
    const samples = [], smap = new Map(), zones = [];
    for (const r of R) {
      const o = r.o; if (!o.sample || o.trigger === 'release') continue;
      const rel = (r.c.default_path || '') + o.sample, f = find(rel); if (!f) continue;
      let si = smap.get(f.name), d = si != null ? samples[si] : null;
      if (si == null) { const a = await decode(await f.get()); si = samples.length; d = { n: base(f.name), ch: a.ch, sr: a.sr, a }; samples.push(d); smap.set(f.name, si); }
      const key = o.key != null ? noteName(o.key) : null, lo = o.lokey != null ? noteName(o.lokey) : key != null ? key : 0, hi = o.hikey != null ? noteName(o.hikey) : key != null ? key : 127;
      const root = o.pitch_keycenter != null ? noteName(o.pitch_keycenter) : key != null ? key : d.a.root != null ? d.a.root : 60, len = d.ch[0].length;
      const lm = o.loop_mode || (d.a.loop ? 'loop_continuous' : 'no_loop'), ls = o.loop_start != null ? +o.loop_start : d.a.loop ? d.a.loop[0] : 0, le = o.loop_end != null ? +o.loop_end + 1 : d.a.loop ? d.a.loop[1] : len;
      zones.push({ n: base(o.sample), smp: si, root: root == null ? 60 : root, lo, hi, vlo: o.lovel != null ? +o.lovel : 0, vhi: o.hivel != null ? +o.hivel : 127,
        tune: (+o.tune || 0) + 100 * (+o.transpose || 0), loop: /loop_(continuous|sustain)/.test(lm) && le > ls ? [ls, le] : null,
        s0: +o.offset || 0, e0: o.end != null ? Math.min(len, +o.end + 1) : len, gain: Math.pow(10, (+o.volume || 0) / 20), pan: clamp((+o.pan || 0) / 100, -1, 1) });
    }
    samples.forEach((s) => delete s.a);
    if (!zones.length) throw new Error('SFZ : aucun fichier son trouvé (importez le dossier ou le ZIP entier)');
    return { name: base(sfzPath), kind: 'instrument', samples, zones };
  }

  // ================= banques : mémoire + stockage =================
  // sons : numéro → { ch, sr } (magasin « sons ») ; partage : numéro → objet son déjà créé (le même pour toutes les banques)
  function live(rec, sons, partage) {
    const son = (s) => {
      if (!s.sid) return { n: s.n, buf: mkBuf(s.ch, s.sr) };
      if (partage && partage.has(s.sid)) return partage.get(s.sid);
      const r = sons && sons.get(s.sid), S = r ? { n: s.n, sid: s.sid, saved: true, buf: mkBuf(r.ch, r.sr) } : { n: s.n, sid: s.sid, saved: true, manque: 1, buf: mkBuf([new Float32Array(16)], 44100) };
      if (partage) partage.set(s.sid, S); return S;
    };
    const B = { id: rec.id, name: rec.name, kind: rec.kind, pads: rec.pads | 0, trig: rec.trig | 0, mono: rec.mono | 0, zones: rec.zones, samples: rec.samples.map(son), size: 0, date: rec.date,
      cat: rec.cat || '', pack: rec.pack || '', packNom: rec.packNom || '', origin: rec.origin || 'perso' };
    B.size = B.samples.reduce((a, S) => a + S.buf.length * S.buf.numberOfChannels * 4, 0);
    // positions en images du tampon (suréchantillonné si besoin)
    B.samples.forEach((s, i) => { const k = s.buf._k || 1; if (k > 1) for (const z of B.zones) if (z.smp === i) { z.s0 *= k; z.e0 *= k; if (z.loop) z.loop = [z.loop[0] * k, z.loop[1] * k]; } });
    return B;
  }
  async function add(bank, meta) {
    const M = meta || {};
    const rec = { id: uid(), name: bank.name || 'BANQUE', kind: bank.kind, pads: bank.pads | 0, date: Date.now(), zones: bank.zones, samples: bank.samples.map((s) => ({ n: s.n, ch: s.ch, sr: s.sr })),
      cat: M.cat || '', pack: M.pack || '', packNom: M.packNom || '', origin: M.origin || 'perso' };
    const B = live(Object.assign({}, rec, { zones: rec.zones.map((z) => Object.assign({}, z, { loop: z.loop ? z.loop.slice() : null })) }));
    BANKS.set(B.id, B); changed();
    try { await dbPut(rec); } catch (e) { B.temp = true; }
    return B;
  }
  function load() {
    if (loading) return loading;
    loading = Promise.all([dbAll(), dbSons().catch(() => [])]).then(([all, sl]) => {
      const sons = new Map((sl || []).map((r) => [r.id, r])), partage = new Map(), vus = new Set();
      for (const r of all || []) { for (const x of r.samples || []) if (x.sid) vus.add(x.sid); if (!BANKS.has(r.id)) { try { BANKS.set(r.id, live(r, sons, partage)); } catch (e) { console.warn('banque illisible', r.name, e); } } }
      // sons que plus aucune banque n'utilise : retirés du stockage
      for (const id of sons.keys()) if (!vus.has(id)) dbDelSon(id).catch(() => {});
      changed();
    }).catch(() => { /* pas de stockage : banques de la séance seulement */ });
    return loading;
  }
  async function remove(id) { BANKS.delete(id); changed(); try { await dbDel(id); } catch (e) { /* rien */ } }
  async function rename(id, name) { const B = BANKS.get(id); if (!B) return; B.name = name; changed(); try { const all = await dbAll(); const r = all.find((x) => x.id === id); if (r) { r.name = name; await dbPut(r); } } catch (e) { /* rien */ } }

  // ================= import =================
  // files : objets File (ou { name, get() → ArrayBuffer }) ; renvoie les banques créées. SF2 : onPreset(list) → index du preset (ou tableau d'index)
  const AUD = /\.(wav|wave|aif|aiff|aifc|mp3|ogg|oga|opus|flac|m4a|mp4|aac|caf|webm)$/i;
  const SB = 'tambour-soundbank/1';
  // SOUNDBANK : un « soundbank.json » dans le ZIP décrit des programmes (un programme = une banque, avec sa catégorie).
  // On le lit avant tout le reste pour ne pas importer un CD entier en vrac quand le pack dit quoi en faire.
  async function lireSoundbank(files) {
    const f = files.find((x) => /(^|\/)soundbank\.json$/i.test(x.name));
    if (!f) return null;
    let m; try { m = JSON.parse(new TextDecoder().decode(await f.get())); } catch (e) { console.warn('soundbank illisible', e); return null; }
    if (!m || typeof m !== 'object' || !m.format) return null;
    if (String(m.format) !== SB) throw new Error('soundbank ' + m.format + ' : version inconnue (attendu ' + SB + ')');
    return { m, f };
  }
  async function importFiles(input, opt = {}) {
    let files = [...input].map((f) => (f.get ? f : { name: f.webkitRelativePath || f.name, get: () => f.arrayBuffer() }));
    const out = [], say = opt.progress || (() => {});
    // ZIP : on les ouvre et on garde leurs fichiers
    for (const z of files.filter((f) => /\.zip$/i.test(f.name))) { say('ZIP · ' + base(z.name)); const inner = await unzip(await z.get()); files = files.filter((f) => f !== z).concat(inner); }
    // SOUNDBANK : le ZIP porte un soundbank.json → une banque par programme, et on s'arrête là (pas d'import en vrac)
    const sb = await lireSoundbank(files);
    if (sb) {
      const M = sb.m, meta = { cat: String(M.cat || '').toUpperCase().slice(0, 12), pack: String(M.id || ''), packNom: String(M.nom || ''), origin: 'pack' };
      say('SOUNDBANK · ' + (meta.packNom || base(sb.f.name)));
      for (const p of (Array.isArray(M.programmes) ? M.programmes : [])) {
        const sf = p && p.sfz ? files.find((x) => x.name === p.sfz) || files.find((x) => base(x.name).toLowerCase() === base(String(p.sfz)).toLowerCase()) : null;
        if (!sf) { console.warn('soundbank : SFZ absent', p && p.sfz); continue; }
        let b; try { b = await fromSfz(new TextDecoder().decode(await sf.get()), sf.name, files); } catch (e) { console.warn('soundbank : programme illisible', p && p.nom, e); continue; }
        b.name = String(p.nom || b.name);
        say('BANQUE · ' + b.name + ' · ' + b.zones.length + ' ZONES');
        out.push(await add(b, meta));
      }
      if (out.length) return out;
      say('SOUNDBANK · aucun programme lisible · import simple');
    }
    for (const f of files.filter((x) => /\.sf2$/i.test(x.name))) {
      say('SOUNDFONT · ' + base(f.name)); const sf = parseSf2(await f.get());
      let pick = opt.onPreset ? await opt.onPreset(sf.presets, base(f.name)) : 0; if (pick == null) continue; if (!Array.isArray(pick)) pick = [pick];
      for (const k of pick) { const P = sf.presets.find((x) => x.k === k) || sf.presets[0]; if (!P) continue; const b = sf.build(P.k); if (b.zones.length) out.push(await add(Object.assign(b, { name: P.n }))); }
    }
    const sfz = files.filter((x) => /\.sfz$/i.test(x.name));
    for (const f of sfz) { say('SFZ · ' + base(f.name)); out.push(await add(await fromSfz(new TextDecoder().decode(await f.get()), f.name, files))); }
    if (!sfz.length) {
      const aud = files.filter((x) => AUD.test(x.name)).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
      if (aud.length) {
        const list = [];
        for (const f of aud) { say('LECTURE · ' + base(f.name) + ' (' + (list.length + 1) + ' / ' + aud.length + ')'); try { list.push(Object.assign(await decode(await f.get()), { name: f.name })); } catch (e) { console.warn('illisible', f.name, e); } }
        if (list.length) { const dir = aud[0].name.includes('/') ? aud[0].name.split('/').slice(-2, -1)[0] : ''; out.push(await add(fromFiles(list, opt.name || (list.length === 1 ? base(list[0].name) : dir || base(list[0].name) + ' +' + (list.length - 1))))); }
      }
    }
    if (!out.length) throw new Error('aucun son lisible dans ' + (files.length === 1 ? files[0].name : files.length + ' fichiers'));
    return out;
  }
  // kit → pistes 1–4 : on cherche dans les noms grosse caisse, tom, caisse claire, charleston
  const KITRX = [/kick|bd|bass ?drum|grosse|kik/i, /tom|perc|conga|bongo|low|rim/i, /snare|sd|clap|caisse|rim|snr/i, /hat|hh|cym|ride|shak|tamb|crash/i];
  function kitOrder(B) { const used = new Set(), r = []; for (let t = 0; t < 4; t++) { let k = B.zones.findIndex((z, j) => !used.has(j) && KITRX[t].test(z.n)); if (k < 0) k = B.zones.findIndex((z, j) => !used.has(j)); if (k < 0) k = t % B.zones.length; used.add(k); r.push(k); } return r; }
