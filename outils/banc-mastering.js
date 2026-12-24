/* TAMBOUR·5 — banc de mesures mastering (côté navigateur).
 *
 * Le moteur audio isolé est chargé par banc-mastering.html. Chaque cas crée son propre
 * OfflineAudioContext : même plan, même stimulus et mêmes réglages sont rejoués. Web Audio
 * n’est pas garanti bit-à-bit stable entre deux rendus (écarts d’arrondi de quelques LSB) :
 * les comparaisons doivent utiliser les mesures et leurs tolérances, pas le seul SHA-256.
 * Les mesures (LUFS, true peak, corrélation) sont calculées hors navigateur par
 * outils/mesurer-mastering.js, à partir du WAV exporté — pas par le limiteur mesuré.
 */
(function (G) {
  'use strict';

  const TA = G.TB_AUDIO;
  const etat = G.document && G.document.getElementById('etat');
  const DUREE = 3.2;
  const PRESETS = TA.MPRE.map((p, i) => ({ i, nom: p.n }));
  const KITS = ['demo', 'grave'];

  function ecrire(message) { if (etat) etat.textContent = String(message); }
  function slug(s) { return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''); }

  function graine(n) {
    let x = (n >>> 0) || 1;
    return function () {
      x ^= x << 13; x ^= x >>> 17; x ^= x << 5;
      return ((x >>> 0) / 4294967296) * 2 - 1;
    };
  }

  // Filtre une suite pseudo-aléatoire par différence : souffle grossièrement passe-haut.
  function souffle(n, seed, passeHaut) {
    const rnd = graine(seed), a = new Float32Array(n);
    let precedent = 0;
    for (let i = 0; i < n; i++) {
      const x = rnd();
      a[i] = passeHaut ? x - precedent : x;
      precedent = x;
    }
    return a;
  }

  // Fabrique un one-shot sampler déterministe. Le même générateur sert aux deux kits ;
  // le kit « grave » descend le kick et allonge sa décroissance.
  function batterie(ctx, kit, piste) {
    const sr = ctx.sampleRate, grave = kit === 'grave';
    const duree = piste === 0 ? (grave ? 0.42 : 0.30) : piste === 1 ? 0.22 : piste === 2 ? 0.075 : 0.20;
    const n = Math.max(1, Math.ceil(duree * sr));
    const gauche = new Float32Array(n), droite = new Float32Array(n);
    const graineBase = 1009 + piste * 31 + (grave ? 7 : 0);
    const bruitG = souffle(n, graineBase, piste === 2);
    const bruitD = souffle(n, graineBase + 503, piste === 2);
    let phaseG = 0, phaseD = 0;
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      let gl = 0, dr = 0;
      if (piste === 0) {
        const f0 = grave ? 46 : 58, f1 = grave ? 30 : 40;
        const f = f1 + (f0 - f1) * Math.exp(-t * 28);
        phaseG += 2 * Math.PI * f / sr;
        const env = Math.exp(-t / (grave ? 0.13 : 0.075));
        gl = dr = Math.sin(phaseG) * env * 0.93 + bruitG[i] * Math.exp(-t / 0.004) * 0.16;
      } else if (piste === 1) {
        const env = Math.exp(-t / 0.065);
        const ton = Math.sin(2 * Math.PI * 185 * t) * Math.exp(-t / 0.035) * 0.28;
        gl = bruitG[i] * env * 0.50 + ton;
        dr = bruitD[i] * env * 0.50 + ton;
      } else if (piste === 2) {
        const env = Math.exp(-t / 0.017) * 0.36;
        gl = bruitG[i] * env; dr = bruitD[i] * env;
      } else {
        // Le kit grave porte aussi une part latérale basse : elle met à l’épreuve le
        // traitement stéréo des graves, que le kit de démonstration laisse au centre.
        const f = grave ? 77 : 104;
        phaseG += 2 * Math.PI * f / sr;
        phaseD += 2 * Math.PI * (grave ? f * 1.043 : f) / sr;
        const env = Math.exp(-t / 0.085) * 0.55, envB = Math.exp(-t / 0.008) * 0.08;
        gl = Math.sin(phaseG) * env + bruitG[i] * envB;
        dr = Math.sin(phaseD) * env + bruitD[i] * envB;
      }
      gauche[i] = gl; droite[i] = dr;
    }
    const fondu = Math.min(96, n);
    for (let i = 0; i < fondu; i++) { gauche[n - 1 - i] *= i / fondu; droite[n - 1 - i] *= i / fondu; }
    const buffer = ctx.createBuffer(2, n, sr);
    buffer.copyToChannel(gauche, 0);
    buffer.copyToChannel(droite, 1);
    return buffer;
  }

  function planifier(moteur, ctx, kit) {
    const grave = kit === 'grave';
    // Percussions : une source par piste, comme le plan standard.
    for (let p = 0; p < 4; p++) {
      const source = moteur.noeud('s' + (p + 1));
      if (!source || typeof source.brancher !== 'function') throw new Error('Source batterie absente du plan : s' + (p + 1));
      source.brancher(() => batterie(ctx, kit, p));
    }
    for (let i = 0; i < 7; i++) {
      const t = 0.08 + i * 0.5;
      moteur.noeud('s1').coup(36, 1, t);
      moteur.noeud('s3').coup(42, i % 2 ? 0.65 : 0.9, t + 0.25);
      if (i < 6) moteur.noeud('s4').coup(45, grave ? 0.88 : 0.62, t + 0.09);
    }
    for (let i = 0; i < 4; i++) {
      const t = 0.33 + i * 1.0;
      moteur.noeud('s2').coup(38, i === 3 ? 0.55 : 0.9, t);
    }
    for (const t of [0.58, 1.58, 2.58]) moteur.noeud('s4').coup(45, grave ? 0.9 : 0.6, t);

    // Les synthés s5–s8 du plan restent silencieux : leurs voix, nappes et modules
    // utilisent Math.random() dans le worklet, ce qui empêcherait deux rendus
    // bit-à-bit identiques. Les quatre pistes de batterie suffisent à couvrir le
    // grave, le médium, l’aigu et les transitoires sans introduire ce hasard.
  }

  function preparer(moteur, ctx, cas) {
    const on = cas.mastering === 'on' ? 1 : 0;
    moteur.regler('master.mst', 'params', TA.mstrParams({
      on, pre: cas.preset, m0: 0.5, m1: 0.5, m2: 0.5, m3: 0.5,
    }));
    moteur.regler('master.drive', 'drive', 0.1);
    // Formule du moteur au commit de référence. Si elle change, le banc doit être mis à jour
    // avec elle : le volume ne fait pas partie des mesures internes du limiteur.
    moteur.regler('master.vol', 'gain', Math.pow(cas.vol, 2) * 1.1);
    planifier(moteur, ctx, cas.kit);
  }

  function texteBase64(blob) {
    return new Promise((resolve, reject) => {
      const lecteur = new FileReader();
      lecteur.onload = () => resolve(String(lecteur.result).split(',')[1] || '');
      lecteur.onerror = () => reject(lecteur.error || new Error('lecture du WAV impossible'));
      lecteur.readAsDataURL(blob);
    });
  }

  function listeCas() {
    const cas = [];
    for (const kit of KITS) {
      for (const preset of PRESETS) {
        for (const sr of [48000, 24000]) {
          for (const mastering of ['on', 'off']) {
            cas.push({ kit, preset: preset.i, presetNom: preset.nom, sr, mastering, vol: 0.8, reglageVolume: 'defaut' });
          }
          cas.push({ kit, preset: preset.i, presetNom: preset.nom, sr, mastering: 'on', vol: 1, reglageVolume: 'maximum' });
        }
      }
    }
    return cas;
  }

  function nomFichier(cas) {
    return [cas.kit, slug(cas.presetNom), cas.sr, cas.mastering, cas.vol === 1 ? 'vol-max' : 'vol-defaut'].join('__') + '.wav';
  }

  async function rendreCas(cas) {
    const t0 = performance.now();
    ecrire('Rendu : ' + nomFichier(cas));
    const plan = TA.plan.standard();
    if (cas.dsp === 1) {
      // Reproduction exacte du plan v1 : le rattrapage interne était actif partout,
      // y compris sur le limiteur de sortie. Le reste du plan est identique.
      for (const id of ['comp.master', 'comp.batterie', 'comp.batterie.fx', 'master.lim']) {
        const n = plan.noeuds.find((x) => x.id === id);
        if (n) n.params.autoMakeup = 1;
      }
    }
    const buf = await TA.rendu.rendre(plan, DUREE, {
      sampleRate: cas.sr,
      qualite: cas.sr === 24000 ? 'basse' : 'haute',
      workletUrl: '../moteur/engine/worklet.js',
      avant: (moteur, ctx) => preparer(moteur, ctx, cas),
    });
    const wav = await texteBase64(TA.rendu.wav(buf));
    return { wav, renderMs: Math.round((performance.now() - t0) * 10) / 10, frames: buf.length };
  }

  // [P0-A] Gain statique : un sinus à -40 dBFS reste sous les seuils. Le seul gain
  // attendu est le makeup explicite, plus le rattrapage historique si autoMakeup=1.
  // Le rendu passe par les mêmes briques et le même AudioWorklet que la chaîne réelle.
  async function gainStatique(essai) {
    const sr = 48000, duree = 0.65, amplitude = 0.01, frequence = 1000;
    const comp = essai.brique === 'compresseur';
    const plan = {
      noeuds: [
        { id: 'dut', brique: comp ? 'traitement.compresseur' : 'traitement.limiteur', params: essai.params },
        { id: 'sortie', brique: 'bus.sortie' },
      ],
      liens: [['dut.out', 'sortie.entree']],
    };
    const buf = await TA.rendu.rendre(plan, duree, {
      sampleRate: sr, qualite: 'haute', workletUrl: '../moteur/engine/worklet.js',
      avant(moteur, ctx) {
        const osc = ctx.createOscillator(), gain = ctx.createGain();
        osc.frequency.value = frequence; gain.gain.value = amplitude;
        osc.connect(gain); gain.connect(moteur.noeud('dut').entree);
        osc.start(0); osc.stop(duree);
      },
    });
    let s2 = 0, n = 0;
    const debut = Math.round(0.15 * sr), fin = Math.round((duree - 0.05) * sr);
    for (let c = 0; c < buf.numberOfChannels; c++) {
      const d = buf.getChannelData(c);
      for (let i = debut; i < fin; i++) { s2 += d[i] * d[i]; n++; }
    }
    const rms = Math.sqrt(s2 / n), mesure = 20 * Math.log10(rms / (amplitude / Math.SQRT2));
    const p = essai.params, d = -p.threshold;
    let gr0;
    if (p.knee > 0 && 2 * Math.abs(d) <= p.knee) gr0 = (1 - 1 / p.ratio) * Math.pow(d + p.knee / 2, 2) / (2 * p.knee);
    else gr0 = 2 * d < -p.knee ? 0 : (1 - 1 / p.ratio) * d;
    const attendu = 20 * Math.log10(p.makeup) + (essai.autoMakeup ? 0.5 * gr0 : 0);
    return { nom: essai.nom, mesure_db: +mesure.toFixed(4), attendu_db: +attendu.toFixed(4), ecart_db: +(mesure - attendu).toFixed(4) };
  }

  async function verifierGainStatique() {
    const cas = [
      { nom: 'comp.master v2', brique: 'compresseur', autoMakeup: 0, params: { threshold: -12, knee: 8, ratio: 4.85, attack: 0.015, release: 0.35, makeup: 1.64, autoMakeup: 0 } },
      { nom: 'comp.master v1', brique: 'compresseur', autoMakeup: 1, params: { threshold: -12, knee: 8, ratio: 4.85, attack: 0.015, release: 0.35, makeup: 1.64, autoMakeup: 1 } },
      { nom: 'comp.batterie v2', brique: 'compresseur', autoMakeup: 0, params: { threshold: -9, knee: 4, ratio: 3.1, attack: 0.006, release: 0.12, makeup: 1.32, autoMakeup: 0 } },
      { nom: 'comp.batterie v1', brique: 'compresseur', autoMakeup: 1, params: { threshold: -9, knee: 4, ratio: 3.1, attack: 0.006, release: 0.12, makeup: 1.32, autoMakeup: 1 } },
      { nom: 'master.lim v2', brique: 'limiteur', autoMakeup: 0, params: { threshold: -1.5, knee: 0, ratio: 20, attack: 0.002, release: 0.12, makeup: 1, autoMakeup: 0 } },
      { nom: 'master.lim v1', brique: 'limiteur', autoMakeup: 1, params: { threshold: -1.5, knee: 0, ratio: 20, attack: 0.002, release: 0.12, makeup: 1, autoMakeup: 1 } },
    ];
    const resultats = [];
    for (const c of cas) resultats.push(await gainStatique(c));
    return resultats;
  }

  G.BANC_MASTERING = Object.freeze({
    duree: DUREE,
    versions: { moteur: TA.version, presets: PRESETS },
    listeCas,
    nomFichier,
    rendreCas,
    verifierGainStatique,
  });
  ecrire('Banc prêt : ' + listeCas().length + ' cas, ' + DUREE + ' s chacun.');
})(globalThis);
