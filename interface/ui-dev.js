/* TAMBOUR·5 — interface : OUTILS DÉVELOPPEUR (RÉGLAGES › DÉVELOPPEUR). Tests de stabilité du moteur audio sur l'iPad,
 * journal, rapport à envoyer. Les tests mesurent seulement ; le seul réglage qui change le son est le plafond de
 * polyphonie par piste (POLYPHONIE MAX / PISTE), désactivé par AUTO.
 *   SONDE    un petit processeur du fil audio (tb-sonde) chronomètre chaque paquet de blocs : charge et paquets en retard.
 *   JOURNAL  erreurs, états du son, passages en arrière-plan, retards vus par la sonde ; gardé dans l'appareil (1 500 lignes).
 *   TESTS    appareil, banc d'essai hors ligne, processeurs, 30 s de lecture sans toucher, 30 s en touchant, montée en charge.
 *   RAPPORT  enregistré tout seul dans Fichiers › TAMBOUR › TESTS (app iPad), partagé, copié, ou téléchargé (PC).
 * Licence : GPL-3.0 (voir CREDITS.md).
 */
const DEV = (() => {
  'use strict';
  const JK = 'tambour5.dev.journal', SK = 'tambour5.dev.surveille', MAXJ = 1500;
  const NP = () => window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.TambourNatif;
  const FS = () => window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.Filesystem;
  const pct = (x) => (x == null || x < 0 ? null : Math.round(x * 100));
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const surv = () => { try { return STORE.lireTexte(SK) === 'oui'; } catch (e) { return false; } };
  // [8 GRAPH PETITS ÉCRANS] ON par défaut. OFF = les 8 tranches ne tracent plus leur mini-onde en temps réel
  // (TB.scope n'est plus appelé) ; le reste du petit écran demeure. Choix gardé sur cet appareil, hors projet.
  const GPK = 'tambour5.dev.petitsGraphs';
  let gpOn = true;
  try { gpOn = STORE.lireTexte(GPK) !== 'non'; } catch (e) { gpOn = true; }
  const petitsGraphs = () => gpOn;
  function setPetitsGraphs(on) {
    gpOn = !!on;
    try { STORE.ecrireTexte(GPK, gpOn ? 'oui' : 'non'); } catch (e) { /* rien */ }
    note('app', '8 graph petits écrans ' + (gpOn ? 'ON' : 'OFF'));
  }

  // ---------- journal ----------
  let J = [];
  try { J = JSON.parse(STORE.lireTexte(JK) || '[]'); if (!Array.isArray(J)) J = []; } catch (e) { J = []; }
  let jT = 0;
  const saveJ = () => { try { STORE.ecrireTexte(JK, JSON.stringify(J)); } catch (e) { /* stockage plein */ } };
  function note(type, msg, data) {
    const e = { t: new Date().toISOString(), type, msg: String(msg == null ? '' : msg).slice(0, 300) };
    if (data !== undefined) e.d = data;
    J.push(e); if (J.length > MAXJ) J.splice(0, J.length - MAXJ);
    if (!jT) jT = setTimeout(() => { jT = 0; saveJ(); }, 1500);
  }
  window.addEventListener('error', (e) => note('erreur', (e.message || 'erreur') + (e.filename ? ' · ' + String(e.filename).split('/').pop() + ':' + e.lineno : '')));
  window.addEventListener('unhandledrejection', (e) => note('erreur', 'promesse : ' + ((e.reason && (e.reason.message || e.reason)) || '?')));
  document.addEventListener('visibilitychange', () => note('app', document.hidden ? 'en arrière-plan' : 'au premier plan', { ms: Math.round(performance.now()) }));
  // [SUSPECTS] chaque changement d'état de l'app est daté à la milliseconde (performance.now) : à comparer aux « retard »
  // de la sonde pour voir si un trou audio tombe juste après un blur, un passage en arrière-plan ou un retour.
  for (const ev of ['blur', 'focus', 'pagehide', 'pageshow']) window.addEventListener(ev, () => note('app', 'fenêtre : ' + ev, { ms: Math.round(performance.now()) }));
  note('app', 'lancement');

  // ---------- SUSPECTS DES CRAQUEMENTS : interrupteurs ----------
  // Principe : chaque suspect est un morceau de code de l'app qui agit sur le son quand on quitte l'app, qu'on y revient ou
  // qu'on touche l'écran. L'interrupteur NEUTRALISE ce morceau (le code ne s'exécute plus) ; on rejoue le geste qui craque et on
  // écoute. Une seule neutralisation à la fois : si les craquements disparaissent, le coupable est trouvé.
  // « coupe(id) » est lu par ui-base.js au moment de l'événement ; le choix est gardé d'un lancement à l'autre et noté au rapport.
  const SUSPECTS = [
    { id: 'allOffBlur', nom: 'NOTES RELÂCHÉES AU BLUR', aide: 'AU DÉBUT DU GESTE (L’APP DEVIENT INACTIVE), L’APP RELÂCHE TOUTES LES NOTES DES SYNTHÉS (FONDU COURT DE 15 ms). COUPÉ = LES NOTES CONTINUENT DE SONNER. SUSPECT N° 1.' },
    { id: 'allOffCache', nom: 'NOTES RELÂCHÉES EN ARRIÈRE-PLAN', aide: 'MÊME RELÂCHEMENT COURT, CETTE FOIS QUAND LA PAGE EST VRAIMENT CACHÉE. À TESTER AVEC LE PRÉCÉDENT.' },
    { id: 'sauveCache', nom: 'SAUVEGARDE EN ARRIÈRE-PLAN', aide: 'LE PROJET EST SÉRIALISÉ ET ÉCRIT D’UN BLOC SUR LE FIL PRINCIPAL AU PASSAGE EN ARRIÈRE-PLAN (RIEN N’EST ÉCRIT S’IL N’A PAS CHANGÉ). SA DURÉE EST NOTÉE AU JOURNAL (TYPE APP). COUPÉ = RIEN N’EST SAUVÉ À CE MOMENT-LÀ.' },
    { id: 'sessionToucher', nom: 'SESSION AUDIO AU TOUCHER', aide: 'QUAND LE MOTEUR EST SUSPENDU, LE TOUCHER REDEMANDE À iOS DE RÉAFFIRMER LA SESSION AUDIO (PONT NATIF). COUPÉ = LE TOUCHER NE REDEMANDE PLUS LA SESSION.' },
    { id: 'retourVisible', nom: 'RÉGLAGES AUDIO AU RETOUR', aide: 'AU RETOUR AU PREMIER PLAN : SESSION, TAMPON (SI LE MOTEUR NE TOURNE PAS) ET FILET DJ SONT REDEMANDÉS APRÈS 0,6 s.' },
    { id: 'etatMoteur', nom: 'RÉGLAGES AUDIO À LA REPRISE DU MOTEUR', aide: 'QUAND LE MOTEUR AUDIO REPASSE EN MARCHE (APRÈS UNE INTERRUPTION), SESSION ET TAMPON SONT REDEMANDÉS.' },
    { id: 'tamponNatif', nom: 'DEMANDE DE TAMPON À iOS', aide: 'COUPÉ = L’APP NE DEMANDE PLUS DE TAILLE DE TAMPON ET LE MODULE NATIF NE LA REDEMANDE PLUS APRÈS CHAQUE CHANGEMENT DE SORTIE OU INTERRUPTION : iOS DÉCIDE SEUL. LA DEMANDE EST UNE SIMPLE PRÉFÉRENCE : LA SESSION AUDIO DE WEBKIT N’EST JAMAIS DÉSACTIVÉE. RELANCER L’APP POUR UN TEST PROPRE.' }
  ];
  const SWK = 'tambour5.dev.suspects';
  let SW = {};
  try { const r = STORE.lireJson(SWK, {}); if (r && typeof r === 'object' && !Array.isArray(r)) SW = r; } catch (e) { SW = {}; }
  const coupe = (id) => SW[id] === true;
  function coupes() { return SUSPECTS.filter((s) => SW[s.id] === true).map((s) => s.id); }
  function setCoupe(id, on) {
    if (!SUSPECTS.some((s) => s.id === id)) return;
    if (on) SW[id] = true; else delete SW[id];
    try { STORE.ecrireJson(SWK, SW); } catch (e) { /* rien */ }
    note('suspect', id + (on ? ' NEUTRALISÉ' : ' remis en service'), { neutralises: coupes() });
    // le tampon se règle côté natif : on le relâche tout de suite (wantedBuffer = 0 : plus aucune redemande)
    if (id === 'tamponNatif' && on) { try { const n = NP(); if (n && n.audioBuffer) n.audioBuffer({ ms: 0, force: false }).catch(() => {}); } catch (e) { /* rien */ } }
  }
  // le moteur démarre après le premier toucher : on le guette pour noter ses changements d'état (suspendu, interrompu par iOS…)
  let ctxSeen = null;
  setInterval(() => {
    const c = typeof TB !== 'undefined' && TB.ctx;
    if (!c || c === ctxSeen || (typeof OfflineAudioContext !== 'undefined' && c instanceof OfflineAudioContext)) return;   // les rendus hors ligne (export, banc d'essai) ne comptent pas
    ctxSeen = c;
    note('son', 'moteur démarré', { frequence: c.sampleRate, latenceBaseMs: c.baseLatency ? +(c.baseLatency * 1000).toFixed(1) : null });
    c.addEventListener('statechange', () => note('son', 'état : ' + c.state));
    if (surv()) sonde.start();
  }, 2000);

  // ---------- sonde du fil audio ----------
  const sonde = (() => {
    let node = null, sink = null, last = null; const subs = new Set();
    function start() {
      const c = typeof TB !== 'undefined' && TB.ctx; if (!c || node) return !!node;
      try {
        node = new AudioWorkletNode(c, 'tb-sonde', { numberOfInputs: 0, numberOfOutputs: 1, outputChannelCount: [1] });
        sink = c.createGain(); sink.gain.value = 0; node.connect(sink); sink.connect(c.destination);
        // journal : un bilan toutes les 10 s (au lieu d'une ligne par seconde) ; le seuil utile est un trou
        // de plus de 6 ms ou un paquet trop long — les écarts de 2-3 ms sont le bruit de fond du scheduler iOS
        let acc = null;
        const budgetMs = () => (typeof TB !== 'undefined' && TB.ctx ? 128000 / TB.ctx.sampleRate : 2.9);
        node.port.onmessage = (e) => {
          const m = e.data; if (!m || m.y !== 'st') return; last = m;
          if (surv()) {
            if (!acc) acc = { gp: 0, gm: 0, l100: 0, n: 0 };
            acc.n++; acc.gp += m.gp; acc.l100 += m.l100; if (m.gm > acc.gm) acc.gm = m.gm;
            if (acc.n >= 10) {
              if (acc.gp || acc.l100) note('retard', 'trous ' + acc.gp + ' en 10 s · écart max ' + (acc.gm * budgetMs()).toFixed(1) + ' ms' + (acc.l100 ? ' · paquets trop longs : ' + acc.l100 : ''), { ecartMs: +(acc.gm * budgetMs()).toFixed(1), trous: acc.gp, paquetsTropLongs: acc.l100 });
              acc = null;
            }
          }
          subs.forEach((f) => f(m));
        };
        return true;
      } catch (e) { note('erreur', 'sonde : ' + e.message); node = null; return false; }
    }
    function stop() { if (!node) return; try { node.disconnect(); sink.disconnect(); } catch (e) { /* rien */ } node = null; sink = null; last = null; }
    return { start, stop, on: (f) => { subs.add(f); return () => subs.delete(f); }, get last() { return last; }, get running() { return !!node; } };
  })();

  // ---------- appareil et réglages ----------
  async function appareil() {
    const c = TB.ctx, ua = navigator.userAgent, m = ua.match(/OS (\d+)[_.](\d+)(?:[_.](\d+))?/);
    const A = { systemeUA: m ? m.slice(1).filter(Boolean).join('.') : '', ecran: screen.width + '×' + screen.height + ' @' + (window.devicePixelRatio || 1),
      fenetre: window.innerWidth + '×' + window.innerHeight, orientation: window.innerHeight > window.innerWidth ? 'portrait' : 'paysage',
      coeursJS: navigator.hardwareConcurrency || 0, appNative: !!NP(), frequence: c ? c.sampleRate : 0,
      latenceBaseMs: c && c.baseLatency ? +(c.baseLatency * 1000).toFixed(1) : null, latenceSortieMs: c && c.outputLatency ? +(c.outputLatency * 1000).toFixed(1) : null,
      cacheTampons: TB.cache ? TB.cache.tampons : null, cacheOctets: TB.cache ? TB.cache.octets : null, cacheMaxOctets: TB.cache ? TB.cache.maxOctets : null, ua };
    const N = NP();
    if (N && N.devInfo) { try { Object.assign(A, await N.devInfo()); } catch (e) { A.natifErreur = (e && e.message) || String(e); } }
    return A;
  }
  function reglages() {
    const g = (f) => { try { return f(); } catch (e) { return null; } };
    return { latence: g(() => TB.latency.get()), qualite: g(() => ['basse', 'moyenne', 'haute'][TB.qualite.idx()]), moduleDJ: g(() => TB.dj.on),
      role: g(() => STORE.lireTexte('tambour5.role') || 'rythme'), pistesActives: g(() => TB.pistes.actives.slice()), moteurs: g(() => ETAT.kit.v.map((v) => v.type)),
      bpm: g(() => TB.S.bpm), demasquage: g(() => TB.dmq.get()), telecommande: g(() => !!(typeof NET !== 'undefined' && NET.remote)),
      orientation: window.innerHeight > window.innerWidth ? 'portrait' : 'paysage', fenetre: window.innerWidth + '×' + window.innerHeight,
      mode4pistes: !!(typeof QUATRE !== 'undefined' && QUATRE.actif()),
      courbeFaders: g(() => TB.S.fcurve == null ? 0 : TB.S.fcurve),
      polyMax: g(() => Array.from({ length: 8 }, (_, i) => TB.maxPoly.get(i))),
      surcouches: document.documentElement.classList.contains('sans-deco') ? 'non' : 'oui',
      petitsGraphs: petitsGraphs() ? 'oui' : 'non',
      suspectsNeutralises: coupes(),
      skin: (Array.from(document.documentElement.classList).filter((x) => /^sk-/.test(x)).join(',') || 'photo') };
  }

  // ---------- tests ----------
  // banc d'essai : le motif rendu hors ligne (comme l'export WAV) ; « × temps réel » = combien de fois plus vite que la lecture
  async function banc(say) {
    if (TB.playing) TB.stop();
    const tm = async (o) => { let best = 1e9; for (let k = 0; k < 2; k++) { const t0 = performance.now(); await TB.render(8, o); best = Math.min(best, performance.now() - t0); } return best / 1000; };
    say('BANC D’ESSAI : LE MOTIF RENDU HORS LIGNE…'); const p = await tm({ pattern: true });
    say('BANC D’ESSAI : LE GRAPHE AU REPOS…'); const r = await tm({});
    return { motifXTempsReel: +(8 / p).toFixed(2), motifChargeEstimee: pct(p / 8), reposXTempsReel: +(8 / r).toFixed(2), reposChargeEstimee: pct(r / 8) };
  }
  // processeurs : le code exact du fil audio, chronométré ici (fil de l'interface, même moteur JavaScript que le fil audio)
  function processeurs(say) {
    say('PROCESSEURS : CHRONOMÉTRAGE (L’ÉCRAN PEUT SE FIGER 2 OU 3 SECONDES)…');
    const raw = '(' + TB_SYNTH_WORKLET.toString() + ')(' + (typeof TB_INSTRUMENTS_DSP == 'function' ? 'Object.assign(' + (typeof TB_MODULES_DSP == 'function' ? TB_MODULES_DSP() : '{}') + ',' + TB_INSTRUMENTS_DSP() + ')' : (typeof TB_MODULES_DSP == 'function' ? TB_MODULES_DSP() : 'null')) + ');';
    if (/\.current(Time|Frame)\b/.test(raw)) return [{ nom: 'processeurs', erreur: 'code non mesurable ici' }];
    const SRb = TB.ctx ? TB.ctx.sampleRate : 48000, N = 128, Q = 1200, T = { t: 0, f: 0 }, P = {};
    class AWP { constructor() { this.port = { postMessage() { /* rien */ }, onmessage: null }; } }
    try { new Function('sampleRate', 'AudioWorkletProcessor', 'registerProcessor', '__T', raw.replace(/\bcurrentTime\b/g, '__T.t').replace(/\bcurrentFrame\b/g, '__T.f'))(SRb, AWP, (n, c) => { P[n] = c; }, T); }
    catch (e) { return [{ nom: 'processeurs', erreur: e.message }]; }
    const IN = [new Float32Array(N), new Float32Array(N)]; for (const a of IN) for (let i = 0; i < N; i++) a[i] = (Math.random() * 2 - 1) * 0.3;
    const send = (nd, m) => { if (nd.port.onmessage) nd.port.onmessage({ data: m }); };
    const prm = (o) => { const r = {}; for (const k in o) r[k] = new Float32Array([o[k]]); return r; };
    const run = (nom, nd, withIn, params) => {
      const outs = [[new Float32Array(N), new Float32Array(N)]], ins = withIn ? [IN] : [[]], pp = params || {};
      T.t = 0; T.f = 0;
      for (let q = 0; q < 150; q++) { outs[0][0].fill(0); outs[0][1].fill(0); nd.process(ins, outs, pp); T.t += N / SRb; T.f += N; }
      const t0 = performance.now();
      for (let q = 0; q < Q; q++) { outs[0][0].fill(0); outs[0][1].fill(0); nd.process(ins, outs, pp); T.t += N / SRb; T.f += N; }
      const ms = (performance.now() - t0) / Q;
      return { nom, usParBloc: +(ms * 1000).toFixed(1), partDuBloc: +(100 * ms / (N / SRb * 1000)).toFixed(2) };
    };
    const S = TB.S, L = [], add = (nom, f) => { try { L.push(f(nom)); } catch (e) { L.push({ nom, erreur: e.message }); } };
    for (let i = 0; i < ETAT.kit.v.length; i++) {
      const kv = ETAT.kit.v[i]; if (kv.type === 'drum') continue;
      for (const nn of [1, 4]) add('T' + (i + 1) + ' ' + kv.type + ' · ' + nn + (nn > 1 ? ' notes' : ' note'), (nom) => {
        const nd = new P['tb-synth']({ processorOptions: { kind: kv.type, params: JSON.parse(JSON.stringify(kv.p)) } });
        [60, 64, 67, 71].slice(0, nn).forEach((n) => send(nd, { y: 'on', n, v: 0.9, t: 0 }));
        return run(nom, nd, false);
      });
    }
    const dyn = prm({ threshold: -20, knee: 8, ratio: 4, attack: 0.01, release: 0.2 });
    add('effets de piste T1', (nom) => run(nom, new P['tb-ins']({ processorOptions: { p: JSON.parse(JSON.stringify(ETAT.kit.v[0].fx || TB.FXDEF)), bpm: S.bpm, t0: 0 } }), true));
    add('compresseur', (nom) => run(nom, new P['tb-dyn']({ processorOptions: {} }), true, dyn));
    add('limiteur', (nom) => run(nom, new P['tb-dyn']({ processorOptions: { clip: true } }), true, dyn));
    add('effets de jeu éteints', (nom) => run(nom, new P['tb-pfx']({ processorOptions: { bpm: S.bpm } }), true));
    add('effets de jeu, 4 allumés', (nom) => run(nom, new P['tb-pfx']({ processorOptions: { bpm: S.bpm, on: [1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] } }), true));
    add('mastering', (nom) => run(nom, new P['tb-mst']({ processorOptions: {} }), true));
    return L;
  }
  // lecture du motif en cours pendant `sec` secondes : sonde, horloge de l'interface (minuteur de 25 ms comme le séquenceur), notes en retard
  async function lecture(sec, say, label) {
    if (!TB.ctx) return { erreur: 'pas de moteur audio ici (télécommande ?)' };
    const own = !sonde.running; if (!sonde.start()) return { erreur: 'sonde indisponible' };
    const g = { s: 0, n: 0, qn: 0, l: 0, nl: 0, lm: 0, l90: 0, l100: 0, gp: 0, gm: 0, hr: 0 };
    const off = sonde.on((m) => { g.s++; g.n += m.n; g.qn += m.q * m.n; if (m.l >= 0) { g.l += m.l; g.nl++; } g.lm = Math.max(g.lm, m.lm); g.l90 += m.l90; g.l100 += m.l100; g.gp += m.gp; g.gm = Math.max(g.gm, m.gm); g.hr = m.hr; });
    let prev = performance.now(), hMax = 0, h60 = 0, h120 = 0;
    const it = setInterval(() => { const n = performance.now(), d = n - prev; prev = n; if (d > hMax) hMax = d; if (d > 60) h60++; if (d > 120) h120++; }, 25);
    let touches = 0; const tch = () => { touches++; }; document.addEventListener('pointerdown', tch, true);
    const late0 = TB.devst.late, ev0 = TB.devst.ev, froid0 = TB.devst.froid, froidMs0 = TB.devst.froidMs || 0, was = TB.playing; let tamponPendant = null;
    try {
      if (!was) await TB.play();
      for (let s = sec; s > 0; s--) { say(label + ' · ' + s + ' s'); await wait(1000); if (s === Math.ceil(sec / 2)) tamponPendant = await tamponNatif(); }
    } finally {
      document.removeEventListener('pointerdown', tch, true); clearInterval(it); off();
      if (!was) TB.stop(); if (own && !surv()) sonde.stop();
    }
    return { secondes: sec, paquetsMesures: g.n, blocsParPaquet: g.n ? +(g.qn / g.n).toFixed(1) : 0, chargeMoyenne: g.nl ? pct(g.l / g.nl) : null, chargeMax: g.nl ? pct(g.lm) : null, chargeMesurable: g.nl > 0,
      paquetsAuDessusDe90: g.l90, paquetsEnRetard: g.l100, reveilsEnRetard: g.gp, trousParSeconde: +(g.gp / sec).toFixed(1), ecartMax: +g.gm.toFixed(2), horlogeFine: !!g.hr, tamponPendantMs: tamponPendant,
      horlogeInterfaceMaxMs: Math.round(hMax), horlogeAuDelaDe60ms: h60, horlogeAuDelaDe120ms: h120,
      notesJouees: TB.devst.ev - ev0, notesEnRetard: TB.devst.late - late0, rendusFroids: TB.devst.froid - froid0, tempsFroidsMs: Math.round((TB.devst.froidMs || 0) - froidMs0), touchers: touches };
  }
  // tampon de sortie réellement accordé par iOS à cet instant (app iPad seulement)
  async function tamponNatif() { const N = NP(); if (!N || !N.devInfo) return null; try { const d = await N.devInfo(); return d && d.tamponMs != null ? +d.tamponMs.toFixed(1) : null; } catch (e) { return null; } }
  // coupe le tactile : l'interface ne reçoit plus aucun doigt (le navigateur continue de livrer le toucher à la page,
  // mais aucun composant n'est touché). Sert à mesurer la même charge avec puis sans interaction.
  function couperTactile(off) {
    const app = document.getElementById('app');
    if (app) app.style.pointerEvents = off ? 'none' : '';
  }
  // montée en charge : 4 notes tenues de plus toutes les 4 s ; chaque palier = 2 s tactile (vous touchez) puis 2 s tactile coupé.
  // Les deux moitiés sont mesurées séparément : c'est la comparaison qui dit si c'est le toucher ou la polyphonie qui coûte.
  async function montee(say) {
    if (!TB.ctx) return { erreur: 'pas de moteur audio ici' };
    const syn = ETAT.kit.v.map((v, i) => i).filter((i) => ETAT.kit.v[i].type !== 'drum' && TB.pistes.actives[i]);
    if (!syn.length) return { erreur: 'aucune piste de synthé active' };
    const own = !sonde.running; if (!sonde.start()) return { erreur: 'sonde indisponible' };
    // on garde TOUS les bilans de la sonde (un par seconde) : ne garder que le dernier faisait perdre la charge
    // quand ce bilan-là tombait sur un paquet d'un seul bloc (l = -1, cas normal sur iPad avec un tampon de 128)
    let msgs = []; const off = sonde.on((m) => { msgs.push(m); });
    const was = TB.playing, held = [], paliers = []; let limite = null, k = 0, prevBad = false;
    try {
      if (!was) await TB.play();
      for (let step = 1; step <= 8 && limite == null; step++) {
        for (let j = 0; j < 4; j++) { const i = syn[k % syn.length], n = 48 + ((k * 7) % 36); TB.noteOn(i, n, 0.8); held.push([i, n]); k++; }
        const moitie = [];
        let lm = 0, l100 = 0, gp = 0, l = 0, c = 0;
        for (let h = 0; h < 2; h++) {
          const tactile = h === 0;
          couperTactile(!tactile);
          let hlm = 0, hl100 = 0, hgp = 0, hl = 0, hc = 0, touches = 0;
          const tch = () => { touches++; };
          document.addEventListener('pointerdown', tch, true);
          try {
            for (let s = 2; s > 0; s--) {
              say('MONTÉE · ' + held.length + ' NOTES · ' + (tactile ? 'TOUCHEZ L’ÉCRAN' : 'TACTILE COUPÉ, MAINS EN L’AIR') + ' · ' + s + ' s');
              msgs = []; await wait(1000);
              for (const m of msgs) { hlm = Math.max(hlm, m.lm); hl100 += m.l100; hgp += m.gp; if (m.l >= 0) { hl += m.l; hc++; } }
            }
          } finally {
            document.removeEventListener('pointerdown', tch, true);
            couperTactile(false);
          }
          moitie.push({ tactile, chargeMoyenne: hc ? pct(hl / hc) : null, chargeMax: hc ? pct(hlm) : null, chargeMesurable: hc > 0, paquetsEnRetard: hl100, reveilsEnRetard: hgp, touchers: touches });
          lm = Math.max(lm, hlm); l100 += hl100; gp += hgp; l += hl; c += hc;
        }
        // charge : seulement quand la sonde a pu la mesurer (plus d'un bloc par paquet) ; sinon null, jamais 0
        const mesure = c > 0;
        paliers.push({ notes: held.length, chargeMoyenne: mesure ? pct(l / c) : null, chargeMax: mesure ? pct(lm) : null, chargeMesurable: mesure, paquetsEnRetard: l100, reveilsEnRetard: gp, moitie });
        // charge mesurée : on surveille lm ; sinon (iPad à un bloc par paquet) : les trous doublent par rapport au premier palier
        // (deux paliers de suite, pour ne pas prendre un hoquet passager pour la limite)
        const g0 = paliers[0].reveilsEnRetard, bad = l100 > 2 || (mesure && lm > 1.15) || (!mesure && step > 1 && gp >= 20 && gp >= 2 * Math.max(5, g0));
        if (bad && prevBad) limite = held.length - 4; prevBad = bad;
      }
    } finally {
      couperTactile(false);
      for (const [i, n] of held) TB.noteOff(i, n);
      off(); if (!was) TB.stop(); if (own && !surv()) sonde.stop();
    }
    return { limiteNotes: limite, paliers, methode: 'motif en lecture, 4 notes tenues de plus toutes les 4 s ; chaque palier : 2 s tactile (touchez) puis 2 s tactile coupé' };
  }

  // écran par accoups : l'affichage (boucle d'image + rendu) est coupé 2 s puis rendu 2 s, en boucle, pendant que le motif
  // joue. Sert à voir si c'est l'interface/les rendus qui font décrocher le son, ou le moteur audio seul.
  function couperAffichage(off) {
    const app = document.getElementById('app');
    if (app) app.style.visibility = off ? 'hidden' : '';
    if (typeof UI !== 'undefined') UI.drawPause = !!off;
  }
  async function ecran(say) {
    if (!TB.ctx) return { erreur: 'pas de moteur audio ici' };
    const own = !sonde.running; if (!sonde.start()) return { erreur: 'sonde indisponible' };
    let msgs = []; const off = sonde.on((m) => msgs.push(m));
    const was = TB.playing, phases = [];
    try {
      if (!was) await TB.play();
      for (let p = 0; p < 10; p++) {
        const visible = p % 2 === 0;
        couperAffichage(!visible);
        let lm = 0, l100 = 0, gp = 0, l = 0, c = 0;
        for (let s = 2; s > 0; s--) {
          say('ÉCRAN ' + (visible ? 'ALLUMÉ' : 'COUPÉ') + ' · ' + s + ' s (' + (p + 1) + '/10)');
          msgs = []; await wait(1000);
          for (const m of msgs) { lm = Math.max(lm, m.lm); l100 += m.l100; gp += m.gp; if (m.l >= 0) { l += m.l; c++; } }
        }
        phases.push({ visible, chargeMoyenne: c ? pct(l / c) : null, chargeMax: c ? pct(lm) : null, chargeMesurable: c > 0, paquetsEnRetard: l100, reveilsEnRetard: gp });
      }
    } finally {
      couperAffichage(false);
      off(); if (!was) TB.stop(); if (own && !surv()) sonde.stop();
    }
    return { secondes: 20, phases, methode: 'motif en lecture, écran allumé 2 s puis coupé 2 s, dix phases' };
  }

  // ---------- [LATENCE DVS] Lot 0 du brief : âges des messages tc, au repos puis en gestes ----------
  // Mesure seule, aucun effet sur le son. Les horloges natif / JS / audio n'ont pas la même origine : chaque âge
  // est ramené au meilleur trajet observé (minimum JS depuis le reset, xoff du worklet). La latence absolue capture → sortie se mesure en
  // boucle physique (même carte, deux canaux), pas ici.
  const latMs = (x) => (x == null ? '—' : (+x).toFixed(2));
  const latLigne = (r) => r ? r.n + ' éch. · min ' + latMs(r.min) + ' · méd ' + latMs(r.med) + ' · p95 ' + latMs(r.p95) + ' · p99 ' + latMs(r.p99) + ' · max ' + latMs(r.max) + ' ms' : '—';
  function resumeLatenceDVS(R) {
    if (!R) return 'LATENCE DVS : AUCUNE MESURE';
    if (R.erreur) return 'LATENCE DVS : ' + R.erreur;
    const l = [];
    for (const [nom, ph] of [['AU REPOS', R.repos], ['EN GESTES', R.gestes]]) {
      if (!ph) continue;
      const w = ph.worklet || {};
      l.push(nom + ' · ' + ph.duree + ' s · ' + ph.touches + ' toucher(s)');
      l.push('  JS (réception) : ' + latLigne(ph.js) + (ph.js && ph.js.maxIntervalle != null ? ' · intervalle max ' + latMs(ph.js.maxIntervalle) + ' ms' : ''));
      l.push('  worklet (réception) : ' + latLigne(w.rx));
      l.push('  worklet (bloc rendu) : ' + latLigne(w.blk));
      l.push('  worklet (réception → bloc) : ' + latLigne(w.att));
    }
    return l.join('\n');
  }
  async function latenceDVS(sec, say) {
    sec = Math.max(2, +sec || 10);
    if (!TB.dj || !TB.dj.on || !TB.dj.latence) return { erreur: 'MODULE DJ ÉTEINT' };
    let dvs = false;
    for (let k = 0; k < 2; k++) { const d = TB.dj.deck(k); if (d && d.node && (d.src === 1 || d.src === 4)) dvs = true; }
    if (!dvs) return { erreur: 'AUCUNE PLATINE EN VINYLE / TAMBOUR VINYLE ACTIVE' };
    if (!TB.dj.inputOn) return { erreur: 'ENTRÉE TIMECODE FERMÉE' };
    const L = TB.dj.latence;
    const phase = async (label, consigne) => {
      L.reset(); await wait(250);   // le reset atteint le worklet ; le premier message repose le meilleur trajet
      let touches = 0; const tch = () => touches++; document.addEventListener('pointerdown', tch, true);
      try { for (let s = sec; s > 0; s--) { say(label + ' · ' + consigne + ' · ' + s + ' s'); await wait(1000); } }
      finally { document.removeEventListener('pointerdown', tch, true); say(''); }
      const st = await L.stats();
      return { duree: sec, touches, js: st.js, worklet: st.worklet };
    };
    const repos = await phase('LATENCE DVS · AU REPOS', 'NE TOUCHEZ À RIEN');
    const gestes = await phase('LATENCE DVS · EN GESTES', 'TOUCHEZ, GLISSEZ, CHANGEZ D’ÉCRAN');
    return { secondes: sec, repos, gestes, methode: 'âges en ms au-dessus du meilleur trajet observé depuis le reset (pas une latence absolue)' };
  }

  // ---------- déroulé, résumé, rapport ----------
  let busy = false, rapport = null, etape = '', ban = null;
  function say(t) {
    etape = t;
    if (!ban) { ban = document.createElement('div'); ban.className = 'dev-ban'; document.body.append(ban); }
    ban.textContent = t; ban.style.display = t ? '' : 'none';
  }
  async function deroule(complet) {
    if (busy) return null; busy = true; const t0 = Date.now();
    const R = { format: 'tambour5-test', version: 1, type: complet ? 'complet' : 'rapide', date: new Date().toISOString(), appareil: null, reglages: reglages(), tests: {} };
    const pas = async (nom, f) => { try { R.tests[nom] = await f(); } catch (e) { R.tests[nom] = { erreur: e.message }; note('erreur', nom + ' : ' + e.message); } };
    try {
      if (!TB.ctx) { try { await TB.init(); } catch (e) { /* télécommande : pas de son */ } }
      say('APPAREIL…'); R.appareil = await appareil();
      await pas('banc', () => banc(say));
      await wait(300); await pas('processeurs', () => processeurs(say));
      await pas('lectureAuRepos', () => lecture(30, say, 'LECTURE · NE TOUCHEZ À RIEN'));
      if (complet) {
        await pas('lectureEnTouchant', () => lecture(30, say, 'LECTURE · TOUCHEZ, GLISSEZ, CHANGEZ D’ÉCRAN, TOURNEZ DES POTARDS'));
        // [LATENCE DVS] Lot 0 : seulement si une platine vinyle tourne (sinon aucun test en plus)
        if (TB.dj && TB.dj.on && TB.dj.inputOn) {
          let dvs = false;
          for (let k = 0; k < 2; k++) { const d = TB.dj.deck(k); if (d && d.node && (d.src === 1 || d.src === 4)) dvs = true; }
          if (dvs) await pas('latenceDVS', () => latenceDVS(10, say));
        }
        await pas('monteeEnCharge', () => montee(say));
        await pas('ecranParAccoups', () => ecran(say));
      }
      const A2 = await appareil(); R.appareilFin = { thermique: A2.thermique, economieEnergie: A2.economieEnergie, tamponMs: A2.tamponMs, cacheTampons: A2.cacheTampons, cacheOctets: A2.cacheOctets };
    } finally {
      R.dureeSecondes = Math.round((Date.now() - t0) / 1000); R.journal = J.slice(-300);
      rapport = R; busy = false; say('');
      note('test', 'tests ' + R.type + ' terminés', { resume: resume(R) });
    }
    try { R.fichier = await enregistrer(R); } catch (e) { R.fichier = 'non enregistré : ' + e.message; }
    return R;
  }
  const v = (x, u) => (x == null ? '—' : x + (u || ''));
  // une lecture : trous (décrochages probables), charge seulement si l'horloge du fil audio est fine, tampon accordé
  const ligne = (r) => r.erreur ? r.erreur : 'trous ' + v(r.reveilsEnRetard) + ' (' + v(r.trousParSeconde) + '/s)' + (r.chargeMesurable ? ' · charge ' + v(r.chargeMoyenne, ' %') + ' (max ' + v(r.chargeMax, ' %') + ')' : ' · charge non mesurée (1 bloc par paquet)')
    + ' · retards ' + v(r.paquetsEnRetard) + ' · tampon ' + v(r.tamponPendantMs, ' ms') + ' · notes en retard ' + v(r.notesEnRetard) + ' · horloge max ' + v(r.horlogeInterfaceMaxMs, ' ms');
  function resume(R) {
    const A = R.appareil || {}, T = R.tests || {}, b = T.banc || {}, a = T.lectureAuRepos || {}, t = T.lectureEnTouchant, m = T.monteeEnCharge, E = T.ecranParAccoups;
    const L = [
      (A.modele || 'appareil ?') + ' · ' + (A.systeme || ('iOS ' + (A.systemeUA || '?'))) + ' · ' + v(A.frequenceMaterielle || A.frequence, ' Hz') + ' · tampon ' + (A.tamponMs != null ? A.tamponMs.toFixed(1) + ' ms' : '—') + (A.thermique ? ' · ' + A.thermique : '') + (A.economieEnergie ? ' · économie d’énergie' : '') + (A.orientation ? ' · ' + A.orientation : '') + (R.reglages.mode4pistes ? ' · 4 PISTES' : '') + (R.reglages.surcouches === 'non' ? ' · sans surcouches' : ''),
      'réglages : latence ' + v(R.reglages.latence) + ' · qualité ' + v(R.reglages.qualite) + ' · module DJ ' + (R.reglages.moduleDJ ? 'oui' : 'non') + ' · rôle ' + v(R.reglages.role)
        + (R.reglages.polyMax && R.reglages.polyMax.some((x) => x) ? ' · polyphonie max ' + R.reglages.polyMax.join('/') : '')
        + (R.reglages.petitsGraphs === 'non' ? ' · 8 graph petits écrans OFF' : ''),
      'banc : motif ×' + v(b.motifXTempsReel) + ' temps réel (charge ~' + v(b.motifChargeEstimee, ' %') + ') · repos ×' + v(b.reposXTempsReel),
      'cache batterie : ' + v(A.cacheTampons) + ' tampons · ' + v(A.cacheOctets == null ? null : +(A.cacheOctets / 1048576).toFixed(1), ' Mio') + ' / ' + v(A.cacheMaxOctets == null ? null : +(A.cacheMaxOctets / 1048576).toFixed(0), ' Mio'),
      'sans toucher : ' + ligne(a)
    ];
    if (t) L.push('en touchant : ' + ligne(t) + ' · ' + v(t.touchers) + ' touchers');
    if (m) L.push('montée en charge (2 s tactile + 2 s coupé par palier) : ' + (m.erreur ? m.erreur : (m.limiteNotes == null ? 'aucun retard jusqu’à 32 notes' : 'premiers retards à ' + m.limiteNotes + ' notes') + (m.paliers && m.paliers.every((p) => !p.chargeMesurable) ? ' · charge non mesurée (1 bloc par paquet)' : '')));
    if (m && !m.erreur && m.paliers && m.paliers.some((p) => p.moitie)) {
      const st = m.paliers.reduce((a, p) => a + (p.moitie && p.moitie[0] ? p.moitie[0].reveilsEnRetard : 0), 0);
      const sc = m.paliers.reduce((a, p) => a + (p.moitie && p.moitie[1] ? p.moitie[1].reveilsEnRetard : 0), 0);
      L.push('tactile : ' + st + ' trous avec le doigt · ' + sc + ' sans (mêmes notes tenues)');
    }
    if (E && !E.erreur && E.phases) {
      const sv = E.phases.filter((p) => p.visible).reduce((x, p) => x + p.reveilsEnRetard, 0);
      const sh = E.phases.filter((p) => !p.visible).reduce((x, p) => x + p.reveilsEnRetard, 0);
      L.push('écran par accoups : ' + sv + ' trous écran allumé · ' + sh + ' coupé (2 s / 2 s)');
    }
    if (T.latenceDVS) L.push(...resumeLatenceDVS(T.latenceDVS).split('\n'));
    return L.join('\n');
  }
  const nomFichier = (R) => 'test-' + (String((R.appareil && R.appareil.modele) || 'appareil').replace(/[^A-Za-z0-9,_-]+/g, '') || 'appareil') + '-' + R.date.slice(0, 16).replace(/[:T]/g, '-') + '.json';
  async function enregistrer(R) {
    const txt = JSON.stringify(R, null, 1), name = nomFichier(R), F = FS();
    if (F) { await F.writeFile({ path: 'TAMBOUR/TESTS/' + name, data: txt, directory: 'DOCUMENTS', recursive: true, encoding: 'utf8' }); return 'Fichiers › Sur mon iPad › TAMBOUR › TESTS › ' + name; }
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([txt], { type: 'application/json' })); a.download = name;
    document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); return 'téléchargé : ' + name;
  }
  async function partager(R) {
    const txt = JSON.stringify(R, null, 1), name = nomFichier(R);
    try { const f = new File([txt], name, { type: 'application/json' }); if (navigator.canShare && navigator.canShare({ files: [f] })) { await navigator.share({ files: [f], title: name }); return 'PARTAGÉ'; } }
    catch (e) { if (e && e.name === 'AbortError') return 'ANNULÉ'; }
    await navigator.clipboard.writeText(resume(R) + '\n\n' + txt); return 'RAPPORT COPIÉ : COLLEZ-LE DANS LA CONVERSATION AVEC CLAUDE';
  }
  // journal seul (sans tests) : pour envoyer ce qui s'est passé pendant une séance
  async function rapportJournal() {
    if (typeof TACTILE !== 'undefined' && TACTILE && typeof TACTILE.flush === 'function') { try { TACTILE.flush(); } catch (e) { /* rien */ } }
    return { format: 'tambour5-journal', version: 1, date: new Date().toISOString(), appareil: await appareil().catch(() => ({})), reglages: reglages(), journal: J.slice() };
  }

  // ---------- panneau de RÉGLAGES › DÉVELOPPEUR ----------
  function panel(K) {
    const { h, seg, toast } = UI;
    const etat = h('span', { class: 'rtxt' }, '');
    const res = h('pre', { class: 'dev-res' }, rapport ? resume(rapport) + (rapport.fichier ? '\n\n' + rapport.fichier : '') : 'AUCUN TEST POUR L’INSTANT');
    const latRes = h('pre', { class: 'dev-res' }, 'LATENCE DVS : AUCUNE MESURE');
    const direct = h('span', { class: 'rtxt' }, '');
    const jl = h('pre', { class: 'dev-res dev-journal' });
    const showJ = () => { jl.textContent = J.slice(-60).reverse().map((e) => e.t.slice(5, 19).replace('T', ' ') + '  ' + e.type.toUpperCase() + '  ' + e.msg).join('\n') || 'JOURNAL VIDE'; };
    showJ();
    // [SUSPECTS] état affiché : la liste des neutralisés, et chaque sélecteur remis d'aplomb (aussi après « TOUT REMETTRE »)
    const texteSus = () => { const c = coupes(); return c.length ? c.length + ' : ' + c.join(' · ') : 'AUCUN : TOUT EST EN SERVICE'; };
    const susSeg = new Map(), resSus = h('span', { class: 'rtxt' }, texteSus());
    const refSus = () => {
      susSeg.forEach((sg, id) => { const on = coupe(id); [...sg.children].forEach((b, k) => b.classList.toggle('on', (k === 1) === on)); });
      resSus.textContent = texteSus();
      showJ();
    };
    // [COURBE FADER] même geste que le curseur du crossfader DJ : 0 = DOUCE (par défaut), 1 = SCRATCH.
    // La loi est appliquée aux huit faders de niveau des pistes par le moteur audio.
    const fcT = h('div', { class: 'dj-crt' }), fcH = h('div', { class: 'dj-crk' }), fcV = h('span', { class: 'dj-crvv' }, 'DOUCE');
    const fc = h('div', { class: 'dj-crv', style: 'flex:1;min-width:200px', role: 'slider', 'aria-label': 'Courbe des faders de piste' }, h('div', { class: 'dj-crs' }, fcT, fcH), fcV);
    const setFc = (x) => { if (typeof TB.setFaderCurve !== 'function') return; TB.setFaderCurve(x); TB.save(); };
    const fcAt = (e) => { const r = fcT.getBoundingClientRect(); setFc(Math.max(0, Math.min(1, (e.clientX - r.left) / Math.max(1, r.width)))); };
    let fcDrag = false;
    fc.addEventListener('pointerdown', (e) => { e.preventDefault(); fcDrag = true; try { fc.setPointerCapture(e.pointerId); } catch (x) { /* rien */ } fcAt(e); });
    fc.addEventListener('pointermove', (e) => { if (fcDrag) fcAt(e); });
    fc.addEventListener('pointerup', () => { fcDrag = false; }); fc.addEventListener('pointercancel', () => { fcDrag = false; });
    K.live(() => {
      const c = Math.max(0, Math.min(1, TB.S.fcurve == null ? 0 : +TB.S.fcurve || 0));
      fcH.style.left = 'calc(' + (c * 100).toFixed(1) + '% - 6px)';
      const t = c < 0.005 ? 'DOUCE' : c > 0.995 ? 'SCRATCH' : Math.round(c * 100) + ' %';
      if (fcV.textContent !== t) fcV.textContent = t;
    });
    // [POLYPHONIE MAX] plafond de voix par piste (TAMBOUR SYNTHÉ : 303, Bassline, FM, nappes, acoustique). La batterie et
    // les échantillons ont leur propre polyphonie : ils ne sont pas listés. 0 = AUTO (qualité / régulateur), 1 à 8 = au plus.
    const polyApi = typeof TB !== 'undefined' && TB.maxPoly ? TB.maxPoly : null;
    const polyCtl = [], polyLigne = [];
    if (polyApi) {
      const polyChoix = [0, 1, 2, 3, 4, 5, 6, 7, 8].map((v) => ({ n: v ? String(v) : 'AUTO', v }));
      for (let i = 0; i < 8; i++) {
        const kv = ETAT.kit && ETAT.kit.v && ETAT.kit.v[i]; if (!kv) continue;
        const md = TB.modules && TB.modules[kv.type];
        if (kv.type === 'drum' || (md && md.player)) continue;
        const eff = h('span', { class: 'rnote' }, '');
        const sg = seg(polyChoix, polyApi.get(i), (v) => {
          if (!polyApi.set(i, v)) return;
          note('app', 'polyphonie max T' + (i + 1) + ' : ' + (v ? v + ' voix' : 'AUTO'));
        });
        polyCtl.push({ i, sg });
        K.live(() => { const t = 'PLAFOND APPLIQUÉ : ' + (polyApi.cap(i) || 8) + ' VOIX'; if (eff.textContent !== t) eff.textContent = t; });
        polyLigne.push(K.line('T' + (i + 1) + ' · ' + ((TB.NAMES && TB.NAMES[i]) || kv.type.toUpperCase()), sg, eff));
      }
    }
    if (polyLigne.length) {
      polyLigne.unshift(K.line('POLYPHONIE MAX / PISTE', K.btn('TOUT À AUTO', () => {
        for (const c of polyCtl) if (polyApi.set(c.i, 0)) [...c.sg.children].forEach((b, k) => b.classList.toggle('on', k === 0));
        note('app', 'polyphonie max : toutes les pistes en AUTO');
      }), h('span', { class: 'rnote' }, 'PLAFOND DE VOIX PAR SYNTHÉ, DE 1 À 8 ; AUTO = PLAFOND DE LA QUALITÉ (4 EN ÉCO, 8 SINON). LA QUALITÉ ET LE RÉGULATEUR DE CHARGE PRIMENT : LE PLUS SERRÉ GAGNE. S’APPLIQUE AU JEU EN DIRECT ET AU RENDU WAV. CHOIX GARDÉ SUR CET APPAREIL, HORS PROJET.')));
    } else {
      polyLigne.push(h('p', { class: 'rpara' }, 'POLYPHONIE MAX PAR PISTE : RÉSERVÉE AUX PISTES SYNTHÉ DE TAMBOUR SYNTHÉ (303, BASSLINE, FM, NAPPES, ACOUSTIQUE). LA BATTERIE ET LES ÉCHANTILLONS ONT LEUR PROPRE RÉGLAGE.'));
    }
    const lancer = (complet) => {
      if (busy) { toast('TESTS EN COURS'); return; }
      if (!TB.ctx && typeof NET !== 'undefined' && NET.remote) { toast('TÉLÉCOMMANDE : PAS DE SON ICI, RIEN À MESURER'); return; }
      toast(complet ? 'TESTS COMPLETS : ~4 MINUTES · SUIVEZ LE BANDEAU EN HAUT' : 'TEST RAPIDE : ~1 MINUTE');
      deroule(complet).then((R) => { if (!R) return; res.textContent = resume(R) + '\n\n' + R.fichier; showJ(); toast('TESTS TERMINÉS · RAPPORT ENREGISTRÉ'); });
    };
    const share = K.btn('PARTAGER / COPIER', async () => { if (!rapport) { toast('LANCEZ D’ABORD LES TESTS'); return; } try { toast(await partager(rapport)); } catch (e) { toast('ÉCHEC : ' + e.message); } });
    K.live(() => {
      const t = busy ? etape : 'PRÊT'; if (etat.textContent !== t) etat.textContent = t;
      const m = sonde.last, d = sonde.running && m ? 'TROUS ' + m.gp + '/s' + (m.hr ? ' · CHARGE ' + v(pct(m.l), ' %') + ' · MAX ' + v(pct(m.lm), ' %') + ' · RETARDS ' + m.l100 : '') + ' · ' + m.q.toFixed(1) + ' BLOC(S) PAR PAQUET' : 'SONDE ARRÊTÉE';
      if (direct.textContent !== d) direct.textContent = d;
    });
    return [
      ...(typeof LEARNLOCK !== 'undefined' ? LEARNLOCK.panel(K) : []),
      ...(typeof FXDEV !== 'undefined' ? FXDEV.panel(K) : []),
      ...polyLigne,
      K.line('COURBE FADERS', fc, h('span', { class: 'rnote' }, 'DOUCE (PROGRESSIVE : 0 % → 0 · 10 % → 5 · 25 % → 15 · 50 % → 25 · 75 % → 50 · 100 % → 100, PAR DÉFAUT) → SCRATCH (COUPURE FRANCHE). S’APPLIQUE AUX HUIT FADERS DE NIVEAU DES PISTES.')),
      K.line('ÉCRAN', K.btn('PLEIN ÉCRAN', () => { if (typeof FULL !== 'undefined') FULL.toggle(); else toast('PLEIN ÉCRAN INDISPONIBLE'); }), h('span', { class: 'rnote' }, 'Bascule l’interface en plein écran ; recalcul automatique de l’échelle.')),
      K.line('SON SIGNATURE', seg(['OUI','NON'], ETAT.kit.sig && ETAT.kit.sig.on === 0 ? 1 : 0, (x) => { ETAT.kit.sig = Object.assign({ on: 1, vol: .6, voix: 1, note: 0 }, ETAT.kit.sig || {}); ETAT.kit.sig.on = x ? 0 : 1; try { STORE.retirer('tambour5.signature'); } catch (e) { /* rien */ } TB.commit(); TB.save(); toast(x ? 'SON SIGNATURE COUPÉ' : 'SON SIGNATURE ACTIVÉ'); })),
      ...(typeof FONTS !== 'undefined' ? FONTS.panel(K) : []),
      K.line('LATENCE DVS · LOT 0', K.btn('MESURER · 2 × 10 s', async () => {
        if (busy) { toast('TESTS EN COURS'); return; }
        if (!TB.ctx) { toast('LANCEZ LE SON D’ABORD'); return; }
        busy = true;
        try { const R = await latenceDVS(10, say); latRes.textContent = resumeLatenceDVS(R); toast(R.erreur || 'LATENCE DVS MESURÉE'); }
        catch (e) { latRes.textContent = 'ÉCHEC : ' + e.message; }
        finally { busy = false; say(''); }
      }), h('span', { class: 'rnote' }, 'HORODATE LA CAPTURE NATIVE, LA RÉCEPTION JS, LA RÉCEPTION WORKLET ET LE BLOC RENDU : MÉDIANE / P95 / P99 / ÂGE MAX. 10 s AU REPOS PUIS 10 s EN TOUCHANT L’ÉCRAN. À LANCER AVEC UNE PLATINE VINYLE OU TAMBOUR VINYLE ACTIVE. ÂGES RELATIFS AU MEILLEUR TRAJET OBSERVÉ ; LA LATENCE ABSOLUE SE MESURE EN BOUCLE PHYSIQUE (MÊME CARTE, DEUX CANAUX).')),
      latRes,
      K.line('TESTS', K.btn('LANCER TOUS LES TESTS', () => lancer(true)), K.btn('TEST RAPIDE', () => lancer(false)),
        h('span', { class: 'rnote' }, 'TOUS LES TESTS (~4 MIN 30) : APPAREIL · BANC D’ESSAI · PROCESSEURS · 30 s DE LECTURE SANS TOUCHER · 30 s EN TOUCHANT L’ÉCRAN · MONTÉE EN CHARGE (CHAQUE PALIER = 2 s TACTILE PUIS 2 s TACTILE COUPÉ) · ÉCRAN PAR ACCOUPS (2 s ALLUMÉ / 2 s COUPÉ, 20 s). TEST RAPIDE (~1 MIN) : SANS LES TROIS DERNIERS. LE MOTIF EN COURS EST JOUÉ : GARDEZ LE MÊME POUR COMPARER LES iPAD.')),
      K.line('ÉTAPE', etat),
      K.line('RÉSULTAT', res),
      K.line('RAPPORT', share, K.btn('COPIER LE RÉSUMÉ', async () => { if (!rapport) { toast('LANCEZ D’ABORD LES TESTS'); return; } try { await navigator.clipboard.writeText(resume(rapport)); toast('RÉSUMÉ COPIÉ'); } catch (e) { toast('ÉCHEC : ' + e.message); } }),
        K.btn('ENVOYER LE JOURNAL SEUL', async () => { try { const R = await rapportJournal(); toast(await partager(R)); } catch (e) { toast('ÉCHEC : ' + e.message); } }),
        h('span', { class: 'rnote' }, 'LE RAPPORT EST AUSSI ENREGISTRÉ TOUT SEUL DANS FICHIERS › SUR MON iPAD › TAMBOUR › TESTS')),
      K.line('SURVEILLANCE', seg(['OUI', 'NON'], surv() ? 0 : 1, (x) => { try { STORE.ecrireTexte(SK, x === 0 ? 'oui' : 'non'); } catch (e) { /* rien */ } if (x === 0) { if (!sonde.start()) toast('SONDE : DÉMARREZ LE SON D’ABORD'); } else if (!busy) sonde.stop(); }), direct,
        h('span', { class: 'rnote' }, 'OUI = LA SONDE TOURNE EN PERMANENCE ET NOTE CHAQUE RETARD DANS LE JOURNAL, MÊME EN JOUANT NORMALEMENT (UN TOUT PETIT PEU DE CALCUL EN PLUS)')),
      ...(typeof TACTILE !== 'undefined' ? TACTILE.panel(K) : []),
      K.line('SURCOUCHES UI', seg(['OUI', 'NON'], document.documentElement.classList.contains('sans-deco') ? 1 : 0, (x) => {
        const off = x === 1;
        document.documentElement.classList.toggle('sans-deco', off);
        try { STORE.ecrireTexte('tambour5.sansdeco', off ? 'oui' : 'non'); } catch (e) { /* rien */ }
        note('app', 'surcouches UI ' + (off ? 'coupées' : 'remises'));
      }), h('span', { class: 'rnote' }, 'NON MASQUE LA VITRE, LA LUNETTE, LA VIGNETTE, LA FAÇADE PHOTO ET LES REFLETS : À COMPARER AVEC OUI POUR MESURER LEUR COÛT. LE CHOIX EST GARDÉ ET NOTÉ DANS LE RAPPORT.')),
      K.line('8 GRAPH PETITS ÉCRANS', seg(['ON', 'OFF'], petitsGraphs() ? 0 : 1, (x) => setPetitsGraphs(x === 0)),
        h('span', { class: 'rnote' }, 'ON = LES HUIT MINI-ONDES EN TEMPS RÉEL DES TRANCHES SONT DESSINÉES. OFF = ELLES SONT ÉTEINTES ET NE SONT PLUS CALCULÉES ; LE RESTE DU PETIT ÉCRAN (LIBELLÉ, JAUGE, VALEUR) RESTE ACTIF. À COMPARER AVEC ON POUR MESURER LEUR COÛT. CHOIX GARDÉ SUR CET APPAREIL, HORS PROJET ET NOTÉ DANS LE RAPPORT.')),
      ...(typeof DUO !== 'undefined' ? [K.line('MODULES DUO', seg(['PLATINE ON','PLATINE OFF'], DUO.actif('deck') ? 0 : 1, (x) => { DUO.setActif('deck', x === 0); note('app', 'module DUO platine ' + (x === 0 ? 'activé' : 'coupé')); }), seg(['MATRICE ON','MATRICE OFF'], DUO.actif('matrix') ? 0 : 1, (x) => { DUO.setActif('matrix', x === 0); note('app', 'module DUO matrice ' + (x === 0 ? 'activée' : 'coupée')); }), h('span', { class: 'rnote' }, 'DEUX MODULES SEULEMENT : LA PLATINE A ET LA MATRICE. LES AUTRES RESTENT NON CHARGÉS.'))] : []),
      // [SUSPECTS] un interrupteur par morceau de code qui touche au son quand on quitte l'app, qu'on y revient ou qu'on touche
      // l'écran. Protocole : en laisser UN SEUL sur COUPÉ, rejouer le geste qui craque, écouter, puis le remettre sur ACTIF.
      K.line('CRAQUEMENTS', K.btn('TOUT REMETTRE', () => { for (const s of SUSPECTS) setCoupe(s.id, false); refSus(); toast('TOUS LES SUSPECTS REMIS EN SERVICE'); }),
        h('span', { class: 'rnote' }, 'POUR TROUVER LE COUPABLE : GARDEZ UN SEUL SUSPECT SUR COUPÉ, LANCEZ UNE LECTURE, REFAITES LE GESTE QUI CRAQUE (DEUX DOIGTS, CHANGEMENT D’APP), PUIS REMETTEZ-LE SUR ACTIF ET PASSEZ AU SUIVANT. SI LES CRAQUEMENTS DISPARAISSENT, C’EST LUI. LE JOURNAL (TYPE APP / SUSPECT / RETARD) ET LE RAPPORT GARDENT LA TRACE DE CE QUI ÉTAIT COUPÉ. LES RÉGLAGES DE TAMPON NE SE REPRENNENT QU’AU PROCHAIN LANCEMENT.')),
      ...SUSPECTS.map((s) => {
        const sg = seg(['ACTIF', 'COUPÉ'], coupe(s.id) ? 1 : 0, (x) => { setCoupe(s.id, x === 1); refSus(); });
        susSeg.set(s.id, sg);
        return K.line(s.nom, sg, h('span', { class: 'rnote' }, s.aide));
      }),
      K.line('NEUTRALISÉS', resSus),
      K.line('JOURNAL', K.btn('ACTUALISER', showJ), K.btn('VIDER', () => { J = []; saveJ(); note('app', 'journal vidé'); showJ(); })),
      jl,
      ...(typeof AUDIOTEST !== 'undefined' ? AUDIOTEST.panel(K) : [])
    ];
  }

  return { panel, note, coupe, petitsGraphs, sonde, get rapport() { return rapport; }, tests: { deroule, banc, processeurs, lecture, montee, appareil, resume, latenceDVS } };
})();
