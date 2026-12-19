/* TAMBOUR — PAD K16-N3 : CONTRÔLEUR USB (WebHID) ET MIROIR DU MOTIF. Licence : GPL-3.0.
 *
 * POURQUOI CE MODULE
 * Le K16-N3 (36AE:2475) a été remappé : ses 16 touches n'envoient plus de pavé
 * numérique (elles se confondaient avec le vrai clavier) mais des usages HID
 * « consumer » 0x0C10 à 0x0C1F, et ses 3 encodeurs 0x0C01 à 0x0C09. Windows ne
 * les traduit pas en touches : le navigateur ne peut les lire que par WebHID.
 * CE MODULE LES LIT DONC DIRECTEMENT et les donne à TAMBOUR comme un VRAI
 * CONTRÔLEUR, séparé du clavier (MIDI.inject → même chemin que le MIDI : LEARN,
 * affectations, appareil nommé dans RÉGLAGES › MIDI) :
 *   16 touches ............ notes 60 à 75 (canal 1)     → n'importe quelle cible, au LEARN
 *   encodeur 1 / 2 / 3 .... CC 33 / 34 / 35, relatif (1 = à droite, 127 = à gauche)
 *   appui des encodeurs ... notes 76 à 78
 * Le clavier physique garde son entrée « CLAVIER USB » (pavé numérique) : aucun
 * conflit possible, les deux appareils ont des ports différents.
 *
 * MIROIR (affichage seulement par défaut)
 * Quand l'interface « LEDS » du pad est autorisée, les 16 LED montrent les 16 pas
 * de la page courante (couleur de la piste, tête de lecture en blanc). Les gestes
 * intégrés du miroir (une touche allume un pas, encodeur 1 = piste, encodeur 2 =
 * page, appui = choix de piste) sont COUPÉS par défaut : le pad est un contrôleur.
 * RÉGLAGES › MANETTES › PAD K16-N3 les rallume si on le souhaite (ST.padMirror).
 *
 * Contraintes : Chrome / Edge / Brave sur PC (navigator.hid), et l'application
 * constructeur SDTech Options fermée (elle aussi ouvre le pad).
 * Licence : GPL-3.0 (voir CREDITS.md).
 */
const KEYPAD = (() => {
  'use strict';
  const HAS_HID = typeof navigator !== 'undefined' && !!navigator.hid;
  const VID = 0x36AE, PID = 0x2475;
  const FILTER_TOUCHES = { vendorId: VID, productId: PID, usagePage: 0x000C, usage: 0x0001 };   // SDMulti, 3 octets
  const FILTER_LEDS = { vendorId: VID, productId: PID, usagePage: 0xFF00, usage: 0x0002 };      // k16_n3, 65 octets
  const DEV = { key: 'keypad-k16n3', phys: 'keypad-k16n3', name: 'KEYPAD K16-N3', label: 'KEYPAD K16-N3', kind: 'keypad', jouer: false };
  const IDX16 = [0, 1, 2, 3, 7, 8, 9, 10, 14, 15, 16, 17, 21, 22, 23, 24];   // matrice réelle des 16 touches
  const PAL = ['#FF0000', '#FF7A00', '#FFE000', '#00E03C', '#00D8FF', '#0033FF', '#7B00FF', '#FF0080'];
  const RGB = PAL.map((h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]);
  const PAGES = 4, SEL = 48, BASE = 2;
  const HOLD = 520;   // durée d'une note si le pad n'envoie pas de relâchement (il le fait presque toujours)

  // ---------- code HID → geste MIDI ----------
  const MAP = new Map();
  for (let k = 0; k < 16; k++) MAP.set(0x0C10 + k, { t: 'note', note: 60 + k, n: k, lbl: 'TOUCHE ' + (k + 1) });
  [[0x0C03, 0x0C04, 0x0C05, 0, 33], [0x0C01, 0x0C02, 0x0C06, 1, 34], [0x0C07, 0x0C08, 0x0C09, 2, 35]].forEach(([g, d, p, i, cc]) => {
    MAP.set(g, { t: 'cc', cc, dir: -1, i, lbl: 'ENCODEUR ' + (i + 1) + ' ↺' });
    MAP.set(d, { t: 'cc', cc, dir: 1, i, lbl: 'ENCODEUR ' + (i + 1) + ' ↻' });
    MAP.set(p, { t: 'note', note: 76 + i, i, lbl: 'APPUI ENCODEUR ' + (i + 1) });
  });
  // ---------- état ----------
  let cons = null, vend = null;          // collections WebHID : touches (consumer) et LED (vendor)
  let running = false, busy = false, registered = false, timer = null;
  let page = 0, track = 0, view = 'pattern';
  const last = new Array(16).fill(-1);
  const held = new Map();                // note → minuterie de relâchement
  const pressedAt = new Map();           // note → instant du dernier rapport (distingue un appui répété d'un auto-repeat)
  const seen = new Set();                // touches déjà vues depuis la connexion
  const counts = new Array(16).fill(0);
  const journal = [];                    // derniers gestes, pour l'écran d'essai
  let rawCons = 0, rawVend = 0, rawLast = '', lastCons = -1e9;   // diagnostic : ce que le pad envoie vraiment
  let lastAt = 0;                // dernier geste du pad : entrees.js s'en sert pour ignorer un éventuel doublon clavier
  let btn = null;

  const post = (m) => { journal.push(stamp() + '  ' + m); if (journal.length > 18) journal.shift(); };
  const say = (m) => { post(m); try { if (typeof UI !== 'undefined' && UI.toast) UI.toast(m); } catch (e) { /* pas d'écran */ } };
  const stamp = () => new Date().toISOString().slice(11, 19);
  const hex = (c) => '0x' + c.toString(16).toUpperCase().padStart(4, '0');

  // ---------- WebHID : reconnaître les deux interfaces du pad ----------
  // Chrome expose normalement une HIDDevice par collection de premier niveau (SDMulti et k16_n3) ; si un
  // pilote les réunit dans une seule, on accepte la même HIDDevice pour les deux rôles.
  function kindsOf(d) {
    const out = [];
    for (const c of (d && d.collections) || []) {
      if (c.usagePage === 0xFF00 && c.usage === 0x0002 && !out.includes('vendor')) out.push('vendor');
      if (c.usagePage === 0x000C && c.usage === 0x0001 && !out.includes('consumer')) out.push('consumer');
    }
    return out;
  }
  function adopt(list) {
    for (const d of list || []) {
      const ks = kindsOf(d); if (!ks.length) continue;
      if (ks.includes('consumer') && !cons) cons = d;
      if (ks.includes('vendor') && !vend) vend = d;
      post('INTERFACE ' + ks.map((k) => k === 'consumer' ? 'TOUCHES' : 'LEDS').join(' + ') + ' TROUVÉE · ' + (d.productName || 'SANS NOM'));
    }
    status();
  }
  async function attach(d) {
    if (!d) return false;
    try { if (!d.opened) await d.open(); }
    catch (e) { say('PAD : OUVERTURE REFUSÉE (' + (e.message || e.name || e) + ') · FERMEZ SDTech Options'); return false; }
    if (!d._tbAttached) {
      d._tbAttached = true;
      d.addEventListener('inputreport', onReport);
      d.addEventListener('disconnect', () => { post('PAD DÉBRANCHÉ'); detach(d); });
    }
    return true;
  }
  function detach(d) {
    if (d) {
      try { d.removeEventListener('inputreport', onReport); } catch (e) { /* déjà parti */ }
      d._tbAttached = false;
      try { if (d.opened) d.close(); } catch (e) { /* déjà fermé */ }
      if (d === cons) cons = null;
      if (d === vend) vend = null;
      // l'interface des touches est partie : le contrôleur disparaît de la liste (il reviendra au rebranchement)
      if (!cons && registered && typeof MIDI !== 'undefined' && MIDI.removeVirtual) { MIDI.removeVirtual(DEV.key); registered = false; }
    }
    if (!cons && !vend) stop(); else status();
    updateBtn();
  }
  async function openAll() {
    let ok = false;
    if (cons && await attach(cons)) ok = true;
    if (vend && await attach(vend)) ok = true;
    return ok;
  }

  // ---------- le geste : une touche ou un encodeur ----------
  function decode(rid, d) {
    if (!d || !d.byteLength) return 0;
    const b = [];
    if (rid) b.push(rid);
    for (let i = 0; i < d.byteLength; i++) b.push(d.getUint8(i));
    // usage 16 bits, poids faible d'abord (03 LL HH, la forme relevée sur le pad)…
    for (let i = 0; i + 1 < b.length; i++) { const c = b[i] | (b[i + 1] << 8); if (MAP.has(c)) return c; }
    // … et poids fort d'abord, au cas où un firmware présenterait la page avant l'usage (0C 10)
    for (let i = 0; i + 1 < b.length; i++) { const c = b[i + 1] | (b[i] << 8); if (MAP.has(c)) return c; }
    return 0;
  }
  function onReport(e) {
    const now = performance.now();
    if (e.reportId === 0 && e.data.byteLength >= 32) return;   // réponse 65 octets du protocole LED : pas un geste
    // l'interface « touches » fait foi ; l'interface LED ne sert qu'en secours (certains firmwares y recopient les gestes)
    if (e.device === cons) { rawCons++; lastCons = now; }
    else if (e.device === vend) {
      rawVend++;
      if (cons && cons.opened && now - lastCons < 800) return;   // les gestes arrivent sur consumer : on évite le doublon
    } else return;
    const code = decode(e.reportId, e.data);
    rawLast = 'ID ' + e.reportId + ' · ' + hexBytes(e.data);
    if (!code) { releaseAll(); return; }
    handle(code);
  }
  function hexBytes(d) {
    const a = [];
    for (let i = 0; i < Math.min(6, d.byteLength); i++) a.push(d.getUint8(i).toString(16).toUpperCase().padStart(2, '0'));
    return a.join(' ') + (d.byteLength > 6 ? ' …' : '');
  }
  function register() {
    if (registered || typeof MIDI === 'undefined') return;
    registered = true;
    if (MIDI.virtual) MIDI.virtual(DEV);
  }
  function send(data, rel) {
    if (typeof MIDI === 'undefined' || !MIDI.inject) return;
    register();
    try { MIDI.inject(data, rel ? Object.assign({}, DEV, { rel }) : DEV); } catch (e) { /* moteur pas prêt */ }
  }
  function handle(code) {
    lastAt = performance.now();
    const M = MAP.get(code);
    if (!M) { post('CODE ' + hex(code) + ' NON AFFECTÉ'); return; }
    if (M.t === 'cc') {
      send([0xB0, M.cc, M.dir > 0 ? 1 : 127], 2);   // relatif 2 : 1 = un cran à droite, 127 = un cran à gauche
      post(M.lbl + ' · ' + hex(code));
      if (mirror()) { if (M.i === 1) page = (page + (PAGES + M.dir)) % PAGES; else if (M.i === 0) track = (track + M.dir + 8) % 8; }
      last.fill(-1);
      return;
    }
    // note : appui (le pad n'envoie pas toujours de « relâchement » pour ces usages, on relâche après HOLD)
    const n = M.note;
    const t = performance.now();
    const neuf = !held.has(n) || t - (pressedAt.get(n) || 0) > 60;   // < 60 ms = répétition du même appui, pas un second appui
    pressedAt.set(n, t);
    if (neuf) send([0x90, n, 100]);
    clearTimeout(held.get(n));
    held.set(n, setTimeout(() => release(n), HOLD));
    if (M.n !== undefined) {
      seen.add(M.n); counts[M.n]++;
      if (neuf) post('TOUCHE ' + (M.n + 1) + ' · ' + hex(code) + ' · NOTE ' + n);
      if (neuf && mirror()) toggleStep(M.n);
    } else {
      if (neuf && mirror()) view = view === 'pattern' ? 'select' : 'pattern';
      if (neuf) post(M.lbl + ' · ' + hex(code) + ' · NOTE ' + n);
    }
    if (mirror()) last.fill(-1);
  }
  function release(n) {
    const t = held.get(n); if (!t) return;
    clearTimeout(t); held.delete(n); pressedAt.delete(n);
    send([0x80, n, 0]);
  }
  function releaseAll() { for (const n of [...held.keys()]) release(n); }
  const mirror = () => !!ST.padMirror && !ST.learnMode && !(typeof MIDI !== 'undefined' && MIDI.learning);

  // ---------- le miroir : les LED suivent le motif ----------
  function pattern() {
    try {
      if (typeof TB === 'undefined' || !TB.S) return null;
      if (!ST.padMirror) track = ((typeof ST !== 'undefined' ? ST.sel : track) | 0) % 8;   // en miroir, l'encodeur 1 choisit la piste
      return TB.S.pat.t[track];
    } catch (e) { return null; }
  }
  const buf = () => new Uint8Array(64);
  let chain = Promise.resolve();
  function raw(bytes) {
    if (!vend || !vend.opened) return;
    const b = buf(); b.set(bytes.slice(0, 64));
    chain = chain.then(() => vend.sendReport(0, b)).catch(() => {});
  }
  function setMode(m) { raw([6, 11, 11, 0, 0, 1, 0, m, 4, 0, 1, 0, 0, 0, 0, 0]); }
  function setKey(n, r, g, b) {
    const off = 3 * IDX16[n];
    raw([6, 20, 3, off & 255, (off >> 8) & 255, 0, 0, 0, r & 255, g & 255, b & 255]);
  }
  function toggleStep(k) {
    try {
      const T = pattern(); if (!T || !T.s || !T.s[page * 16 + k]) return;
      const step = T.s[page * 16 + k];
      step.on = step.on ? 0 : 1;
      if (!step.on) step.acc = 0;
      if (typeof TB.commit === 'function') TB.commit();
      if (typeof TB.save === 'function') TB.save();
      if (typeof TB.hit === 'function') TB.hit(track, 0.9);
      last.fill(-1);
    } catch (e) { /* moteur pas prêt */ }
  }
  function frame() {
    updateBtn();
    if (!vend || !vend.opened) return;
    const T = pattern();
    if (!T || !T.s) return;
    const c = RGB[((track % 8) + 8) % 8];
    let pos = -1;
    try { pos = (typeof TB !== 'undefined' && TB.playing) ? (ST.pos[track] | 0) : -1; } catch (e) { pos = -1; }
    const len = Math.max(1, T.len | 0);
    for (let i = 0; i < 16; i++) {
      const step = page * 16 + i;
      let r, g, b;
      if (view === 'select') {
        r = Math.round(c[0] * SEL / 255); g = Math.round(c[1] * SEL / 255); b = Math.round(c[2] * SEL / 255);
      } else if (step === pos) { r = g = b = 255; }
      else if (step < len && T.s[step] && T.s[step].on) { r = c[0]; g = c[1]; b = c[2]; }
      else { r = Math.round(c[0] * BASE / 255); g = Math.round(c[1] * BASE / 255); b = Math.round(c[2] * BASE / 255); }
      const q = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
      if (q === last[i]) continue;
      last[i] = q;
      setKey(i, r, g, b);
    }
  }

  // ---------- connexion ----------
  async function connect() {
    if (!HAS_HID) { say('WEBHID INDISPONIBLE : OUVRIR TAMBOUR DANS CHROME, EDGE OU BRAVE SUR PC (PAS SUR iPAD)'); status(); return false; }
    if (busy) return false;
    busy = true;
    try {
      adopt(await navigator.hid.getDevices());
      if (!cons) {
        let l = [];
        try { l = await navigator.hid.requestDevice({ filters: [FILTER_TOUCHES] }); }
        catch (e) { if (e && e.name === 'NotFoundError') { post('CHOIX ANNULÉ'); } else { say('CHOIX IMPOSSIBLE : ' + (e.message || e.name || e)); } }
        adopt(l || []);
      }
      if (!cons && !vend) { say('AUCUN PAD AUTORISÉ · BRANCHEZ LE K16-N3 EN USB, FERMEZ SDTech Options, PUIS CHOISISSEZ « SDMulti »'); status(); return false; }
      await openAll();
      if (!cons) say('PAD : TOUCHES NON AUTORISÉES (SEULES LES LEDS SONT ACCESSIBLES) · RECONNECTEZ ET CHOISISSEZ « SDMulti »');
      start();
      return !!cons;
    } catch (e) {
      say('PAD IMPOSSIBLE : ' + (e.message || e.name || e));
      return false;
    } finally { busy = false; status(); }
  }
  // secours : Chrome peut ne pas proposer l'interface « consumer » dans le filtre ; on demande alors TOUTES les
  // interfaces du pad (l'utilisateur choisit celle qui s'appelle SDMulti) et on les classe nous-mêmes.
  async function connectAny() {
    if (!HAS_HID) { say('WEBHID INDISPONIBLE ICI (PC SEULEMENT)'); status(); return false; }
    if (busy) return false;
    busy = true;
    try {
      adopt(await navigator.hid.getDevices());
      let l = [];
      try { l = await navigator.hid.requestDevice({ filters: [{ vendorId: VID, productId: PID }] }); }
      catch (e) { say('CHOIX IMPOSSIBLE : ' + (e.message || e.name || e)); }
      adopt(l || []);
      if (!cons && !vend) { say('AUCUN PAD CHOISI'); status(); return false; }
      await openAll();
      start();
      return !!cons;
    } catch (e) {
      say('PAD IMPOSSIBLE : ' + (e.message || e.name || e));
      return false;
    } finally { busy = false; status(); }
  }
  async function askLeds() {
    if (!HAS_HID) { say('WEBHID INDISPONIBLE ICI (PC SEULEMENT)'); status(); return false; }
    if (busy) return false;
    busy = true;
    try {
      adopt(await navigator.hid.getDevices());
      if (!vend) {
        let l = [];
        try { l = await navigator.hid.requestDevice({ filters: [FILTER_LEDS] }); }
        catch (e) { if (e && e.name === 'NotFoundError') post('CHOIX ANNULÉ'); else say('CHOIX IMPOSSIBLE : ' + (e.message || e.name || e)); }
        adopt(l || []);
      }
      await openAll();
      if (vend) { setMode(12); start(); post('LEDS DU PAD AUTORISÉES'); }
      else say('LEDS NON AUTORISÉES · CHOISISSEZ « k16_n3 » DANS LA LISTE');
      return !!vend;
    } catch (e) {
      say('LEDS IMPOSSIBLES : ' + (e.message || e.name || e));
      return false;
    } finally { busy = false; status(); }
  }
  function start() {
    if (!cons && !vend) return;
    if (!running) {
      running = true;
      if (cons && cons.opened) register();
      if (timer) clearInterval(timer);
      timer = setInterval(frame, 45);
    }
    if (vend) { setMode(12); last.fill(-1); }
    updateBtn(); status();
    if (typeof CTRL !== 'undefined' && CTRL.saveSoon) CTRL.saveSoon();
  }
  function stop() {
    if (timer) { clearInterval(timer); timer = null; }
    running = false;
    releaseAll();
    seen.clear(); counts.fill(0); last.fill(-1); pressedAt.clear(); rawCons = 0; rawVend = 0; rawLast = ''; lastCons = -1e9;
    for (const d of [cons, vend]) {
      if (!d) continue;
      try { d.removeEventListener('inputreport', onReport); } catch (e) { /* rien */ }
      d._tbAttached = false;
      try { if (d.opened) d.close(); } catch (e) { /* rien */ }
    }
    cons = vend = null;
    if (registered && typeof MIDI !== 'undefined' && MIDI.removeVirtual) MIDI.removeVirtual(DEV.key);
    registered = false;
    updateBtn(); status();
  }
  function status() {
    const T = cons ? (cons.opened ? 'OUVERTE' : 'AUTORISÉE') : 'ABSENTE';
    const L = vend ? (vend.opened ? 'OUVERTE' : 'AUTORISÉE') : 'ABSENTE';
    return 'TOUCHES (SDMulti) : ' + T + ' · LEDS (k16_n3) : ' + L;
  }

  // ---------- bouton PAD (en bas à droite, sur PC) ----------
  function updateBtn() {
    if (!btn) return;
    const on = !!(cons || vend);
    const txt = on ? (cons ? 'PAD ●' : 'PAD ◐') : (HAS_HID ? 'PAD' : 'PAD ✕');
    const t = txt + (on && vend ? '  P' + (page + 1) + ' T' + (track + 1) : '');
    if (btn.textContent !== t) btn.textContent = t;
    btn.style.background = on ? (cons ? '#1d5c3a' : '#5c4a1d') : '#2a1f14';
    btn.title = !HAS_HID ? 'WebHID indisponible : ouvrir TAMBOUR dans Chrome, Edge ou Brave sur PC'
      : cons ? 'PAD K16-N3 connecté · cliquer pour déconnecter'
        : vend ? 'LEDs seules autorisées · cliquer pour autoriser les TOUCHES (interface SDMulti)'
          : 'Connecter le PAD K16-N3 comme contrôleur (WebHID, Chrome/Edge/Brave sur PC)';
  }
  function mount() {
    if (document.getElementById('pad-mirror-btn')) return;
    btn = document.createElement('button');
    btn.id = 'pad-mirror-btn';
    btn.type = 'button';
    btn.style.cssText = 'position:fixed;right:10px;bottom:10px;z-index:99999;font:700 11px "Share Tech Mono",monospace;' +
      'letter-spacing:.06em;padding:7px 11px;border-radius:4px;border:1px solid #6b4f2d;background:#2a1f14;color:#ffd89b;' +
      'box-shadow:0 2px 6px rgba(0,0,0,.5);cursor:pointer;';
    btn.addEventListener('click', () => { if (cons) stop(); else connect(); });
    document.body.append(btn);
    updateBtn();
  }

  // ---------- reprise silencieuse au chargement (autorisation déjà donnée) ----------
  async function auto() {
    if (!HAS_HID) return;
    try { adopt(await navigator.hid.getDevices()); } catch (e) { return; }
    if (!cons && !vend) return;
    if (await openAll()) start();
  }

  // ---------- écran d'essai (RÉGLAGES › MANETTES) ----------
  function panel(K) {
    const { h, seg } = UI;
    const etat = h('pre', { class: 'dev-res' }, '');
    const gestes = h('pre', { class: 'dev-res' }, '');
    const chips = [];
    const vues = h('div', { class: 'pad-test' });
    for (let k = 0; k < 16; k++) { const c = h('span', { class: 'pad-c' }, String(k + 1)); chips.push(c); vues.append(c); }
    const bConn = h('button', { class: 'rbtn' }, 'CONNECTER LE PAD');
    UI.press(bConn, { tap: () => { connect(); } });
    const bLeds = h('button', { class: 'rbtn' }, 'LEDS');
    UI.press(bLeds, { tap: () => { askLeds(); } });
    const bAny = h('button', { class: 'rbtn x' }, 'AUTRE INTERFACE…');
    UI.press(bAny, { tap: () => { connectAny(); } });
    const bOff = h('button', { class: 'rbtn x' }, '✕');
    UI.press(bOff, { tap: () => { stop(); } });
    let tick = 0;
    K.live(() => {
      const now = performance.now(); if (now - tick < 150) return; tick = now;
      const t = (HAS_HID ? 'WEBHID DISPONIBLE' : 'WEBHID INDISPONIBLE (OUVREZ L’APP DANS CHROME, EDGE OU BRAVE SUR PC)')
        + '\n' + status() + '\nTOUCHES REÇUES DEPUIS LA CONNEXION : ' + seen.size + ' / 16'
        + '\nRAPPORTS : SDMulti ' + rawCons + ' · k16_n3 ' + rawVend + (rawLast ? ' · DERNIER : ' + rawLast : '')
        + (registered ? '\nCONTRÔLEUR DÉCLARÉ DANS RÉGLAGES › MIDI SOUS « KEYPAD K16-N3 »' : '');
      if (etat.textContent !== t) etat.textContent = t;
      const lc = cons ? 'RECONNECTER' : 'CONNECTER LE PAD';
      if (bConn.textContent !== lc) bConn.textContent = lc;
      const ll = vend ? 'LEDS ✓' : 'LEDS';
      if (bLeds.textContent !== ll) bLeds.textContent = ll;
      for (let k = 0; k < 16; k++) chips[k].classList.toggle('on', seen.has(k));
      const g = journal.slice(-8).reverse().join('\n') || 'APPUYEZ SUR UNE TOUCHE, TOURNEZ UN ENCODEUR…';
      if (gestes.textContent !== g) gestes.textContent = g;
    });
    return [
      h('p', { class: 'rpara' }, 'LE PAD K16-N3 EST UN CONTRÔLEUR À PART, PAS UN CLAVIER : SES TOUCHES SONT LUES PAR WEBHID (ELLES N’ENVOIENT PLUS DE PAVÉ NUMÉRIQUE). CONNECTEZ-LE ICI UNE FOIS, PUIS APPRENEZ N’IMPORTE QUEL RÉGLAGE AVEC LE MODE APPRENTISSAGE (LEARN) : LES 16 TOUCHES ARRIVENT COMME LES NOTES 60 À 75, LES ENCODEURS COMME CC 33 À 35. LE CLAVIER PHYSIQUE GARDE SON ENTRÉE « CLAVIER USB » SANS CONFLIT.'),
      K.line('PAD K16-N3', bConn, bLeds, bAny, bOff, h('span', { class: 'rnote' }, 'AUTORISEZ D’ABORD LES TOUCHES (SDMulti), PUIS LES LEDS SI VOUS VOULEZ LE MIROIR DU MOTIF · NE PAS OUVRIR SDTech Options EN MÊME TEMPS')),
      K.line('ÉTAT', etat),
      K.line('LES 16 TOUCHES', vues, h('span', { class: 'rnote' }, 'APPUYEZ SUR CHACUNE : ELLE DOIT S’ALLUMER ICI (C’EST LE TEST DE CONNEXION)')),
      K.line('DERNIERS GESTES', gestes),
      K.line('GESTES DU MIROIR', seg(['NON (CONTRÔLEUR)', 'OUI (MOTIF)'], ST.padMirror ? 1 : 0, (v) => { ST.padMirror = !!v; CTRL.saveSoon(); }), h('span', { class: 'rnote' }, 'NON : LES TOUCHES NE FONT QUE CE QUE LE LEARN LEUR DEMANDE · OUI : UNE TOUCHE ALLUME LE PAS, ENCODEUR 1 = PISTE, ENCODEUR 2 = PAGE, APPUI = CHOIX DE PISTE')),
      K.line('MIROIR DES LEDS', h('span', { class: 'rnote' }, vend ? 'ACTIF : LES 16 LED SUIVENT LES 16 PAS DE LA PAGE' : 'AUTORISEZ LES LEDS POUR QUE LE PAD AFFICHE LE MOTIF')),
      K.line('APPRENDRE', K.btn('ARMER LE LEARN', () => { ST.learnMode = true; UI.toast('LEARN : TOUCHEZ UN RÉGLAGE À L’ÉCRAN, PUIS UNE TOUCHE DU PAD'); }), h('span', { class: 'rnote' }, 'OU TOUCHEZ « LEARN » SOUS LES ONGLETS : LE PAD EST ALORS UN CONTRÔLEUR COMME UN AUTRE'))
    ];
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
  else mount();
  setTimeout(auto, 1500);

  window.PADMIRROR = { start: connect, stop, get page() { return page; }, get track() { return track; }, get view() { return view; }, setPage(p) { page = ((p % PAGES) + PAGES) % PAGES; last.fill(-1); }, palette: PAL, _frame: frame, _debug: () => ({ page, track, view, last: last.slice() }) };   // ancien nom, gardé
  return {
    connect, connectAny, disconnect: stop, askLeds, panel, decode,
    get connected() { return !!(cons || vend); }, get touches() { return !!cons; }, get leds() { return !!vend; },
    get status() { return status(); }, get seen() { return [...seen].sort((a, b) => a - b); }, get counts() { return counts.slice(); }, get journal() { return journal.slice(); },
    get lastAt() { return lastAt; },
    get page() { return page; }, get track() { return track; }, get view() { return view; },
    DEV
  };
})();
window.KEYPAD = KEYPAD;   // [PAD K16-N3] entrees.js lit window.KEYPAD (protection contre un doublon clavier)
