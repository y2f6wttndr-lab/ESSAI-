/* TAMBOUR·5 — module ACOUSTIQUE (instruments acoustiques sans échantillons), pour les pistes 5 à 8.
 * Banque de timbres acoustiques générés en temps réel, d'après le prompt « presets acoustiques » :
 * synthèse ADDITIVE + MODALE uniquement (aucun échantillon). Progression du plus simple au plus complexe :
 *   PIANO FELT → GUITARE NYLON → CORDES LEGATO → FLÛTE → CLARINETTE → CUIVRE MUET → HARPÉGIONE
 *   → MARIMBA → CÉLESTA → VIBRA → GLASHARMONICA
 * Règles de cohérence physique respectées par famille :
 *   piano : attack 1-5 ms, decay 200-800 ms, inharmonicité 0.001-0.01 ; cordes frottées : attack 20-80 ms,
 *   sustain > 80 %, bruit d'archet −50…−35 dB ; cordes pincées : attack 1-5 ms, decay 300-1500 ms
 *   (modes de corde amortis par rang) ; cuivres : partiels pairs dominants, formant de cloche 1-3 kHz ;
 *   bois : souffle −35…−25 dB ; percussions mélodiques : inharmonicité forte (marimba 1:3.9:9.2,
 *   barre 1:2.76:5.4, cloches 1:2.75:…). Chaque preset diffère en TIMBRE et en DYNAMIQUE.
 * Le DSP est un texte autonome (seuls SR, TP, clamp, rnd viennent de E) : tick(V, tr, f) rend un
 * échantillon mono, avant le filtre et l'enveloppe communs du worklet tb-synth.
 * Licence : GPL-3.0 (voir CREDITS.md).
 */
TB_MODULE({
  id: 'acoustique', n: 'Acoustique', court: 'ACQ', pistes: 'synthe', root: 60,
  mix: { drive: 0.06, send: 0.22, level: 0.6 },
  defaults: () => ({ inst: 0, bright: 0.5, weight: 0.5, noise: 0.4, artic: 0.5, det: 0.35, dyn: 0.5,
    vmode: 0, poly: 8, prio: 0, atk: 0.004, dec: 0.6, sus: 0.6, rel: 0.2, vel: 0.7, cut: 18000, res: 0, ftype: 0, gain: 1 }),
  labels: [['inst', 'bright', 'noise', 'artic'], ['weight', 'det', 'dyn', 'gain']],
  ui: (H) => ({
    inst: H.en(['PIANO FELT', 'GUITARE NYLON', 'CORDES LEGATO', 'FLÛTE BOIS', 'CLARINETTE', 'CUIVRE MUET',
      'HARPÉGIONE', 'MARIMBA', 'CÉLESTA', 'VIBRA', 'GLASHARMONICA'], 'INSTRUMENT'),
    bright: H.lin(0, 1, 'TIMBRE', H.pct),
    weight: H.lin(0, 1, 'POIDS', (x) => ['sub', 'grave', 'médium', 'clair'][Math.min(3, x * 4 | 0)]),
    noise: H.lin(0, 1, 'BRUIT DE JEU', H.pct),
    artic: H.lin(0, 1, 'ARTICULATION', (x) => ['legato', 'mezzo', 'staccato', 'percuté'][Math.min(3, x * 4 | 0)]),
    det: H.lin(0, 1, 'TEMPÉRAMENT', (x) => Math.round(x * 14) + ' ct'),
    dyn: H.lin(0, 1, 'DYNAMIQUE', H.pct)
  }),
  pages: (P) => [{ n: 'PRINCIPAL', k: ['inst', 'bright', 'noise', 'artic', 'weight', 'det', 'dyn', 'gain'] },
    { n: 'AMPLI · JEU', k: ['atk', 'dec', 'sus', 'rel', 'vel', 'vmode', 'poly', 'tune'] },
    { n: 'MODULATION', k: P.MOD }, { n: 'MIX', k: P.MIX }],
  alias: {},
  macros: [{ n: 'TIMBRE', d: [['bright', 0.1, 0.9]] }, { n: 'BRUIT', d: [['noise', 0, 0.9]] },
    { n: 'JEU', d: [['artic', 0, 1]] }, { n: 'POIDS', d: [['weight', 0.1, 0.9]] }],
  styles: { orchestrale: { n: 'Orchestre' }, jazz: { n: 'Jazz acoustique' }, cinema: { n: 'Cinématique' }, monde: { n: 'World' } },
  // [SON DANS LE STYLE] tirage aléatoire dans le style choisi. Si un preset est sélectionné sur la piste,
  // on reste dans sa famille d'instruments (ex. JAZZ + GUITARE-NYLON-02 → des guitares, variées au hasard) ;
  // sinon on reprend les instruments du style, puis l'ensemble de la banque si le style est sur TOUS.
  random(kv, style, w, R) {
    const p = kv.p, u = (a, b) => a + R() * (b - a), j = (x, d) => Math.max(0, Math.min(1, x + (R() * 2 - 1) * d * (w || 1)));
    const INSTR = ['PIANO FELT', 'GUITARE NYLON', 'CORDES LEGATO', 'FLÛTE BOIS', 'CLARINETTE', 'CUIVRE MUET',
      'HARPÉGIONE', 'MARIMBA', 'CÉLESTA', 'VIBRA', 'GLASHARMONICA'];
    // familles d'instruments par style (index dans TAB / INSTR)
    const FAM = { orchestrale: [2, 3, 4, 5], jazz: [0, 1, 5, 7], cinema: [0, 6, 10, 2], monde: [6, 7, 9, 1] };
    const T = {
      orchestrale: { bright: 0.5, noise: 0.45, artic: 0.25, weight: 0.45 },
      jazz: { bright: 0.6, noise: 0.55, artic: 0.55, weight: 0.4 },
      cinema: { bright: 0.4, noise: 0.35, artic: 0.15, weight: 0.6 },
      monde: { bright: 0.55, noise: 0.5, artic: 0.5, weight: 0.5 } };
    // famille demandée par le preset choisi (le nom porte l'index : « GUITARE-NYLON-02 » → instrument 1)
    let fam = null;
    const pr = kv.preset && this.presets ? this.presets[kv.preset] : null;
    if (pr && typeof pr.inst === 'number') {
      const nom = (INSTR[pr.inst] || '').toUpperCase();
      fam = INSTR.map((x, k) => (x.toUpperCase().slice(0, 5) === nom.slice(0, 5) ? k : -1)).filter((k) => k >= 0);
      if (!fam.length) fam = [pr.inst];
    }
    // Le style n'est utilisé que s'il est explicite : randFull passe '' pour un tirage complet.
    const st = (style && T[style]) ? style : '';
    if (st) {
      const base = T[st];
      const pool = fam || FAM[st] || [];
      p.inst = pool.length ? pool[R() * pool.length | 0] : R() * INSTR.length | 0;
      for (const k in base) p[k] = j(base[k], 0.15);
      p.det = u(0, 0.5); p.dyn = u(0.25, 0.9);
    }
    else Object.assign(p, { inst: R() * 11 | 0, bright: u(0.2, 0.9), noise: u(0.1, 0.8), artic: u(0, 1),
      weight: u(0.2, 0.8), det: u(0, 0.6), dyn: u(0.2, 0.9) });
    kv.style = style || '';
    return kv;
  },
  // ---- banque de presets (format du prompt : nom-slug, réglages, design_note ≤ 120 caractères) ----
  presets: {
    'PIANO-FELT-01':     { inst: 0, bright: 0.35, noise: 0.3, artic: 0.55, weight: 0.45, det: 0.2, dyn: 0.5, atk: 0.003, dec: 0.55, sus: 0.35, rel: 0.25, design_note: 'cordes feutrées, marteau doux, 8 partiels quasi harmoniques, attaque 3 ms' },
    'GUITARE-NYLON-02':  { inst: 1, bright: 0.45, noise: 0.4, artic: 0.5, weight: 0.5, det: 0.25, dyn: 0.55, atk: 0.002, dec: 0.6, sus: 0.2, rel: 0.15, design_note: 'corde pincée nylon, modes 1:2:3 amortis par rang, doigt 400 ms, decay ~700 ms' },
    'CORDES-LEGATO-03':  { inst: 2, bright: 0.5, noise: 0.5, artic: 0.15, weight: 0.55, det: 0.3, dyn: 0.45, atk: 0.04, dec: 0.4, sus: 0.9, rel: 0.3, design_note: 'archet soutenu, attack 40 ms, sustain 90 %, bruit de bow −42 dB, vibrato lent' },
    'FUTE-BOIS-04':      { inst: 3, bright: 0.55, noise: 0.6, artic: 0.35, weight: 0.6, det: 0.15, dyn: 0.5, atk: 0.03, dec: 0.3, sus: 0.85, rel: 0.12, design_note: 'flûte : fondamental + octave faible, souffle −30 dB, attaques dair filtrées' },
    'CLARINETTE-05':     { inst: 4, bright: 0.4, noise: 0.45, artic: 0.3, weight: 0.45, det: 0.15, dyn: 0.5, atk: 0.025, dec: 0.3, sus: 0.88, rel: 0.1, design_note: 'clarinette : partiels impairs 1:3:5, registre chalumeau, anche + souffle' },
    'CUIVRE-MUET-06':    { inst: 5, bright: 0.5, noise: 0.5, artic: 0.4, weight: 0.55, det: 0.2, dyn: 0.6, atk: 0.02, dec: 0.35, sus: 0.8, rel: 0.14, design_note: 'cuivre sourdine : pairs dominants, formant de cloche 1.8 kHz, turbulence lèvres' },
    'HRPEGIONE-07':      { inst: 6, bright: 0.6, noise: 0.55, artic: 0.6, weight: 0.5, det: 0.5, dyn: 0.55, atk: 0.002, dec: 0.65, sus: 0.15, rel: 0.2, design_note: 'pincé world, cordes doublées battement 7 ct, ongle + frette, decay 900 ms' },
    'MARIMBA-08':        { inst: 7, bright: 0.35, noise: 0.35, artic: 0.85, weight: 0.4, det: 0.1, dyn: 0.6, atk: 0.001, dec: 0.4, sus: 0, rel: 0.12, design_note: 'barre : modes 1:3.9:9.2, mailloche feutre, thump grave −38 dB, jeu sec' },
    'CELESTA-09':        { inst: 8, bright: 0.7, noise: 0.25, artic: 0.7, weight: 0.6, det: 0.1, dyn: 0.5, atk: 0.001, dec: 0.5, sus: 0.05, rel: 0.2, design_note: 'lames glassy, inharmonicité forte, fil métallique aigu qui traîne' },
    'VIBRA-10':          { inst: 9, bright: 0.65, noise: 0.3, artic: 0.6, weight: 0.55, det: 0.1, dyn: 0.55, atk: 0.001, dec: 0.7, sus: 0.05, rel: 0.35, design_note: 'vibrato : modes 1:2.75:5.4, sustain long, scintillement 6 Hz des barres' },
    'GLASHARMONICA-11':  { inst: 10, bright: 0.8, noise: 0.2, artic: 0.1, weight: 0.7, det: 0.15, dyn: 0.4, atk: 0.06, dec: 0.4, sus: 0.85, rel: 0.4, design_note: 'verre frotté : harmoniques purs, voile de doigt, montée lente, airy' }
  },
  presetStyles: { 'PIANO-FELT-01': 'jazz', 'GUITARE-NYLON-02': 'jazz', 'CORDES-LEGATO-03': 'orchestrale',
    'FUTE-BOIS-04': 'orchestrale', 'CLARINETTE-05': 'orchestrale', 'CUIVRE-MUET-06': 'jazz',
    'HRPEGIONE-07': 'monde', 'MARIMBA-08': 'monde', 'CELESTA-09': 'cinema', 'VIBRA-10': 'cinema',
    'GLASHARMONICA-11': 'cinema' },

  // ---- le son, dans le worklet (texte autonome : n'utilise que E) ----
  dsp: function (E) {
    const SR = E.SR, TP = E.TP, clamp = E.clamp, rnd = E.rnd;
    // table des instruments : ratio=[rapport, niveau dB], inh=coef d'inharmonicité (f_n=f·n·√(1+βn²)),
    // noise=[niveau dB, coupure Hz], env=[attack ms, decay ms, sustain %, release ms],
    // bell=formant de cloche Hz, vib=profondeur vibrato, air=souffle, mode:'add'|'pluck'|'bar'
    const TAB = [
      { n: 'PIANO FELT', mode: 'add', decayKeys: 1, ratio: [[1, -3], [2, -11], [3, -17], [4, -21], [5, -26], [6, -30], [7, -34], [8, -38]], inh: .004, noise: [-52, 2600], env: [3, 500, 15, 260], bell: 0, vib: 0, air: 0 },
      { n: 'GUITARE NYLON', mode: 'pluck', ratio: [[1, -4], [2, -10], [3, -14], [4, -18], [5, -22], [6, -27]], inh: .0006, noise: [-46, 1800], env: [2, 700, 8, 180], bell: 0, vib: .004, air: 0 },
      { n: 'CORDES LEGATO', mode: 'add', ratio: [[1, -6], [2, -9], [3, -12], [4, -15], [5, -19], [6, -23]], inh: .0002, noise: [-42, 3200], env: [40, 200, 88, 300], bell: 0, vib: .011, air: 0 },
      { n: 'FLÛTE BOIS', mode: 'add', ratio: [[1, -3], [2, -16], [3, -26]], inh: 0, noise: [-30, 5200], env: [30, 150, 85, 140], bell: 0, vib: .008, air: 1 },
      { n: 'CLARINETTE', mode: 'add', ratio: [[1, -4], [3, -10], [5, -18], [7, -27]], inh: 0, noise: [-33, 3600], env: [25, 150, 88, 120], bell: 0, vib: .006, air: 0 },
      { n: 'CUIVRE MUET', mode: 'add', ratio: [[1, -6], [2, -6], [3, -11], [4, -9], [5, -16], [6, -13]], inh: .0004, noise: [-38, 2400], env: [25, 180, 82, 160], bell: 1800, vib: .005, air: 0 },
      { n: 'HARPÉGIONE', mode: 'pluck', ratio: [[1, -5], [2, -9], [3, -13], [4, -17], [5, -22]], inh: .0008, noise: [-44, 2200], env: [2, 900, 6, 220], bell: 0, vib: .005, air: 0, chorus: 1 },
      { n: 'MARIMBA', mode: 'bar', ratio: [[1, -4], [3.9, -17], [9.2, -28]], inh: 0, noise: [-38, 900], env: [1, 350, 0, 120], bell: 0, vib: 0, air: 0 },
      { n: 'CÉLESTA', mode: 'bar', ratio: [[1, -5], [2.76, -14], [5.4, -22], [8.9, -32]], inh: 0, noise: [-48, 6000], env: [1, 700, 0, 260], bell: 0, vib: 0, air: 0 },
      { n: 'VIBRA', mode: 'bar', ratio: [[1, -4], [2.75, -12], [5.4, -18], [8.6, -26], [12, -34]], inh: 0, noise: [-46, 5200], env: [1, 1400, 0, 500], bell: 0, vib: 0, air: 0 },
      { n: 'GLASHARMONICA', mode: 'add', ratio: [[1, -4], [2, -10], [3, -16], [4, -24]], inh: 0, noise: [-34, 7000], env: [60, 300, 85, 400], bell: 0, vib: .007, air: 1 } ];
    const db = (x) => Math.pow(10, x / 20);
    const iInst = (tr) => Math.max(0, Math.min(TAB.length - 1, tr.p.inst | 0));
    function osc(s, i, fr, dt) { let q = s.ph[i] + fr * dt; if (q >= 1) q -= 1; s.ph[i] = q; return Math.sin(TP * q); }
    return {
      init(V) {
        V.m = { t: 0, ph: new Float32Array(8), am: new Float32Array(8), lvl: new Float32Array(8),
          lp: 0, nzc: .1, nz: 0, fade: 1, done: 0, jit: rnd(), bright: .5, weight: .5, stac: .5,
          noiseAmt: .4, det: 0, vib: 0, bell: 0, air: 0, envA: .003, envD: .5, envS: .1, envR: .2 };
        return V.m;
      },
      noteOn(V, tr, leg) {
        const s = V.m || this.init(V), M = TAB[iInst(tr)];
        s.t = 0; s.done = 0; s.fade = 1; s.jit = rnd();
        for (let i = 0; i < 8; i++) s.ph[i] = Math.random();
        // cordes pincées : tous les modes sont excités à l'impact, puis chacun s'éteint (∝ rang²)
        for (let i = 0; i < M.ratio.length; i++) s.am[i] = M.mode === 'pluck' ? (leg ? .85 : 1) : 0;
      },
      noteOff() {},
      ctrl(V, tr, dt) {
        const s = V.m || this.init(V), p = tr.p, M = TAB[iInst(tr)], vel = V.vel;
        s.bright = clamp(p.bright + (V.mCut || 0) * .35, 0, 1);
        s.weight = clamp(p.weight, 0, 1);
        s.noiseAmt = clamp(p.noise, 0, 1);
        s.stac = clamp(p.artic, 0, 1);
        s.det = p.det * 14 / 1200;                       // battement des cordes doublées
        s.air = M.air;
        s.vib = M.vib * (.4 + vel * .6);
        s.bell = M.bell ? M.bell * (.7 + s.bright * .8) : 0;
        // vélocité : frappe dure = attaque plus courte, timbre plus clair, bruit plus présent
        s.envA = M.env[0] / 1000 * (1.6 - vel * .8);
        s.envD = M.env[1] / 1000 * (1 - s.stac * .55) * (1.3 - p.dyn * .5);
        s.envS = M.env[2] / 100 * (1 - s.stac * .8);
        s.envR = M.env[3] / 1000;
        // niveaux des partiels : POIDS coupe l'aigu, TIMBRE le remonte (dépend de la vélocité)
        for (let i = 0; i < M.ratio.length; i++) {
          const n = i + 1;
          s.lvl[i] = db(M.ratio[i][1]) * Math.pow(1 / n, 1 + s.weight * 1.6) * Math.pow(n, s.bright * 1.1 + vel * .25);
        }
        // bruit de jeu passe-bas (one-pole), coupure liée à la matière/timbre
        s.nzc = 1 - Math.exp(-TP * Math.min(M.noise[1] * (.5 + s.bright), SR * .3) / SR);
        s.nz = db(M.noise[0]) * (.6 + vel * .8);
      },
      tick(V, tr, f) {
        const s = V.m || this.init(V), M = TAB[iInst(tr)], dt = 1 / SR;   // dt = secondes par échantillon
        if (!V.gate && s.done) return 0;   // note éteinte (l'ADSR commun coupe de toute façon)
        s.t += dt;
        const t = s.t;
        // courbe d'articulation propre à l'instrument (l'ADSR commun du worklet s'ajoute après)
        let art;
        if (M.mode !== 'add') {                       // pincé / frappé : décroissance, pas de plateau
          art = Math.exp(-t / Math.max(.02, s.envD * (.4 + s.envS * 3) + .05));
          if (!V.gate) { s.fade *= Math.exp(-dt / Math.max(.02, s.envR)); art *= s.fade; }
        } else {                                      // tenu : montée douce puis plateau
          const a = Math.min(1, t / Math.max(.002, s.envA)); art = a * a * (3 - 2 * a);
          if (!V.gate) { s.fade *= Math.exp(-dt / Math.max(.03, s.envR)); art *= s.fade; }
          // pédale/relâché du piano : sans gate, les cordes s'éteignent seules (decay + étouffoir)
          if (!V.gate && M.decayKeys) art *= Math.exp(-t / Math.max(.15, s.envD * 2.4));
        }
        if (art < 1e-4 && !V.gate) { s.done = 1; return 0; }
        // vibrato (bois/cordes) et scintillement (cloches, verre)
        let ff = f;
        if (s.vib > 0) ff *= 1 + s.vib * Math.sin(TP * 5.4 * t + s.jit * 6) * Math.min(1, t / .3);
        let out = 0;
        if (M.mode === 'add') {
          // additive : f_n = f·n·√(1+βn²) (inharmonicité piano/cordes), formant de cloche pour les cuivres
          for (let i = 0; i < M.ratio.length; i++) {
            const n = M.ratio[i][0];
            let fr = ff * n * Math.sqrt(1 + M.inh * n * n);
            let lv = s.lvl[i];
            if (s.bell) { const d = Math.log(Math.max(fr, 1) / s.bell) / Math.LN10; lv *= Math.pow(10, -.5 * d * d); }
            out += osc(s, i, fr, dt) * lv;
          }
        } else if (M.mode === 'pluck') {
          // modale corde : modes 1:2:3… amortis par rang, battement si cordes doublées (harpégione)
          for (let i = 0; i < M.ratio.length; i++) {
            const n = M.ratio[i][0];
            s.am[i] *= Math.exp(-dt / (Math.max(.05, s.envD) / (1 + i * i * .6)));
            let fr = ff * n * (1 + M.inh * n * n);
            if (M.chorus && (i & 1)) fr *= 1 + s.det;
            out += osc(s, i, fr, dt) * s.am[i] * s.lvl[i];
          }
        } else {
          // modale barre/cloche : rapports fixes inharmoniques, décroissances distinctes + thump sub
          for (let i = 0; i < M.ratio.length; i++) {
            const tau = Math.max(.01, s.envD * 1.4 / (1 + i * 2.2));
            out += osc(s, i, ff * M.ratio[i][0], dt) * s.lvl[i] * Math.exp(-t / tau);
          }
          out += osc(s, 7, ff * .5, dt) * art * .12 * (1 - s.weight * .5);
        }
        // bruit articulé : frottement de doigt (120 ms), impact de mailloche (50 ms), archet/souffle vivant
        if (s.noiseAmt > .01) {
          s.lp += s.nzc * (rnd() - s.lp);
          let na = art;
          if (M.mode === 'pluck') na = Math.exp(-t / .12);
          else if (M.mode === 'bar') na = Math.exp(-t / .05) * .8;
          else if (M.env[0] >= 20) na = art * (.6 + .4 * Math.sin(TP * 3.1 * t + s.jit));
          out += s.lp * s.nz * na * s.noiseAmt * 2.2;
          if (s.air > 0) out += s.lp * .05 * s.noiseAmt * art;   // voile dair des flûtes/verre
        }
        return out * art * (M.ratio.length >= 6 ? .5 : .7) * (.7 + V.vel * .5);
      }
    };
  }
});
