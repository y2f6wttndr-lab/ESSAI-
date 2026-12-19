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
