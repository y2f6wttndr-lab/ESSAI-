/* FICHIER FABRIQUÉ — NE PAS MODIFIER À LA MAIN.
 * Découpé dans sources/ui/ui-fredonne/ ; relancer : node outils/assembler.js
 */
/* TAMBOUR·5 — interface : FREDONNE → MIDI (vue 7 du SAMPLER). Module à part, accueilli par le sampler.
 * En haut, toujours visibles : ● ENREGISTRER, ▶ ÉCOUTER, ↶ ↷ (prises et corrections), → MOTIF, EXPORTER .MID,
 * EXPORTER .JSON, OUVRIR .JSON ; puis l'état et
 * le niveau du micro. Dessous, trois onglets :
 *   BRIEF   ce qu'on va chanter : rôle (MÉLODIE, BASSE, BATTERIE), piste et son de base (SON ↻), racine, gamme, octave, longueur
 *   NOTES   les notes proposées (douteuses en orange), à corriger brique par brique : toucher une note, puis une touche du
 *           clavier, ±1, ±12, TONIQUE (repli sur la note de la tonalité) ou SUPPRIMER ; en batterie, GC / CC / CH.
 *           La note choisie a une VÉLOCITÉ (0,1 à 1) ; TOUT la transposition de l'ensemble ; BOUCLE rejoue la prise ;
 *           les boutons directs exportent en .mid / .json ou ouvrent un .json (notes et brief, sans l'audio).
 *   MICRO   entrée (AUTO = le micro externe s'il y en a un : USB, Bluetooth par un adaptateur), gain, vumètre et TESTER ;
 *           en batterie, CALIBRER enchaîne le test micro, une prise par son (grosse caisse BD, caisse claire SN,
 *           charleston HH) puis une prise de validation qui dit si les trois sons sont reconnus ; l'étalonnage à
 *           la main reste possible (une prise avec un seul son, puis « PRISE = GC »)
 * Prise : décompte d'une mesure (quatre clics), puis le micro enregistre (courbe en direct). Une prise faible est remise à niveau avant
 * l'analyse ; une prise saturée est signalée (éloignez-vous ou baissez le gain). Pendant la prise au micro externe, iOS envoie
 * le son vers la sortie casque de cet appareil (il ne sait pas « micro externe + haut-parleur »).
 * Moteur : moteur/fredonne-midi.js (TB_FREDONNE). Commandes CTRL « fre:… » (MIDI learn, SMC). Licence : GPL-3.0 (voir CREDITS.md).
 */
const FREDONNE = (() => {
  'use strict';
  const FM = () => window.TB_FREDONNE;
  const NP = () => window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.TambourNatif;
  const ROLES = [['melodie', 'MÉLODIE'], ['basse', 'BASSE'], ['batterie', 'BATTERIE']];
  const GAMMES = [['auto', 'AUTO'], ['maj', 'MAJEUR'], ['min', 'MINEUR'], ['pmaj', 'PENTA MAJ'], ['pmin', 'PENTA MIN'], ['blues', 'BLUES'], ['chrom', 'CHROMA']];
  // batterie : grosse caisse sur T1 (KICK), caisse claire sur T3 (SNARE), charleston sur T4 (HATS)
  const FRAPPES = [{ n: 'GC', l: 'GROSSE CAISSE', piste: 0 }, { n: 'CC', l: 'CAISSE CLAIRE', piste: 2 }, { n: 'CH', l: 'CHARLESTON', piste: 3 }];
  // son de base proposé par rôle (le premier que la piste sait jouer)
  const SON_BASE = { melodie: ['fm', 'voix', 'nappe'], basse: ['bassline', 'acid', 'fm'] };
  const PLAGE = { melodie: [80, 1100], basse: [60, 700] };
  const MESURES = [1, 2, 4], GAINS = [1, 2, 4, 8, 16], ONGLETS = [['brief', 'BRIEF'], ['notes', 'NOTES'], ['micro', 'MICRO']];
  // [JEU] comment les notes se tiennent : NORMAL (la durée mesurée), LEGATO (chaque note va jusqu'à la suivante : les notes
  // se lient au lieu de rester séparées), STACCATO (notes piquées, un tiers de la durée, minimum 45 ms).
  const JEUX = [['normal', 'NORMAL'], ['legato', 'LEGATO'], ['staccato', 'STACCATO']];
  const INTERNE = /ipad|iphone|built-in|intégr|internal|micro de l/i;
  const MEME = (a, b) => String(a || '').trim().toUpperCase() === String(b || '').trim().toUpperCase();
  // le deviceId change au débranchement/rebranchement : on retrouve aussi l'entrée par son libellé (mémorisé).
  const entreeTrouvee = (L, id, nom) => L.find((d) => d.id === id) || (nom ? L.find((d) => d.label && MEME(d.label, nom)) : null) || null;

  const B = () => {
    if (!ST.fre || typeof ST.fre !== 'object') ST.fre = {};
    const b = ST.fre;
    if (!ROLES.some((r) => r[0] === b.role)) b.role = 'melodie';
    b.piste = Math.max(4, Math.min(7, b.piste == null ? 5 : b.piste | 0));
    if (!GAMMES.some((g) => g[0] === b.gamme)) b.gamme = 'auto';
    b.racine = b.racine == null ? -1 : Math.max(-1, Math.min(11, b.racine | 0));
    b.oct = Math.max(-2, Math.min(2, b.oct == null ? 0 : b.oct | 0));
    if (!MESURES.includes(b.mesures)) b.mesures = 2;
    if (!GAINS.includes(b.gain)) b.gain = 1;
    if (typeof b.entree !== 'string') b.entree = 'auto';
    if (typeof b.entreeNom !== 'string') b.entreeNom = '';
    if (!ONGLETS.some((o) => o[0] === b.onglet)) b.onglet = 'brief';
    if (!JEUX.some((j) => j[0] === b.jeu)) b.jeu = 'normal';
    b.boucle = b.boucle ? 1 : 0;
    return b;
  };
  const batterie = () => B().role === 'batterie';
  // ---------- jeu (articulation) : durée effective d'une note ----------
  // La prise garde toujours ses durées mesurées (n.d) : le jeu choisi ne fait que les relire, donc on peut essayer
  // NORMAL / LEGATO / STACCATO sur la même prise, et le motif ou le .mid suivent le jeu au moment où on les écrit.
  function suivanteDe(n) {
    let best = null;
    for (const m of R.notes) { if (m === n) continue; const d = m.t - n.t; if (d > 0.002 && (!best || d < best.t - n.t)) best = m; }
    return best;
  }
  function dureeDe(n) {
    if (!n) return 0.1;
    const j = B().jeu;
    if (j === 'staccato') return Math.max(0.045, n.d * 0.34);   // note piquée : un tiers de la durée mesurée
    if (j === 'legato') {
      const s = suivanteDe(n);
      // liée : la note tient jusqu'au début de la suivante (4 s au plus, et jamais plus courte que la note écrite)
      return s ? Math.max(n.d, Math.min(4, s.t - n.t)) : Math.max(n.d * 1.5, 0.12);
    }
    return n.d;
  }
  const NOMS = () => TB.tonal.NOTES;
  const nomN = (n) => NOMS()[((n % 12) + 12) % 12] + (Math.floor(n / 12) - 1);
  const spb = () => 60 / (TB.S.bpm || 120);
  const grille = () => spb() / 4;                            // une double croche
  const duree = () => B().mesures * 4 * spb();

  // ---------- résultat en cours (pas gardé entre deux lancements) ----------
  // tr : transposition globale appliquée depuis l'analyse (0 = hauteurs d'origine), pour pouvoir revenir en arrière
  const R = { audio: null, sr: 48000, notes: [], key: 0, scale: 'maj', sel: -1, rec: null, ecoute: null, courbe: [], niveau: 0, crete: 0, msg: '', alerte: '', tr: 0 };
  // calibrage guidé de la batterie (BD / SN / HH) : on 1 pendant la séance, k = son en cours (0 GC, 1 CC, 2 CH),
  // val 1 pendant la prise de validation qui suit les trois apprentissages
  const CAL = { on: 0, k: 0, val: 0 };

  // ---------- ↶ ↷ : prises, analyses et corrections ----------
  const H = { pile: [], refaire: [] };
  const photo = () => ({ audio: R.audio, sr: R.sr, notes: R.notes.map((n) => Object.assign({}, n)), key: R.key, scale: R.scale, sel: R.sel, msg: R.msg, alerte: R.alerte, tr: R.tr });
  const poser = (s) => { Object.assign(R, s, { notes: s.notes.map((n) => Object.assign({}, n)) }); };
  function memo(s) { H.pile.push(s || photo()); if (H.pile.length > 40) H.pile.shift(); H.refaire.length = 0; }
  function annuler() { if (!H.pile.length) { UI.toast('RIEN À ANNULER DANS FREDONNE'); return; } stopEcoute(); H.refaire.push(photo()); poser(H.pile.pop()); }
  function retablir() { if (!H.refaire.length) { UI.toast('RIEN À RÉTABLIR DANS FREDONNE'); return; } stopEcoute(); H.pile.push(photo()); poser(H.refaire.pop()); }

  // ---------- brief ----------
  function sonDeBase(i, role) {
    if (role === 'batterie') return;
    const T = TB.types(i).map((t) => t.id), kv = ETAT.kit.v[i];
    const v = (SON_BASE[role] || []).find((x) => T.includes(x));
    if (v && kv.type !== v) { TB.setType(i, v); TB.save(); UI.kitRev++; CTRL.emit('state', 'kit'); UI.toast('T' + (i + 1) + ' ← ' + TB.NAMES[i] + ' (SON DE BASE · SON ▸ POUR CHANGER)'); }
  }
  function sonSuivant() {
    const b = B(); if (b.role === 'batterie') return;
    const i = b.piste, T = TB.types(i); if (!T.length) return;
    const k = T.findIndex((t) => t.id === ETAT.kit.v[i].type), v = T[(k + 1) % T.length];
    TB.setType(i, v.id); TB.save(); UI.kitRev++; CTRL.emit('state', 'kit'); UI.toast('T' + (i + 1) + ' ← ' + v.n.toUpperCase());
  }

  // ---------- micro : entrée choisie (le micro externe d'abord), gain, vumètre ----------
  const M = { st: null, src: null, gain: null, an: null, buf: null, label: '', externe: false, test: false, testNatif: false, ouverture: null, entrees: [], tEtat: 0, tEntrees: 0, preparation: false, natif: null };
  function session(rec) {
    // [BLUETOOTH] avec le module natif, c'est lui qui pose la catégorie « playAndRecord » AVEC les options
    // Bluetooth (A2DP + HFP). La laisser poser par WebKit (sans ces options) coupait le micro et la sortie
    // Bluetooth pendant la prise ; on ne repasse en « playback » qu'à la fermeture du micro.
    if (rec && natifRec()) return;
    try { if (navigator.audioSession && 'type' in navigator.audioSession) navigator.audioSession.type = rec ? 'play-and-record' : 'playback'; } catch (e) { /* rien */ }
  }
  async function entrees() {
    try { const L = await navigator.mediaDevices.enumerateDevices(); M.entrees = L.filter((d) => d.kind === 'audioinput').map((d) => ({ id: d.deviceId, label: d.label || 'ENTRÉE AUDIO' })); }
    catch (e) { M.entrees = []; }
    return M.entrees;
  }
  // AUTO : un micro externe (USB, adaptateur Bluetooth…) plutôt que celui de l'iPad
  async function choix(L0) {
    const b = B(), L = L0 || await entrees();
    if (b.entree !== 'auto') {
      const d = entreeTrouvee(L, b.entree, b.entreeNom);
      if (!d) return '';                                              // choix disparu : le micro de l'iPad prend le relais
      if (d.id !== b.entree) { b.entree = d.id; b.entreeNom = String(d.label || ''); CTRL.saveSoon(); }
      return d.id;
    }
    const x = L.find((d) => d.label && d.label !== 'ENTRÉE AUDIO' && !INTERNE.test(d.label) && d.id !== 'default' && d.id !== 'communications');
    return x ? x.id : '';
  }
  const gum = (id) => navigator.mediaDevices.getUserMedia({ audio: Object.assign({ echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 1 }, id ? { deviceId: { exact: id } } : {}) });
  // [ENTRÉE NATIVE] iPadOS/WebKit ignore souvent le deviceId audio (WebKit 211192) : le dongle Lightning/Bluetooth
  // est bien listé, mais getUserMedia capture le micro interne. On choisit donc le port dans AVAudioSession AVANT,
  // puis APRÈS getUserMedia, et le module natif réaffirme le verrou pendant toute la prise.
  function natifChoix(reglage) {
    const P = NP(); if (!P) return Promise.resolve(null);
    try {
      if (P.entreeChoisie) return Promise.resolve(P.entreeChoisie(reglage)).catch(() => null);
      if (P.entreeExterne && reglage && reglage.on != null) return Promise.resolve(P.entreeExterne({ on: !!reglage.on })).catch(() => null);
    } catch (e) { /* app sans module natif */ }
    return Promise.resolve(null);
  }
  function etatNatif() {
    const P = NP(); if (!P || !P.entreeEtat) return Promise.resolve(null);
    try { return Promise.resolve(P.entreeEtat()).catch(() => null); } catch (e) { return Promise.resolve(null); }
  }
  // [REPLI] l'entrée choisie n'est plus là (lavalier débranché) : on revient à AUTO pour que le micro de l'iPad
  // prenne le relais, et pour que le lavalier soit repris tout seul quand on le rebranche. Vrai si on a changé.
  function basculerAuto() {
    const b = B();
    if (b.entree === 'auto') return false;
    b.entree = 'auto'; b.entreeNom = ''; CTRL.saveSoon();
    return true;
  }
  // [ROUTE] état réel du micro natif : entrée utilisée, externe ou iPad, repli après débranchement.
  function etatMicroNatif(e) {
    if (!e || typeof e !== 'object') return;
    if (e.actif === false) return;                 // au repos : on garde le dernier état réel pour l'affichage
    const avant = M.natif;
    const entree = String(e.entree || '').trim();
    if (!entree && !avant) return;
    const externe = !!e.externe, repli = !!e.repli;
    M.natif = { entree: entree || (avant && avant.entree) || '', externe, repli, voulu: String(e.voulu || 'AUTO') };
    if (M.natif.entree) { M.label = M.natif.entree.toUpperCase(); M.externe = externe; }
    if (repli && !(avant && avant.repli) && basculerAuto()) UI.toast('MICRO EXTERNE DÉBRANCHÉ · MICRO iPAD');
    else if (!repli && avant && avant.repli && externe) UI.toast('MICRO EXTERNE REBRANCHÉ · PRIS À LA PROCHAINE PRISE');
  }
  // [PRISE NATIVE] WebKit capture souvent le micro interne même quand le dongle est choisi (bug 211192) :
  // la prise est enregistrée par AVAudioRecorder côté natif, puis décodée ici pour l'analyse habituelle.
  const natifRec = () => { const P = NP(); return !!(P && P.micStart && P.micStop); };
  let niveauLie = false;
  function lierNiveau() {
    if (niveauLie) return;
    const P = NP(); if (!P || !P.addListener) return;
    try {
      P.addListener('micNiveau', (e) => {
        if (!(R.rec && R.rec.natif) && !M.testNatif) return;
        R.niveau = Math.max(0, Math.min(1, +((e && e.niveau) || 0)));
        R.crete = Math.max(R.crete * 0.92, Math.max(0, Math.min(1, +((e && e.crete) || 0))));
        if (e && e.pcm && R.rec && R.rec.natif) courbeNatif(e);   // [COURBE] PCM natif → hauteur en direct
      });
      P.addListener('micRoute', (e) => etatMicroNatif(e));
      // [REPLI] l'enregistreur natif s'est arrêté tout seul (micro retiré) : on termine la prise sans attendre
      // le minuteur, ou on relance le test sur le micro de l'iPad pour que le vumètre reparte.
      P.addListener('micFini', (e) => {
        if (!(e && e.perdu)) return;
        if (R.rec && R.rec.natif) {
          const r = R.rec; r.erreur = 'MICRO DÉBRANCHÉ · PRISE ARRÊTÉE';
          clearTimeout(r.timer); clearTimeout(r.fin);
          setTimeout(() => { if (R.rec === r) finaliserNatif(); }, 350);
          return;
        }
        if (M.testNatif) {
          M.testNatif = false; M.test = false;
          UI.toast('MICRO DÉBRANCHÉ · TEST REPRIS SUR LE MICRO DE L’IPAD');
          natifChoix({ on: false }); session(false);   // si l'utilisateur quitte l'écran, la session ne reste pas verrouillée
          setTimeout(() => { if (!R.rec && !CAL.on && B().onglet === 'micro') tester(); }, 450);
        }
      });
      niveauLie = true;
    } catch (e) { /* rien */ }
  }
  function b64buf(b64) {
    const s = atob(String(b64 || '')), u = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
    return u.buffer;
  }
  // Renvoie aussi « voulu » : l'utilisateur avait choisi une entrée précise, et elle a disparu (débranchement).
  async function choixNatif(L0) {
    const b = B(), L = L0 || await entrees();
    if (b.entree === 'auto') return { auto: true, nom: '', voulu: false };
    const d = entreeTrouvee(L, b.entree, b.entreeNom);
    if (!d) {
      // tant qu'iPadOS ne donne pas de libellés réels (autorisation pas encore accordée), on ne conclut pas :
      // on garde le libellé mémorisé et le natif tranchera avec sa propre liste de ports.
      if (b.entreeNom && !L.some((x) => x.label && x.label !== 'ENTRÉE AUDIO')) return { auto: false, nom: b.entreeNom, voulu: true };
      return { auto: true, nom: '', voulu: true };                    // repli : le micro de l'iPad
    }
    if (d.id !== b.entree) { b.entree = d.id; b.entreeNom = String(d.label || ''); CTRL.saveSoon(); }
    return { auto: false, nom: String(d.label || '').trim(), voulu: true };
  }
  async function enregistrerNatif(P) {
    await TB.init(); const c = TB.ctx; if (c.state !== 'running') await c.resume().catch(() => {});
    session(true);
    const { auto, nom, voulu } = await choixNatif();
    if (voulu && auto && basculerAuto()) UI.toast('MICRO EXTERNE DÉBRANCHÉ · MICRO iPAD');
    M.natif = null;   // l'affichage suivra l'entrée que micStart va réellement ouvrir
    M.preparation = true;
    try { await natifChoix({ on: true, auto, nom }); } finally { M.preparation = false; }
    const d = preparerPrise(c), t0 = d.t0, sec = d.sec;
    lierNiveau();
    R.rec = { natif: 1, t0, sec, sp: d.sp, avant: photo(), nom, auto, annule: 0, erreur: '' };
    R.courbe = []; R.niveau = 0; R.crete = 0; R.msg = 'DÉCOMPTE…'; R.alerte = '';
    if (!CAL.on) B().onglet = 'notes';
    R.rec.timer = setTimeout(async () => {
      if (!R.rec || !R.rec.natif) return;
      try {
        const r = await P.micStart({ nom, auto, sec, sr: 24000 });
        if (r && r.ok) etatMicroNatif({ actif: true, entree: r.entree, externe: r.externe, repli: r.repli, voulu: r.voulu });
        else if (R.rec) { R.rec.erreur = 'ENREGISTREMENT NATIF REFUSÉ'; finaliserNatif(); }
      } catch (e) {
        if (R.rec) { R.rec.erreur = String((e && (e.message || e.errorMessage)) || 'ENREGISTREMENT NATIF REFUSÉ'); finaliserNatif(); }
      }
    }, Math.max(0, (t0 - c.currentTime) * 1000));
    R.rec.fin = setTimeout(() => finaliserNatif(), Math.max(0, (t0 + sec - c.currentTime) * 1000) + 1200);
  }
  async function finaliserNatif() {
    const r = R.rec; if (!r || !r.natif) return;
    clearTimeout(r.timer); clearTimeout(r.fin);
    const P = NP(); let res = null;
    try { if (P && P.micStop) res = await P.micStop(); } catch (e) { res = null; }
    if (res && res.entree) etatMicroNatif({ actif: true, entree: res.entree, externe: res.externe, repli: res.repli, voulu: res.voulu });
    const data = (res && res.data) || '';
    if (!data) {
      R.rec = null; R.msg = r.annule ? 'PRISE ANNULÉE' : (r.erreur || 'ENREGISTREMENT NATIF IMPOSSIBLE');
      await natifChoix({ on: false }); session(false); return;
    }
    try {
      const buf = await TB.ctx.decodeAudioData(b64buf(data));
      const L = buf.getChannelData(0).slice(0);
      // [NIVEAU] le dongle entre parfois très fort : on ramène les prises qui talonnent (crête > 0,8) vers 0,75,
      // et la prise native est normalisée sur 0,75 (au lieu de 0,9 pour WebKit) pour ne pas remonter le niveau.
      let pk = 0; for (let i = 0; i < L.length; i++) { const a = Math.abs(L[i]); if (a > pk) pk = a; }
      if (pk > 0.8) { const g = 0.75 / pk; for (let i = 0; i < L.length; i++) L[i] *= g; }
      fin(L, buf.sampleRate, 0.75);
    } catch (e) {
      R.rec = null; R.msg = 'LECTURE DE LA PRISE IMPOSSIBLE';
    }
    await natifChoix({ on: false }); session(false);
  }
  async function ouvrirMicro() {
    if (M.st) return true;
    if (M.ouverture) return M.ouverture;
    M.ouverture = (async () => {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { UI.toast('MICRO INDISPONIBLE ICI'); return false; }
      await TB.init(); const c = TB.ctx; if (c.state !== 'running') await c.resume().catch(() => {});
      session(true);
      const L = await entrees();
      const { auto, nom, voulu } = await choixNatif(L);
      if (voulu && auto && basculerAuto()) UI.toast('MICRO EXTERNE DÉBRANCHÉ · MICRO iPAD');
      let id = await choix(L), st = null;
      // 1) poser la route NATIVE avant l'ouverture WebKit
      await natifChoix({ on: true, auto, nom });
      try { st = await gum(id); } catch (e) { if (id) try { st = await gum(''); } catch (e2) { /* rien */ } }
      if (!st) { await natifChoix({ on: false }); session(false); UI.toast('MICRO REFUSÉ OU ABSENT'); return false; }
      // première ouverture : les noms des entrées n'apparaissent qu'après l'autorisation ; on refait le choix
      if (!id && B().entree === 'auto') { const id2 = await choix(); if (id2) { try { const s2 = await gum(id2); st.getTracks().forEach((x) => x.stop()); st = s2; id = id2; } catch (e) { /* on garde le premier */ } } }
      // 2) reposer le verrou APRÈS WebKit (il vient de configurer sa session) et lire l'entrée RÉELLE
      const etat = await natifChoix({ on: true, auto, nom });
      const apres = (await etatNatif()) || etat || null;
      if (apres) etatMicroNatif({ actif: true, entree: apres.entree, externe: apres.externe, repli: apres.repli, voulu: apres.voulu });
      const tr = st.getAudioTracks()[0];
      const lab = String((apres && apres.entree) || (tr && tr.label) || 'MICRO').toUpperCase();
      M.label = lab; M.externe = !INTERNE.test(lab);
      if (!auto && nom && !INTERNE.test(nom) && !M.externe) UI.toast('iOS GARDE LE MICRO DE L’IPAD · ' + nom.toUpperCase() + ' NON PRIS EN CHARGE');
      // [REPLI] si le flux WebKit se coupe (micro retiré), on rouvre sur le micro de l'iPad au lieu de rester muet.
      if (tr) tr.addEventListener('ended', () => { if (M.st === st) microCoupe(); });
      M.src = c.createMediaStreamSource(st); M.gain = c.createGain(); M.gain.gain.value = B().gain;
      M.an = c.createAnalyser(); M.an.fftSize = 2048; M.buf = new Float32Array(M.an.fftSize);
      M.src.connect(M.gain); M.gain.connect(M.an); M.st = st; M.tEtat = Date.now();
      return true;
    })();
    try { return await M.ouverture; } finally { M.ouverture = null; }
  }
  function fermerMicro(sansNatif) {
    if (!M.st) return;
    const st = M.st;
    M.st = null; M.an = null; M.test = false; R.niveau = 0; R.crete = 0; M.label = ''; M.externe = false; M.natif = null;
    try { M.src.disconnect(); M.gain.disconnect(); } catch (e) { /* déjà débranché */ }
    st.getTracks().forEach((x) => x.stop());
    if (!sansNatif) natifChoix({ on: false });
    session(false);
  }
  // [REPLI] le flux WebKit s'arrête (micro retiré, session reprise) : on rallume le micro de l'iPad sans attendre.
  async function microCoupe() {
    const t = M.test;
    fermerMicro(true);
    if (basculerAuto()) UI.toast('MICRO EXTERNE DÉBRANCHÉ · MICRO iPAD');
    if (t) await tester();
  }
  async function arreterTestNatif() {
    if (!M.testNatif) return;
    M.testNatif = false; M.test = false;
    const P = NP(); try { if (P && P.micStop) await P.micStop({ garder: false }); } catch (e) { /* rien */ }
    await natifChoix({ on: false }); session(false);
  }
  async function tester() {
    if (M.preparation) return;
    if (M.test) {
      if (M.testNatif) { await arreterTestNatif(); return; }
      M.test = false; if (!R.rec) fermerMicro(); return;
    }
    // sur iPad, le test passe aussi par le micro natif : WebKit afficherait le niveau du micro interne
    if (natifRec()) {
      const P = NP(), { auto, nom, voulu } = await choixNatif();
      if (voulu && auto && basculerAuto()) UI.toast('MICRO EXTERNE DÉBRANCHÉ · MICRO iPAD');
      M.natif = null;
      session(true);
      M.preparation = true;
      try { await natifChoix({ on: true, auto, nom }); } finally { M.preparation = false; }
      lierNiveau();
      try {
        const r = await P.micStart({ nom, auto, sec: 60, sr: 24000 });
        if (!r || !r.ok) throw new Error('refusé');
        if (r.entree) etatMicroNatif({ actif: true, entree: r.entree, externe: r.externe, repli: r.repli, voulu: r.voulu });
        M.test = true; M.testNatif = true; R.msg = 'TEST MICRO · LE VUMÈTRE DOIT PASSER DANS LE VERT';
      } catch (e) {
        await natifChoix({ on: false }); session(false);
        const m = String((e && (e.message || e.errorMessage)) || 'MICRO INDISPONIBLE · VÉRIFIEZ L’AUTORISATION');
        UI.toast(m.slice(0, 140));
      }
      return;
    }
    if (await ouvrirMicro()) M.test = true;
  }
  function mesurer() {
    if (!M.an) return;
    M.an.getFloatTimeDomainData(M.buf);
    let s = 0, pk = 0; for (let i = 0; i < M.buf.length; i++) { const v = M.buf[i]; s += v * v; if (Math.abs(v) > pk) pk = Math.abs(v); }
    R.niveau = Math.sqrt(s / M.buf.length); R.crete = Math.max(pk, R.crete * 0.92);
  }
  async function entreeSuivante() {
    const b = B(), L = await entrees();
    M.natif = null;   // l'état réel précédent ne doit pas masquer le nouveau choix
    // un choix mémorisé qui n'existe plus (lavalier débranché) revient à AUTO, qui prend le micro de l'iPad
    if (b.entree !== 'auto' && !entreeTrouvee(L, b.entree, b.entreeNom)) {
      b.entree = 'auto'; b.entreeNom = ''; CTRL.saveSoon();
      UI.toast('ENTRÉE DISPARUE · AUTO (MICRO EXTERNE SINON iPAD)');
    } else {
      const ids = ['auto'].concat(L.map((d) => d.id)), k = Math.max(0, ids.indexOf(b.entree));
      b.entree = ids[(k + 1) % ids.length];
      const d = L.find((x) => x.id === b.entree);
      b.entreeNom = d ? String(d.label || '') : '';
      CTRL.saveSoon();
      UI.toast('ENTRÉE : ' + (b.entree === 'auto' ? 'AUTO (MICRO EXTERNE D’ABORD · SINON iPAD)' : String((d && d.label) || 'ENTRÉE').toUpperCase()));
    }
    if (M.testNatif && !R.rec) { await arreterTestNatif(); await tester(); }
    else if (M.st && !R.rec) { const t = M.test; fermerMicro(); if (t) await tester(); }
    else if (R.rec) UI.toast('ENTRÉE CHANGÉE · ELLE S’APPLIQUERA À LA PROCHAINE PRISE');
  }
  function nomEntree() {
    const b = B();
    // état RÉEL du micro natif (celui que l'enregistreur utilise) prioritaire sur le choix mémorisé
    if (M.natif && M.natif.entree) return M.natif.entree.toUpperCase() + (M.natif.externe ? ' · EXTERNE' : ' · IPAD') +
      (M.natif.repli ? ' · LAVALIER DÉBRANCHÉ' : '');
    if (M.st) return (M.label || 'MICRO') + (M.externe ? ' · EXTERNE' : ' · IPAD');
    if (b.entree === 'auto') return 'AUTO (MICRO EXTERNE D’ABORD · SINON iPAD)';
    const d = entreeTrouvee(M.entrees, b.entree, b.entreeNom);
    return String((d && d.label) || b.entreeNom || 'ENTRÉE CHOISIE').toUpperCase();
  }
  // ---------- prise : décompte, enregistrement (worklet tb-rec du moteur), courbe en direct ----------
  // [MÉTRO] on garde les clics déjà programmés pour pouvoir les COUPER si la prise s'arrête pendant le décompte.
  let CLICS = [];
  function arreterClics() {
    for (const k of CLICS) { try { k.o.stop(); k.o.disconnect(); k.g.disconnect(); } catch (e) { /* déjà arrêté */ } }
    CLICS = [];
  }
  function clic(c, t, fort) {
    const o = c.createOscillator(), g = c.createGain();
    o.frequency.value = fort ? 1500 : 1000; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.5, t + 0.002); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
    o.connect(g); g.connect(c.destination);
    const entree = { o, g }; CLICS.push(entree);
    o.onended = () => { CLICS = CLICS.filter((k) => k !== entree); try { o.disconnect(); g.disconnect(); } catch (e) { /* rien */ } };
    o.start(t); o.stop(t + 0.06);
  }
  // Une mesure de décompte avant t0. sp est figé pour ce décompte : changer le tempo pendant le décompte ne décale
  // ni les clics ni le départ de la prise.
  function preparerPrise(c) {
    const sp = spb(), debut = c.currentTime + 0.15, t0 = debut + 4 * sp, sec = Math.min(30, duree());
    arreterClics();
    for (let k = 0; k < 4; k++) clic(c, debut + k * sp, k === 0);
    return { t0, sec, sp };
  }
  async function enregistrer() {
    if (R.rec || M.preparation) { if (R.rec) arreter(); return; }
    if (!FM()) { UI.toast('MOTEUR FREDONNE ABSENT'); return; }
    stopEcoute();
    // [PRISE NATIVE] sur iPad, WebKit capture le micro interne même avec le dongle choisi (bug 211192) :
    // la prise est enregistrée par AVAudioRecorder sur le port verrouillé, puis analysée comme d'habitude.
    if (natifRec()) {
      if (M.testNatif) await arreterTestNatif();
      else { if (M.st) fermerMicro(true); M.test = false; }
      await enregistrerNatif(NP());
      return;
    }
    if (!(await ouvrirMicro())) return;
    const c = TB.ctx;
    let nd;
    try { nd = new AudioWorkletNode(c, 'tb-rec', { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [1], channelCount: 2, channelCountMode: 'explicit' }); }
    catch (e) { if (!M.test) fermerMicro(); UI.toast('ENREGISTREUR INDISPONIBLE : LANCEZ LE SON D’ABORD'); return; }
    const z = c.createGain(); z.gain.value = 0;
    M.gain.connect(nd); nd.connect(z); z.connect(c.destination);
    const d = preparerPrise(c), t0 = d.t0, sec = d.sec;
    R.rec = { nd, z, t0, sec, sp: d.sp, avant: photo() }; R.courbe = []; R.crete = 0; R.msg = 'DÉCOMPTE…'; R.alerte = '';   // ↶ revient à l'état d'avant la prise
    if (!CAL.on) B().onglet = 'notes';           // pendant le calibrage on reste sur MICRO (vumètre et consignes)
    nd.port.onmessage = (e) => { if (e.data && e.data.y === 'done') fin(e.data.L, c.sampleRate); };
    nd.port.postMessage({ y: 'go', t0, n: Math.round(sec * c.sampleRate) });
  }
  function arreter() {
    if (!R.rec) return;
    arreterClics();
    if (R.rec.natif) {
      R.rec.annule = 1; clearTimeout(R.rec.timer); clearTimeout(R.rec.fin);
      finaliserNatif(); return;
    }
    R.rec.nd.port.postMessage({ y: 'end' });
  }
  function fin(L, sr, cible) {
    arreterClics();
    const r = R.rec; R.rec = null;
    if (r) { try { if (M.gain) M.gain.disconnect(r.nd); r.nd.disconnect(); r.z.disconnect(); } catch (e) { /* déjà débranché */ } }
    if (!M.test) fermerMicro();
    if (!L || L.length < sr * 0.2) {
      R.msg = 'PRISE TROP COURTE';
      if (CAL.on) calibrageFini('CALIBRAGE ARRÊTÉ : PRISE TROP COURTE');
      return;
    }
    const nv = FM().niveau(L), audio = FM().normaliser(L, cible || 0.9);
    // calibrage : la prise sert à apprendre un son (ou à valider), elle n'est pas gardée comme prise de jeu
    if (CAL.on) { if (CAL.val) { memo(r && r.avant); valider(audio, sr); } else apprendre(audio, sr); return; }
    memo(r && r.avant);
    R.audio = audio; R.sr = sr;
    R.alerte = nv.sature > 0.002 ? 'SATURE : ÉLOIGNEZ-VOUS DU MICRO OU BAISSEZ LE GAIN (ONGLET MICRO)' : nv.crete < 0.05 ? 'PRISE FAIBLE (REMISE À NIVEAU) : MONTEZ LE GAIN OU RAPPROCHEZ-VOUS' : '';
    analyser();
  }
  function enDirect() {
    const r = R.rec, c = TB.ctx; if (!r || !c) return;
    const t = c.currentTime - r.t0;
    if (t < 0) { R.msg = 'DÉCOMPTE · ' + Math.max(1, Math.min(4, Math.ceil((r.t0 - c.currentTime) / (r.sp || spb())))); return; }
    R.msg = 'ENREGISTREMENT · ' + t.toFixed(1) + ' / ' + r.sec.toFixed(1) + ' S';
    if (r.natif || !M.buf) return;   // prise native : pas de courbe en direct (le niveau vient de micNiveau)
    if (batterie() || R.niveau < 0.003) { R.courbe.push({ t, m: null }); return; }
    // hauteur en direct : le bloc du vumètre ramené vers 12 kHz, puis YIN (le niveau ne compte pas pour YIN)
    const fm = FM(), f = Math.max(1, Math.round(c.sampleRate / 12000)), y = fm.decimate(M.buf, f), srd = c.sampleRate / f, W = Math.round(srd * 0.025);
    const P = PLAGE[B().role] || PLAGE.melodie, p = y.length > W + srd / P[0] + 4 ? fm.yin(y, 0, W, srd, P[0], P[1]) : null;
    R.courbe.push({ t, m: p ? fm.f2m(p[0]) : null });
  }
  // [COURBE NATIVE] le plugin iOS envoie le PCM de la prise au fil de l'eau (même micro verrouillé que
  // l'enregistreur natif) : on le passe dans le même YIN que la courbe WebKit. Sans PCM, rien ne change.
  function courbeNatif(e) {
    const r = R.rec; if (!r || !r.natif || batterie()) return;
    const sr = Math.max(8000, +e.sr || 24000), ab = b64buf(e.pcm), n = Math.floor(ab.byteLength / 2);
    if (!n) return;
    const i16 = new Int16Array(ab, 0, n), x = new Float32Array(n);
    for (let i = 0; i < n; i++) x[i] = i16[i] / 32768;
    const fm = FM(), P = PLAGE[B().role] || PLAGE.melodie, W = Math.round(sr * 0.025);
    if (!r.cBuf) { r.cBuf = new Float32Array(0); r.cN = 0; }
    const all = new Float32Array(r.cBuf.length + n); all.set(r.cBuf); all.set(x, r.cBuf.length);
    let pos = 0; const pas = Math.max(1, Math.round(sr * 0.01)), lag = Math.ceil(sr / P[0]);
    while (pos + W + lag + 2 <= all.length) {
      const p = fm.yin(all, pos, W, sr, P[0], P[1]);
      R.courbe.push({ t: (r.cN + pos + W / 2) / sr, m: p ? fm.f2m(p[0]) : null });
      pos += pas;
    }
    r.cN += pos; r.cBuf = all.slice(pos);
  }

  // ---------- analyse ----------
  function analyser() {
    const fm = FM(), b = B(); if (!fm || !R.audio) return;
    if (b.role === 'batterie') {
      R.notes = fm.drums(R.audio, R.sr, { grid: grille(), etalon: b.etalon }).filter((n) => n.t < duree());
      R.msg = R.notes.length + ' COUPS · ' + R.notes.filter((n) => n.doute).length + ' À VÉRIFIER' + (b.etalon ? ' · SONS APPRIS' : ' · SANS ÉTALONNAGE');
    } else {
      const P = PLAGE[b.role];
      const r = fm.transcribe(R.audio, R.sr, { lo: P[0], hi: P[1], key: b.racine < 0 ? null : b.racine, scale: b.gamme === 'auto' ? null : b.gamme, oct: b.oct, grid: grille() });
      R.notes = r.notes.filter((n) => n.t < duree()); R.key = r.key; R.scale = r.scale;
      R.msg = R.notes.length + ' NOTES · ' + NOMS()[r.key] + ' ' + (GAMMES.find((g) => g[0] === r.scale) || ['', r.scale])[1] + (b.racine < 0 || b.gamme === 'auto' ? ' (TROUVÉE)' : '') + ' · ' + R.notes.filter((n) => n.doute).length + ' À VÉRIFIER';
    }
    R.sel = R.notes.findIndex((n) => n.doute); R.tr = 0;   // nouvelle analyse : les hauteurs repartent de zéro
  }
  function reanalyser() { if (R.audio) { memo(); analyser(); } }

  // ---------- étalonnage du beatbox : la dernière prise ne contient qu'un seul son ----------
  function etalonner(k) {
    if (!R.audio) { UI.toast('FAITES D’ABORD UNE PRISE AVEC UN SEUL SON (' + FRAPPES[k].l + ')'); return; }
    const b = B(), r = FM().etalonner(R.audio, R.sr, k, b.etalon);
    if (!r.coups) { UI.toast('AUCUN COUP ENTENDU DANS LA PRISE'); return; }
    b.etalon = r.etalon; CTRL.saveSoon();
    UI.toast(r.coups + ' COUPS APPRIS : ' + FRAPPES[k].l + ' (' + r.etalon.n[k] + ' EN TOUT)');
    if (batterie()) reanalyser();
  }
  function oublierEtalon() { const b = B(); if (!b.etalon) { UI.toast('AUCUN SON APPRIS'); return; } delete b.etalon; CTRL.saveSoon(); UI.toast('SONS APPRIS OUBLIÉS'); if (batterie()) reanalyser(); }

  // ---------- calibrage guidé de la batterie : test micro, trois prises (BD, SN, HH), puis validation ----------
  // « CALIBRER » enchaîne tout : on ouvre le micro (test du niveau), une prise par son, l'apprentissage, puis une
  // dernière prise libre qui sert de validation : elle dit si les trois sons sont reconnus. Une prise de calibrage
  // n'est pas gardée comme prise de jeu (le ↶ précédent reste valable).
  function calibrageFini(m) { CAL.on = 0; CAL.val = 0; if (R.rec) arreter(); R.msg = m || 'CALIBRAGE ARRÊTÉ'; UI.toast(R.msg); }
  async function calibrer() {
    if (CAL.on) { calibrageFini('CALIBRAGE ARRÊTÉ'); return; }
    if (!batterie()) { UI.toast('CALIBRAGE : CHOISISSEZ D’ABORD LE RÔLE BATTERIE'); return; }
    if (!FM()) { UI.toast('MOTEUR FREDONNE ABSENT'); return; }
    // une prise en cours : on la laisse finir (elle reste une prise normale) avant de commencer
    if (R.rec) { arreter(); for (let i = 0; i < 40 && R.rec; i++) await new Promise((r) => setTimeout(r, 25)); }
    CAL.on = 1; CAL.k = 0; CAL.val = 0;
    R.msg = 'CALIBRAGE · TEST MICRO (2 S)';
    if (!(await ouvrirMicro())) { CAL.on = 0; R.msg = 'MICRO REFUSÉ OU ABSENT'; return; }
    UI.toast('TEST MICRO : LE VUMÈTRE DOIT PASSER DANS LE VERT');
    setTimeout(() => { if (CAL.on) priseCal(); }, 2200);
  }
  async function priseCal() {
    const f = FRAPPES[CAL.k];
    R.msg = 'CALIBRAGE ' + (CAL.k + 1) + '/3 · JOUE DES ' + f.l + ' (' + f.n + ') APRÈS LE DÉCOMPTE';
    UI.toast('CALIBRAGE ' + (CAL.k + 1) + '/3 · ' + f.l);
    await enregistrer();
  }
  function apprendre(audio, sr) {
    const f = FRAPPES[CAL.k], res = FM().etalonner(audio, sr, CAL.k, B().etalon);
    if (!res.coups) { calibrageFini('CALIBRAGE ARRÊTÉ · AUCUN ' + f.n + ' ENTENDU'); return; }
    B().etalon = res.etalon; CTRL.saveSoon();
    UI.toast(f.n + ' : ' + res.coups + ' COUPS APPRIS' + (res.ecartes ? ' · ' + res.ecartes + ' ÉCARTÉ(S)' : '') + ' (' + res.etalon.n[CAL.k] + ' EN TOUT)');
    CAL.k++;
    if (CAL.k < FRAPPES.length) {
      R.msg = 'CALIBRAGE · ' + (CAL.k + 1) + '/3 · ' + FRAPPES[CAL.k].l + ' DANS UN INSTANT';
      setTimeout(() => { if (CAL.on) priseCal(); }, 1400);
      return;
    }
    CAL.val = 1;
    R.msg = 'VALIDATION · JOUE QUELQUES COUPS DES TROIS SONS APRÈS LE DÉCOMPTE';
    UI.toast('VALIDATION : JOUE DES ' + FRAPPES.map((x) => x.n).join(', '));
    setTimeout(() => { if (CAL.on) enregistrer(); }, 1400);
  }
  function valider(audio, sr) {
    CAL.on = 0; CAL.val = 0;
    R.audio = audio; R.sr = sr; R.alerte = '';
    analyser();
    const n = [0, 0, 0]; for (const h of R.notes) n[h.cls]++;
    const doutes = R.notes.filter((h) => h.doute).length;
    const manque = FRAPPES.filter((f, k) => !n[k]).map((f) => f.n);
    const bilan = n[0] + ' ' + FRAPPES[0].n + ' · ' + n[1] + ' ' + FRAPPES[1].n + ' · ' + n[2] + ' ' + FRAPPES[2].n;
    R.msg = 'VALIDATION · ' + bilan + (manque.length ? ' · ' + manque.join(' / ') + ' NON RECONNU' : ' · LES TROIS SONS SONT RECONNUS') + (doutes ? ' · ' + doutes + ' À VÉRIFIER' : '');
    UI.toast(R.msg);
    B().onglet = 'notes';
  }

  // ---------- correction, brique par brique ----------
  // vélocité d'une note : 0,85 par défaut (1 en batterie) ; elle part dans la pré-écoute, le motif et le fichier .mid
  const velOf = (n) => (n && n.v != null ? n.v : batterie() ? 1 : 0.85);
  function velocite(d) {
    const n = R.notes[R.sel]; if (!n) { UI.toast('TOUCHEZ D’ABORD UNE NOTE'); return; }
    memo(); n.v = Math.max(0.1, Math.min(1, Math.round((velOf(n) + d) * 100) / 100)); jouerUne(n);
  }
  // transposition de toutes les notes ; 0 = revenir aux hauteurs d'origine
  function transposer(d) {
    if (!R.notes.length) { UI.toast('RIEN À TRANSPOSER : ENREGISTREZ D’ABORD'); return; }
    if (batterie()) { UI.toast('BATTERIE : LES FRAPPES NE SE TRANSPOSENT PAS'); return; }
    if (!d && !R.tr) { UI.toast('PAS DE TRANSPOSITION EN COURS'); return; }
    memo();
    const k = d || -R.tr;
    for (const n of R.notes) n.p = Math.max(0, Math.min(127, n.p + k));
    R.tr += k;
    R.msg = 'TRANSPOSÉ ' + (R.tr > 0 ? '+' : '') + R.tr + ' DEMI-TON' + (Math.abs(R.tr) > 1 ? 'S' : '') + (R.tr ? '' : ' · HAUTEURS D’ORIGINE');
    jouerUne(R.notes[R.sel >= 0 ? R.sel : 0]);
  }
  function corriger(a) {
    const n = R.notes[R.sel]; if (!n) { UI.toast('TOUCHEZ D’ABORD UNE NOTE'); return; }
    memo();
    if (a === 'suppr') { R.notes.splice(R.sel, 1); R.sel = Math.min(R.sel, R.notes.length - 1); return; }
    if (batterie()) return;
    if (a === 'tonique') { const k = R.key; let best = n.p, bd = 99; for (let m = n.p - 6; m <= n.p + 6; m++) if (((m - k) % 12 + 12) % 12 === 0 && Math.abs(m - n.p) < bd) { bd = Math.abs(m - n.p); best = m; } n.p = best; }
    else n.p = Math.max(0, Math.min(127, n.p + (+a || 0)));
    n.doute = false; jouerUne(n);
  }
  function frappe(k) { const n = R.notes[R.sel]; if (!n || !batterie()) return; memo(); n.cls = k; n.p = [36, 38, 42][k]; n.doute = false; jouerUne(n); }
  // [JEU] NORMAL / LEGATO / STACCATO : le choix s'applique aussitôt (pré-écoute, motif, .mid) — la prise n'est pas modifiée
  function jeu(v) {
    const b = B(); if (!JEUX.some((x) => x[0] === v) || b.jeu === v) return;
    b.jeu = v; CTRL.saveSoon();
    UI.toast('JEU ' + (JEUX.find((x) => x[0] === v) || [0, v])[1] + (v === 'legato' ? ' · CHAQUE NOTE TIENT JUSQU’À LA SUIVANTE' : v === 'staccato' ? ' · NOTES COURTES ET PIQUÉES' : ' · DURÉES D’ORIGINE'));
    jouerUne(R.notes[R.sel >= 0 ? R.sel : 0]);
  }
  function note(p) { const n = R.notes[R.sel]; if (!n || batterie() || n.p === p) return; memo(); n.p = p; n.doute = false; }
  function choisir(d) {
    if (!R.notes.length) return;
    if (d === 'doute') { const k = R.notes.findIndex((n, j) => j > R.sel && n.doute); R.sel = k >= 0 ? k : R.notes.findIndex((n) => n.doute); if (R.sel < 0) UI.toast('PLUS DE NOTE DOUTEUSE'); return; }
    R.sel = ((R.sel < 0 ? 0 : R.sel + (+d || 0)) % R.notes.length + R.notes.length) % R.notes.length; jouerUne(R.notes[R.sel]);
  }
  function jouerUne(n) {
    const c = TB.ctx; if (!c || !n) return; const t = c.currentTime + 0.02;
    if (batterie()) { TB.hit(FRAPPES[n.cls].piste, velOf(n), 0, t); return; }
    const i = B().piste; TB.noteOn(i, n.p, velOf(n), t); TB.noteOff(i, n.p, t + Math.min(1.2, Math.max(0.12, dureeDe(n))));
  }

  // ---------- pré-écoute : notes programmées sur l'horloge audio, 150 ms à l'avance (comme le séquenceur) ----------
  function pistesJouees() { return batterie() ? FRAPPES.map((f) => f.piste) : [B().piste]; }
  function ecouter() {
    if (R.ecoute) { stopEcoute(); return; }
    const c = TB.ctx; if (!c || !R.notes.length) { UI.toast('RIEN À ÉCOUTER : ENREGISTREZ D’ABORD'); return; }
    const garde = pistesJouees(), muets = [];
    if (TB.playing) for (let j = 0; j < 8; j++) if (!garde.includes(j)) { const T = TB.S.pat.t[j]; muets.push([j, T.mute]); T.mute = 1; }
    R.ecoute = { t0: c.currentTime + 0.12, k: 0, muets, liste: R.notes.slice().sort((a, b) => a.t - b.t), fin: c.currentTime + 0.12 + duree(), loop: !!B().boucle };
  }
  function programmer() {
    const e = R.ecoute, c = TB.ctx; if (!e || !c) return;
    while (e.k < e.liste.length && e.t0 + e.liste[e.k].t < c.currentTime + 0.15) {
      const n = e.liste[e.k++], t = e.t0 + n.t, v = velOf(n) * (n.doute ? 0.8 : 1);
      if (batterie()) TB.hit(FRAPPES[n.cls].piste, v, 0, t);
      else { const i = B().piste; TB.noteOn(i, n.p, v, t); TB.noteOff(i, n.p, t + dureeDe(n) * 0.97); }
    }
    // [BOUCLE] la prise se rejoue tant qu'on ne l'arrête pas (le tour suivant est programmé à l'avance, comme la lecture)
    if (c.currentTime > e.fin + 0.3) {
      if (e.loop) { e.t0 += duree(); e.fin += duree(); e.k = 0; }
      else stopEcoute();
    }
  }
  function stopEcoute() {
    const e = R.ecoute; if (!e) return; R.ecoute = null;
    for (const [j, m] of e.muets) TB.S.pat.t[j].mute = m;
    if (!batterie() && TB.ctx) { const i = B().piste; for (const n of e.liste) TB.noteOff(i, n.p); }
  }

  // ---------- vers le motif de la piste, et fichier .mid ----------
  function versMotif() {
    if (!R.notes.length) { UI.toast('RIEN À ÉCRIRE : ENREGISTREZ D’ABORD'); return; }
    const b = B(), bpm = TB.S.bpm || 120;
    const ecrire = (i, liste, nt) => {
      const T = TB.S.pat.t[i], dur = 60 / bpm / 4 * CTRL.DIVS[T.div] / CTRL.MULS[T.mul];
      let perdus = 0; for (const st of T.s) { st.on = 0; delete st.sm; }
      for (const n of liste) {
        const k = Math.round(n.t / dur); if (k >= T.s.length) { perdus++; continue; }
        Object.assign(T.s[k], { on: 1, acc: velOf(n) >= 0.85 ? 1 : 0, rat: 1, pr: 0, odds: 0, nt: nt(n), gt: Math.max(0.25, Math.round(dureeDe(n) / dur * 4) / 4) });
      }
      T.len = Math.max(1, Math.min(T.s.length, Math.round(duree() / dur)));
      CTRL.emit('pattern', i); return perdus;
    };
    let perdus = 0;
    if (b.role === 'batterie') FRAPPES.forEach((f, k) => { perdus += ecrire(f.piste, R.notes.filter((n) => n.cls === k), () => 0); });
    else { const i = b.piste, kv = ETAT.kit.v[i]; perdus = ecrire(i, R.notes, (n) => n.p - kv.root - TB.transpose.get() - TB.transpose.motif(i)); }
    TB.commit(); TB.save();
    UI.toast(R.notes.length - perdus + ' NOTES SUR ' + (b.role === 'batterie' ? 'T1, T3 ET T4' : 'LE MOTIF DE T' + (b.piste + 1)) + (perdus ? ' · ' + perdus + ' AU-DELÀ DE 64 PAS' : '') + ' · ↶ DU HAUT POUR ANNULER');
  }
  function b64(u) { let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); }
  async function exporterMid() {
    if (!R.notes.length) { UI.toast('RIEN À EXPORTER : ENREGISTREZ D’ABORD'); return; }
    const b = B(), d = new Date(), z = (x) => String(x).padStart(2, '0');
    const nom = 'FREDONNE-' + b.role.toUpperCase() + '-' + d.getFullYear() + z(d.getMonth() + 1) + z(d.getDate()) + '-' + z(d.getHours()) + z(d.getMinutes()) + '.mid';
    const bytes = FM().encodeMidi(R.notes.map((n) => ({ t: n.t, d: dureeDe(n), p: n.p, v: velOf(n) })), TB.S.bpm || 120);
    const FS = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.Filesystem;
    if (FS) {
      try { await FS.writeFile({ path: 'TAMBOUR/MIDI/' + nom, data: b64(bytes), directory: 'DOCUMENTS', recursive: true }); UI.toast('ENREGISTRÉ : TAMBOUR/MIDI/' + nom); }
      catch (e) { UI.toast('FICHIER IMPOSSIBLE : ' + String(e.message || e).toUpperCase()); }
      return;
    }
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([bytes], { type: 'audio/midi' })); a.download = nom;
    document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
  }

  // ---------- fichier .json : les notes et le brief, sans l'audio (léger, relisible ailleurs) ----------
  const FJ = { input: null };
  function jsonTxt() {
    const b = B();
    return JSON.stringify({
      format: 'tambour5-fredonne', version: 1, date: new Date().toISOString(), bpm: TB.S.bpm || 120,
      brief: { role: b.role, piste: b.piste, racine: b.racine, gamme: b.gamme, oct: b.oct, mesures: b.mesures },
      key: R.key, scale: R.scale,
      notes: R.notes.map((n) => Object.assign({ t: +n.t.toFixed(4), d: +n.d.toFixed(4), p: n.p },
        n.cls != null ? { cls: n.cls } : {}, n.v != null ? { v: n.v } : {}, n.doute ? { doute: 1 } : {}))
    }, null, 1);
  }
  async function exporterJson() {
    if (!R.notes.length) { UI.toast('RIEN À ENREGISTRER : ENREGISTREZ D’ABORD'); return; }
    const b = B(), d = new Date(), z = (x) => String(x).padStart(2, '0');
    const nom = 'FREDONNE-' + b.role.toUpperCase() + '-' + d.getFullYear() + z(d.getMonth() + 1) + z(d.getDate()) + '-' + z(d.getHours()) + z(d.getMinutes()) + '.json';
    const txt = jsonTxt();
    const FS = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.Filesystem;
    if (FS) {
      try { await FS.writeFile({ path: 'TAMBOUR/FREDONNE/' + nom, data: b64(new TextEncoder().encode(txt)), directory: 'DOCUMENTS', recursive: true }); UI.toast('ENREGISTRÉ : TAMBOUR/FREDONNE/' + nom); }
      catch (e) { UI.toast('FICHIER IMPOSSIBLE : ' + String(e.message || e).toUpperCase()); }
      return;
    }
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([txt], { type: 'application/json' })); a.download = nom;
    document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
  }
  function importerJson(txt) {
    let j;
    try { j = JSON.parse(txt); } catch (e) { UI.toast('FICHIER .JSON ILLISIBLE'); return; }
    if (!j || j.format !== 'tambour5-fredonne' || !Array.isArray(j.notes)) { UI.toast('CE FICHIER N’EST PAS UN FREDONNE .JSON'); return; }
    stopEcoute(); memo();
    const b = B(), br = j.brief && typeof j.brief === 'object' ? j.brief : {};
    if (ROLES.some((r) => r[0] === br.role)) b.role = br.role;
    if (br.piste != null) b.piste = Math.max(4, Math.min(7, +br.piste | 0));
    if (br.racine != null) b.racine = Math.max(-1, Math.min(11, +br.racine | 0));
    if (GAMMES.some((g) => g[0] === br.gamme)) b.gamme = br.gamme;
    if (br.oct != null) b.oct = Math.max(-2, Math.min(2, +br.oct | 0));
    if (MESURES.includes(+br.mesures)) b.mesures = +br.mesures;
    R.key = Math.max(0, Math.min(11, +j.key | 0)); R.scale = GAMMES.some((g) => g[0] === j.scale) ? j.scale : 'maj';
    R.notes = j.notes.map((n) => {
      const o = { t: Math.max(0, +n.t || 0), d: Math.max(0.05, +n.d || 0.1), p: Math.max(0, Math.min(127, Math.round(+n.p || 0))) };
      if (n.cls != null) o.cls = Math.max(0, Math.min(2, +n.cls | 0));
      if (n.v != null) o.v = Math.max(0.1, Math.min(1, +n.v));
      if (n.doute) o.doute = 1;
      return o;
    });
    R.sel = R.notes.length ? 0 : -1; R.tr = 0; R.audio = null; R.courbe = []; R.alerte = '';
    R.msg = 'IMPORTÉ · ' + R.notes.length + ' NOTES · ' + NOMS()[R.key] + ' ' + (GAMMES.find((g) => g[0] === R.scale) || ['', R.scale])[1];
  }
  // ---------- commandes CTRL « fre:… » ----------
  let sortir = null;   // sortie du mode FREDONNE (croix) : fournie par l'écran hôte (SAMPLER ou 4 PISTES)
  CTRL.ext('fre', {
    fire(r, on) {
      if (on === false) return;
      const n = r.arg, a = r.arg2, b = B();
      if (n === 'rec') { if (CAL.on) { UI.toast('CALIBRAGE EN COURS · TOUCHEZ « CALIBRER » POUR ARRÊTER'); return; } enregistrer(); }
      else if (n === 'ecoute') ecouter();
      else if (n === 'annuler') annuler();
      else if (n === 'retablir') retablir();
      else if (n === 'motif') versMotif();
      else if (n === 'mid') exporterMid();
      else if (n === 'onglet') { if (ONGLETS.some((o) => o[0] === a)) b.onglet = a; }
      else if (n === 'role') { if (ROLES.some((x) => x[0] === a) && a !== b.role) { stopEcoute(); b.role = a; sonDeBase(b.piste, a); reanalyser(); } }
      else if (n === 'piste') { stopEcoute(); b.piste = Math.max(4, Math.min(7, +a | 0)); sonDeBase(b.piste, b.role); }
      else if (n === 'son') sonSuivant();
      else if (n === 'racine') { b.racine = a === 'auto' ? -1 : (((b.racine < 0 ? (R.key | 0) : b.racine) + (+a || 0)) % 12 + 12) % 12; if (!batterie()) reanalyser(); }
      else if (n === 'gamme') { if (GAMMES.some((x) => x[0] === a)) { b.gamme = a; if (!batterie()) reanalyser(); } }
      else if (n === 'oct') { b.oct = Math.max(-2, Math.min(2, b.oct + (+a || 0))); if (!batterie()) reanalyser(); }
      else if (n === 'mesures') { if (MESURES.includes(+a)) b.mesures = +a; }
      else if (n === 'gain') { const g = +a; if (GAINS.includes(g)) { b.gain = g; if (M.gain) M.gain.gain.value = g; } }
      else if (n === 'entree') entreeSuivante();
      else if (n === 'tester') tester();
      else if (n === 'calibrer') calibrer();
      else if (n === 'etalon') { if (a === 'oubli') oublierEtalon(); else etalonner(Math.max(0, Math.min(2, +a | 0))); }
      else if (n === 'sel') choisir(a);
      else if (n === 'note') corriger(a);
      else if (n === 'frappe') frappe(Math.max(0, Math.min(2, +a | 0)));
      else if (n === 'vel') velocite(a === '+1' ? 0.1 : -0.1);
      else if (n === 'transp') transposer(+a || 0);
      else if (n === 'boucle') { b.boucle = b.boucle ? 0 : 1; if (R.ecoute) R.ecoute.loop = !!b.boucle; UI.toast('BOUCLE ' + (b.boucle ? 'OUI' : 'NON')); }
      else if (n === 'jeu') jeu(a);
      else if (n === 'json') { if (a === 'open') { if (FJ.input) FJ.input.click(); else UI.toast('IMPORT IMPOSSIBLE ICI'); } else exporterJson(); }
      else if (n === 'quitter' && typeof sortir === 'function') sortir();
    },
    label(r) {
      const n = r.arg, a = r.arg2;
      const L = { rec: 'ENREGISTRER / ARRÊTER', ecoute: 'ÉCOUTER', annuler: 'ANNULER', retablir: 'RÉTABLIR', motif: 'VERS LE MOTIF', mid: 'FICHIER .MID', son: 'SON SUIVANT DE LA PISTE', entree: 'ENTRÉE SUIVANTE', tester: 'TESTER LE MICRO', calibrer: 'CALIBRER LES SONS (BD, SN, HH)', quitter: 'SORTIR DE FREDONNE' };
      if (L[n]) return 'FREDONNE · ' + L[n];
      if (n === 'onglet') return 'FREDONNE · ' + ((ONGLETS.find((x) => x[0] === a) || [0, a])[1]);
      if (n === 'role') return 'FREDONNE · RÔLE ' + ((ROLES.find((x) => x[0] === a) || [0, a])[1]);
      if (n === 'piste') return 'FREDONNE · PISTE T' + ((+a | 0) + 1);
      if (n === 'racine') return 'FREDONNE · RACINE ' + (a === 'auto' ? 'AUTO' : a === '+1' ? '+1' : '−1');
      if (n === 'gamme') return 'FREDONNE · GAMME ' + ((GAMMES.find((x) => x[0] === a) || [0, a])[1]);
      if (n === 'oct') return 'FREDONNE · OCTAVE ' + (+a > 0 ? '+' : '−');
      if (n === 'mesures') return 'FREDONNE · ' + a + ' MESURE(S)';
      if (n === 'gain') return 'FREDONNE · GAIN ×' + a;
      if (n === 'etalon') return 'FREDONNE · ' + (a === 'oubli' ? 'OUBLIER LES SONS APPRIS' : 'PRISE = ' + (FRAPPES[+a | 0] || FRAPPES[0]).l);
      if (n === 'sel') return 'FREDONNE · ' + (a === 'doute' ? 'NOTE DOUTEUSE SUIVANTE' : +a > 0 ? 'NOTE SUIVANTE' : 'NOTE PRÉCÉDENTE');
      if (n === 'note') return 'FREDONNE · NOTE ' + ({ tonique: 'TONIQUE', suppr: 'SUPPRIMER' }[a] || a);
      if (n === 'frappe') return 'FREDONNE · ' + (FRAPPES[+a | 0] || FRAPPES[0]).l;
      if (n === 'vel') return 'FREDONNE · VÉLOCITÉ ' + (a === '+1' ? '+' : '−');
      if (n === 'transp') return 'FREDONNE · TRANSPOSER ' + (a == null || a === '0' ? '(ORIGINE)' : a);
      if (n === 'boucle') return 'FREDONNE · BOUCLE';
      if (n === 'jeu') return 'FREDONNE · JEU ' + ((JEUX.find((x) => x[0] === a) || [0, a])[1]);
      if (n === 'json') return 'FREDONNE · FICHIER .JSON';
      if (n === 'fichier') return 'FREDONNE · FICHIER .MID / .JSON';
      return 'FREDONNE';
    }
  });

  // ---------- dessin : forme d'onde, grille, notes (douteuses en orange), courbe en direct ----------
  function couleurs(el) { const s = getComputedStyle(el), v = (k, d) => (s.getPropertyValue(k) || '').trim() || d;
    return { fond: v('--tb-wave-bg', '#111'), ligne: v('--tb-line', '#444'), faint: v('--tb-faint', '#333'), ink: v('--tb-ink', '#eee'), ok: v('--tb-vert', '#7c6'), doute: v('--tb-orange', '#e84'), sel: v('--tb-jaune', '#ee4'), courbe: v('--tb-magenta', '#e4c'), onde: v('--tb-wave-off', '#555') }; }
  function dessiner(cv, C) {
    const r = cv.getBoundingClientRect(), dpr = window.devicePixelRatio || 1, W = Math.max(10, Math.round(r.width * dpr)), H = Math.max(10, Math.round(r.height * dpr));
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    const g = cv.getContext('2d'); if (!g) return;
    const D = duree(), X = (t) => t / D * W;
    g.fillStyle = C.fond; g.fillRect(0, 0, W, H);
    for (let k = 0; k <= B().mesures * 4; k++) { g.fillStyle = k % 4 ? C.faint : C.ligne; g.fillRect(Math.round(X(k * spb())), 0, k % 4 ? 1 : 2, H); }
    if (R.audio) {
      g.fillStyle = C.onde; const n = R.audio.length, per = Math.max(1, Math.floor(R.sr * D / W));
      for (let x = 0; x < W; x++) { const a = x * per; if (a >= n) break; let m = 0; for (let j = a; j < Math.min(n, a + per); j += 4) m = Math.max(m, Math.abs(R.audio[j])); const h = Math.min(1, m) * H * 0.45; g.fillRect(x, H / 2 - h, 1, 2 * h); }
    }
    const bat = batterie(), N = R.notes;
    let lo = 48, hi = 72;
    if (!bat && N.length) { lo = Math.min(...N.map((n) => n.p)) - 3; hi = Math.max(...N.map((n) => n.p)) + 3; }
    const Y = (p) => H - (p - lo + 0.5) / (hi - lo + 1) * H, rh = Math.max(8 * dpr, H / (hi - lo + 1));
    g.font = '700 ' + Math.round(14 * dpr) + 'px ' + (getComputedStyle(cv).fontFamily || 'monospace');
    N.forEach((n, j) => {
      const x = X(n.t), w = Math.max(5 * dpr, X(dureeDe(n)) - 2), y = bat ? (2 - n.cls + 0.5) / 3 * H - rh / 2 : Y(n.p) - rh / 2;
      g.fillStyle = n.doute ? C.doute : C.ok; g.fillRect(x, y, w, rh);
      if (j === R.sel) { g.strokeStyle = C.sel; g.lineWidth = 3 * dpr; g.strokeRect(x - 2 * dpr, y - 2 * dpr, w + 4 * dpr, rh + 4 * dpr); }
      g.fillStyle = C.ink; g.fillText(bat ? FRAPPES[n.cls].n : nomN(n.p), x + 2 * dpr, Math.max(14 * dpr, y - 4 * dpr));
    });
    if (bat) { g.fillStyle = C.ink; FRAPPES.forEach((f, k) => g.fillText(f.n, 4 * dpr, (2 - k + 0.5) / 3 * H + 5 * dpr)); }
    if (R.rec && R.courbe.length) {
      const pts = R.courbe.filter((q) => q.m != null), cl = pts.length ? Math.min(...pts.map((q) => q.m)) - 3 : 48, ch = pts.length ? Math.max(...pts.map((q) => q.m)) + 3 : 72;
      g.strokeStyle = C.courbe; g.lineWidth = 3 * dpr; g.beginPath(); let up = true;
      for (const q of R.courbe) { if (q.m == null) { up = true; continue; } const x = X(q.t), y = H - (q.m - cl) / Math.max(1, ch - cl) * H; if (up) g.moveTo(x, y); else g.lineTo(x, y); up = false; }
      g.stroke();
    }
    const c = TB.ctx, cur = R.rec && c ? c.currentTime - R.rec.t0 : R.ecoute && c ? c.currentTime - R.ecoute.t0 : null;
    if (cur != null && cur >= 0) { g.fillStyle = C.sel; g.fillRect(Math.round(X(cur)), 0, 2 * dpr, H); }
    // [DÉCOMPTE] gros chiffre au centre de la toile pendant la mesure de clics, pour le voir même sans le son
    if (R.rec && c && cur != null && cur < 0) {
      const n = Math.max(1, Math.min(4, Math.ceil((R.rec.t0 - c.currentTime) / (R.rec.sp || spb()))));
      g.save();
      g.fillStyle = C.fond; g.globalAlpha = 0.72; g.fillRect(0, H * 0.2, W, H * 0.6);
      g.globalAlpha = 1; g.fillStyle = C.sel; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.font = '900 ' + Math.round(Math.min(W, H) * 0.3) + 'px ' + (getComputedStyle(cv).fontFamily || 'monospace');
      g.fillText(String(n), W / 2, H / 2);
      g.font = '700 ' + Math.round(14 * dpr) + 'px ' + (getComputedStyle(cv).fontFamily || 'monospace');
      g.fillText('DÉCOMPTE · PRÉPAREZ-VOUS', W / 2, H * 0.29);
      g.restore();
    }
    if (!R.audio && !R.rec) { g.fillStyle = C.ink; g.font = Math.round(16 * dpr) + 'px ' + (getComputedStyle(cv).fontFamily || 'monospace'); g.fillText('● ENREGISTRER : DÉCOMPTE D’UNE MESURE, PUIS CHANTEZ', 12 * dpr, H / 2); }
  }

  // ---------- la vue ----------
  function vue(o) {
    sortir = o && typeof o.quitter === 'function' ? o.quitter : null;
    const { h } = UI;
    const lab = (t) => h('span', { class: 'fre-lab' }, t);
    const ligne = (...k) => h('div', { class: 'fre-l' }, ...k);
    // haut : actions, état, vumètre, onglets
    const actions = KIT.boutons([
      { n: '● ENREGISTRER', id: 'fre:rec', tap: () => CTRL.fire('fre:rec'), on: () => !!R.rec },
      { n: '▶ ÉCOUTER', id: 'fre:ecoute', tap: () => CTRL.fire('fre:ecoute'), on: () => !!R.ecoute },
      { n: '↶', aria: 'ANNULER (FREDONNE)', id: 'fre:annuler', tap: () => CTRL.fire('fre:annuler') },
      { n: '↷', aria: 'RÉTABLIR (FREDONNE)', id: 'fre:retablir', tap: () => CTRL.fire('fre:retablir') },
      { n: '→ MOTIF', aria: 'VERS LE MOTIF DE LA PISTE', id: 'fre:motif', tap: () => CTRL.fire('fre:motif') },
      { n: 'EXPORTER .MID', aria: 'EXPORTER EN .MID', id: 'fre:mid', tap: () => CTRL.fire('fre:mid') },
      { n: 'EXPORTER .JSON', aria: 'ENREGISTRER EN .JSON', id: 'fre:json:save', tap: () => CTRL.fire('fre:json:save') },
      { n: 'OUVRIR .JSON', aria: 'OUVRIR UN FICHIER .JSON', id: 'fre:json:open', tap: () => CTRL.fire('fre:json:open') }], { cls: 'fre-actions' });
    const etat = h('div', { class: 'fre-etat' }), alerte = h('div', { class: 'fre-alerte' });
    // croix de sortie du mode FREDONNE : referme la vue et rend la main à l'écran qui l'a ouverte
    const quitterB = h('button', { class: 'fre-x', type: 'button', 'aria-label': 'SORTIR DE FREDONNE', title: 'SORTIR DE FREDONNE' }, '✕');
    UI.press(quitterB, { tap: () => CTRL.fire('fre:quitter'), id: 'fre:quitter' });
    const vuIn = h('div', { class: 'fre-vu-in' }), vu = h('div', { class: 'fre-vu' }, vuIn);
    const onglets = KIT.puces(ONGLETS.map(([v, n]) => ({ n, v, id: 'fre:onglet:' + v })), () => B().onglet, (v) => CTRL.fire('fre:onglet:' + v), { cls: 'fre-onglets' });
    // BRIEF
    const roles = KIT.puces(ROLES.map(([v, n]) => ({ n, v, id: 'fre:role:' + v })), () => B().role, (v) => CTRL.fire('fre:role:' + v));
    const pistes = KIT.puces([4, 5, 6, 7].map((i) => ({ n: 'T' + (i + 1), v: i, id: 'fre:piste:' + i })), () => B().piste, (v) => CTRL.fire('fre:piste:' + v));
    const sonT = h('span', { class: 'fre-val' });
    const son = KIT.boutons([{ n: 'SON ↻', aria: 'SON SUIVANT DE LA PISTE', id: 'fre:son', tap: () => CTRL.fire('fre:son') }]);
    const racT = h('span', { class: 'fre-val' });
    const racine = KIT.boutons([{ n: '◀', id: 'fre:racine:-1', tap: () => CTRL.fire('fre:racine:-1') }, { n: '▶', id: 'fre:racine:+1', tap: () => CTRL.fire('fre:racine:+1') },
      { n: 'AUTO', id: 'fre:racine:auto', tap: () => CTRL.fire('fre:racine:auto'), on: () => B().racine < 0 }]);
    const gammes = KIT.puces(GAMMES.map(([v, n]) => ({ n, v, id: 'fre:gamme:' + v })), () => B().gamme, (v) => CTRL.fire('fre:gamme:' + v));
    const octT = h('span', { class: 'fre-val' });
    const oct = KIT.boutons([{ n: '−', aria: 'OCTAVE −', id: 'fre:oct:-1', tap: () => CTRL.fire('fre:oct:-1') }, { n: '+', aria: 'OCTAVE +', id: 'fre:oct:+1', tap: () => CTRL.fire('fre:oct:+1') }]);
    const mesures = KIT.puces(MESURES.map((m) => ({ n: String(m), v: m, id: 'fre:mesures:' + m })), () => B().mesures, (v) => CTRL.fire('fre:mesures:' + v));
    const bMel = [ligne(lab('PISTE'), pistes.el, sonT, son.el), ligne(lab('RACINE'), racT, racine.el, lab('OCTAVE'), octT, oct.el), ligne(lab('GAMME'), gammes.el)];
    const bBat = [ligne(lab('PISTES'), h('span', { class: 'fre-val fre-large' }, 'GROSSE CAISSE T1 · CAISSE CLAIRE T3 · CHARLESTON T4'))];
    const pBrief = h('div', { class: 'fre-p fre-brief' }, ligne(lab('RÔLE'), roles.el), ...bMel, ...bBat, ligne(lab('MESURES'), mesures.el));
    // NOTES
    const cv = h('canvas', { class: 'fre-cv' });
    const corr = KIT.boutons([
      { n: '◀', id: 'fre:sel:-1', tap: () => CTRL.fire('fre:sel:-1') }, { n: '▶', id: 'fre:sel:+1', tap: () => CTRL.fire('fre:sel:+1') },
      { n: 'DOUTE →', aria: 'NOTE DOUTEUSE SUIVANTE', id: 'fre:sel:doute', tap: () => CTRL.fire('fre:sel:doute') },
      { n: '−1', id: 'fre:note:-1', tap: () => CTRL.fire('fre:note:-1') }, { n: '+1', id: 'fre:note:+1', tap: () => CTRL.fire('fre:note:+1') },
      { n: '−12', id: 'fre:note:-12', tap: () => CTRL.fire('fre:note:-12') }, { n: '+12', id: 'fre:note:+12', tap: () => CTRL.fire('fre:note:+12') },
      { n: 'TONIQUE', id: 'fre:note:tonique', tap: () => CTRL.fire('fre:note:tonique') }, { n: 'SUPPR.', aria: 'SUPPRIMER LA NOTE', id: 'fre:note:suppr', tap: () => CTRL.fire('fre:note:suppr') }], { cls: 'fre-corr' });
    const frappes = KIT.boutons([
      { n: '◀', id: 'fre:sel:-1', tap: () => CTRL.fire('fre:sel:-1') }, { n: '▶', id: 'fre:sel:+1', tap: () => CTRL.fire('fre:sel:+1') },
      { n: 'DOUTE →', aria: 'COUP DOUTEUX SUIVANT', id: 'fre:sel:doute', tap: () => CTRL.fire('fre:sel:doute') },
      ...FRAPPES.map((f, k) => ({ n: f.n, aria: f.l, id: 'fre:frappe:' + k, tap: () => CTRL.fire('fre:frappe:' + k), on: () => { const n = R.notes[R.sel]; return !!n && n.cls === k; } })),
      { n: 'SUPPR.', aria: 'SUPPRIMER LE COUP', id: 'fre:note:suppr', tap: () => CTRL.fire('fre:note:suppr') }], { cls: 'fre-corr' });
    const kb = KIT.clavier({ piste: () => B().piste, titre: () => 'T' + (B().piste + 1) + ' · LA TOUCHE JOUÉE CORRIGE LA NOTE CHOISIE', note: (p) => note(p) });
    // [VÉLOCITÉ / TOUT / BOUCLE] la note choisie a sa vélocité ; TOUT transpose l'ensemble ; BOUCLE rejoue la prise
    const velT = h('span', { class: 'fre-val' });
    const velB = KIT.boutons([{ n: '−', aria: 'BAISSER LA VÉLOCITÉ DE LA NOTE CHOISIE', id: 'fre:vel:-1', tap: () => CTRL.fire('fre:vel:-1') },
      { n: '+', aria: 'MONTER LA VÉLOCITÉ DE LA NOTE CHOISIE', id: 'fre:vel:+1', tap: () => CTRL.fire('fre:vel:+1') }]);
    const boucleB = KIT.boutons([{ n: 'BOUCLE', aria: 'REJOUER LA PRISE EN BOUCLE', id: 'fre:boucle', tap: () => CTRL.fire('fre:boucle'), on: () => !!B().boucle }]);
    // transposition directe : plus de menu déroulant, quatre pas et le retour à l'origine
    const transpo = KIT.boutons([
      { n: '−12', aria: 'TRANSPOSER DE −12 DEMI-TONS', id: 'fre:transp:-12', tap: () => CTRL.fire('fre:transp:-12') },
      { n: '−1', aria: 'TRANSPOSER DE −1 DEMI-TON', id: 'fre:transp:-1', tap: () => CTRL.fire('fre:transp:-1') },
      { n: '+1', aria: 'TRANSPOSER DE +1 DEMI-TON', id: 'fre:transp:+1', tap: () => CTRL.fire('fre:transp:+1') },
      { n: '+12', aria: 'TRANSPOSER DE +12 DEMI-TONS', id: 'fre:transp:+12', tap: () => CTRL.fire('fre:transp:+12') },
      { n: '0', aria: 'REVENIR AUX HAUTEURS D’ORIGINE', id: 'fre:transp:0', tap: () => CTRL.fire('fre:transp:0') }]);
    // [JEU] NORMAL / LEGATO / STACCATO : la façon dont les notes se tiennent (pré-écoute, motif et fichier .mid)
    const jeux = KIT.puces(JEUX.map(([v, n]) => ({ n, v, id: 'fre:jeu:' + v, aria: 'JEU ' + n })), () => B().jeu, (v) => CTRL.fire('fre:jeu:' + v));
    const regl = h('div', { class: 'fre-l' }, h('span', { class: 'fre-lab sm' }, 'JEU'), jeux.el,
      h('span', { class: 'fre-lab sm' }, 'VÉLOCITÉ'), velT, velB.el, boucleB.el,
      h('span', { class: 'fre-lab sm' }, 'TRANSPO'), transpo.el);
    // point clair sur les trois jeux : la prise n'est jamais modifiée, seuls la pré-écoute, le motif et le .mid changent
    const aideJeu = h('div', { class: 'fre-aide' }, 'JEU · NORMAL : garde la durée mesurée. LEGATO : chaque note tient jusqu’au début de la suivante. STACCATO : note piquée, environ un tiers de la durée (45 ms minimum). LE JEU NE MODIFIE PAS LA PRISE, IL S’APPLIQUE À LA PRÉ-ÉCOUTE, AU MOTIF ET AU .MID.');
    // fichier .json : l'entrée de fichier reste cachée ; le bouton .JSON du haut ouvre le choix
    const fj = h('input', { type: 'file', accept: '.json,application/json', style: 'display:none', 'aria-label': 'Ouvrir un fichier FREDONNE .json' });
    fj.addEventListener('change', () => {
      const f = fj.files && fj.files[0]; if (!f) return;
      const rd = new FileReader(); rd.onload = () => { importerJson(String(rd.result)); fj.value = ''; }; rd.readAsText(f);
    });
    FJ.input = fj;
    const pNotes = h('div', { class: 'fre-p fre-notes' }, cv, regl, aideJeu, corr.el, frappes.el, kb.el, fj);
    // MICRO
    const entT = h('span', { class: 'fre-val fre-large' });
    const entree = KIT.boutons([{ n: 'ENTRÉE ↻', aria: 'ENTRÉE SUIVANTE', id: 'fre:entree', tap: () => CTRL.fire('fre:entree') }, { n: 'TESTER', id: 'fre:tester', tap: () => CTRL.fire('fre:tester'), on: () => M.test }]);
    const gains = KIT.puces(GAINS.map((g) => ({ n: '×' + g, v: g, id: 'fre:gain:' + g })), () => B().gain, (v) => CTRL.fire('fre:gain:' + v));
    const etalT = h('span', { class: 'fre-val fre-large' });
    // [CALIBRAGE] une seule touche : test micro, une prise par son, puis une prise de validation
    const calB = KIT.boutons([{ n: '◉ CALIBRER', aria: 'CALIBRER LES TROIS SONS : GROSSE CAISSE, CAISSE CLAIRE, CHARLESTON', id: 'fre:calibrer', tap: () => CTRL.fire('fre:calibrer'), on: () => !!CAL.on }]);
    const etal = KIT.boutons([...FRAPPES.map((f, k) => ({ n: 'PRISE = ' + f.n, aria: 'LA DERNIÈRE PRISE NE CONTIENT QUE DES ' + f.l + 'S', id: 'fre:etalon:' + k, tap: () => CTRL.fire('fre:etalon:' + k) })),
      { n: 'OUBLIER', aria: 'OUBLIER LES SONS APPRIS', id: 'fre:etalon:oubli', tap: () => CTRL.fire('fre:etalon:oubli') }]);
    const lEtal = [ligne(lab('VOS SONS'), etalT), ligne(calB.el), ligne(etal.el),
      h('div', { class: 'fre-aide' }, 'CALIBRER ENCHAÎNE LE TEST MICRO, UNE PRISE PAR SON — GROSSE CAISSE (BD), CAISSE CLAIRE (SN), CHARLESTON (HH) — PUIS UNE PRISE DE VALIDATION QUI DIT SI LES TROIS SONS SONT RECONNUS. À LA MAIN : UNE PRISE AVEC UN SEUL SON, PUIS « PRISE = GC ».')];
    const pMicro = h('div', { class: 'fre-p fre-micro' }, ligne(lab('ENTRÉE'), entT), ligne(entree.el), ligne(lab('GAIN'), gains.el),
      h('div', { class: 'fre-aide' }, 'AUTO PREND LE MICRO EXTERNE (USB, BLUETOOTH PAR UN ADAPTATEUR) S’IL Y EN A UN, SINON LE MICRO DE L’IPAD. SI LE LAVALIER EST DÉBRANCHÉ, LE MICRO DE L’IPAD PREND LE RELAIS (LE CHOIX REVIENT À AUTO) ; REBRANCHÉ, IL REPREND À LA PRISE SUIVANTE. PENDANT LA PRISE AU MICRO EXTERNE, IOS ENVOIE LE SON VERS LA SORTIE CASQUE DE CET APPAREIL. LE VUMÈTRE DOIT RESTER DANS LE VERT : ROUGE = SATURATION.'),
      ...lEtal);
    const panneaux = { brief: pBrief, notes: pNotes, micro: pMicro };
    const el = h('div', { class: 'ech-v ech-v7 fre' }, actions.el, h('div', { class: 'fre-l fre-haut' }, etat, vu, quitterB), alerte, onglets.el, pBrief, pNotes, pMicro);
    // toucher la toile : choisir la note la plus proche
    UI.press(cv, { tap: (e) => {
      if (!R.notes.length || !e) return; const rc = cv.getBoundingClientRect(), t = (e.clientX - rc.left) / rc.width * duree();
      let best = -1, bd = 1e9; R.notes.forEach((n, j) => { const d = t < n.t ? n.t - t : t > n.t + n.d ? t - n.t - n.d : 0; if (d < bd) { bd = d; best = j; } });
      R.sel = best; jouerUne(R.notes[best]);
    }, id: 'fre:sel:+1' });
    let C = null, sig = '';
    const all = [actions, onglets, roles, pistes, son, racine, gammes, oct, mesures, corr, frappes, kb, entree, gains, calB, etal, velB, boucleB, transpo, jeux];
    entrees();
    return {
      el,
      sync() {
        if (!C) C = couleurs(el);
        if (M.an) mesurer();
        if (R.rec) enDirect(); if (R.ecoute) programmer();
        const b = B(), bat = b.role === 'batterie', o = b.onglet;
        // [ENTRÉE] la liste des périphériques change (dongle branché, autorisation accordée) : on la relit, et si
        // le choix mémorisé a disparu, on repasse à AUTO (micro de l'iPad) sans attendre le prochain TESTER.
        if (o === 'micro' && Date.now() - (M.tEntrees || 0) > 2500) {
          M.tEntrees = Date.now();
          entrees().then((L) => {
            const bb = B();
            if (bb.entree === 'auto' || !L.length || entreeTrouvee(L, bb.entree, bb.entreeNom)) return;
            // n'agir que si iPadOS donne des libellés réels : avant l'autorisation, tout s'appelle « ENTRÉE AUDIO »
            if (L.some((x) => x.label && x.label !== 'ENTRÉE AUDIO') && basculerAuto()) UI.toast('MICRO EXTERNE DÉBRANCHÉ · MICRO iPAD');
          });
        }
        // [ENTRÉE] l'entrée RÉELLE côté iOS peut changer sans nous : on relit la route native (même sans flux WebKit).
        if (o === 'micro' && Date.now() - (M.tEtat || 0) > 1200) {
          M.tEtat = Date.now();
          etatNatif().then((e) => etatMicroNatif(e));
        }
        const s = [bat ? 1 : 0, o].join('|');
        if (s !== sig) {
          sig = s;
          for (const k in panneaux) KIT.cls(panneaux[k], 'cache', k !== o);
          for (const x of bMel) KIT.cls(x, 'cache', bat); for (const x of bBat) KIT.cls(x, 'cache', !bat);
          for (const x of lEtal) KIT.cls(x, 'cache', !bat);
          KIT.cls(corr.el, 'cache', bat); KIT.cls(frappes.el, 'cache', !bat); KIT.cls(kb.el, 'cache', bat);
        }
        KIT.txt(etat, R.msg || 'BRIEF, PUIS ● ENREGISTRER · ' + Math.round(TB.S.bpm || 120) + ' BPM');
        KIT.txt(alerte, R.crete >= 0.98 && (R.rec || M.test) ? 'SATURE : ÉLOIGNEZ-VOUS DU MICRO OU BAISSEZ LE GAIN' : R.alerte);
        const vuActif = !!M.an || M.testNatif || !!(R.rec && R.rec.natif);
        const lv = vuActif ? Math.max(0, Math.min(1, (20 * Math.log10(Math.max(1e-5, R.niveau)) + 60) / 60)) : 0;
        vuIn.style.width = Math.round(lv * 100) + '%'; KIT.cls(vu, 'rouge', R.crete >= 0.98); KIT.cls(vu, 'eteint', !vuActif);
        KIT.txt(sonT, TB.NAMES[b.piste]);
        { const nS = R.notes[R.sel]; KIT.txt(velT, nS ? Math.round(velOf(nS) * 100) + ' %' : '—'); }
        KIT.txt(racT, b.racine < 0 ? 'AUTO' + (R.audio && !bat ? ' (' + NOMS()[R.key] + ')' : '') : NOMS()[b.racine]);
        KIT.txt(octT, (b.oct > 0 ? '+' : '') + b.oct);
        KIT.txt(entT, nomEntree());
        const e = b.etalon, nn = e && e.n ? e.n : [0, 0, 0];
        KIT.txt(etalT, e ? FRAPPES.map((f, k) => f.n + ' ' + (nn[k] || 0)).join(' · ') + ' COUPS APPRIS' : 'AUCUN : CLASSEMENT PAR DÉFAUT');
        for (const x of all) x.sync();
        if (o === 'notes') dessiner(cv, C);
      },
      exit() { CAL.on = 0; CAL.val = 0; M.natif = null; if (R.rec) arreter(); else if (M.test) { if (M.testNatif) arreterTestNatif(); else { M.test = false; fermerMicro(); } } stopEcoute(); kb.stopAll(); }   // la prise s'arrête et s'analyse quand même
    };
  }

  return { vue, get etat() { return R; }, analyser, get micro() { return M; }, get actif() { return !!(M.st || M.ouverture || M.preparation || R.rec); }, get json() { return { texte: jsonTxt, lire: importerJson, enregistrer: exporterJson }; } };
})();
