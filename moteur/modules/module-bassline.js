/* TAMBOUR·5 — module BASSLINE (basse mono), pour les pistes 5 à 8.
 * Même filtre que le module TB-303 (échelle 4 pôles saturée, résonance, ENV MOD, DECAY, accent, slide), avec deux ondes à elle :
 *   SINE  sinus pur (basse ronde, sub) ; le filtre et la distorsion lui donnent du grain.
 *   PWM   impulsion à largeur réglable (WIDTH : 5 % → 95 %), sans repliement ; à 50 % c'est un carré.
 * Voix mono legato : deux pas qui se chevauchent glissent (SLIDE). Accent sur les pas accentués (vélocité > 0,85).
 * Les réglages communs (enveloppe d'amplitude, modulation, mix, effets de piste) restent disponibles.
 * Licence : GPL-3.0 (voir CREDITS.md).
 */
TB_MODULE({
  id: 'bassline', n: 'Bassline', court: 'BLN', pistes: 'synthe', root: 36,
  mix: { drive: 0.1, send: 0.12, level: 0.62 },
  defaults: () => ({ wave: 0, acut: 0.45, ares: 0.6, envm: 0.5, adec: 0.38, pulse_width: 0.5, acc: 0.5, dist: 0.18, glide: 0.06,
    vmode: 2, poly: 1, prio: 0, atk: 0.002, dec: 1.8, sus: 0.6, rel: 0.02, vel: 0.2, cut: 20000, res: 0, ftype: 0, gain: 1 }),
  labels: [['wave', 'acut', 'ares', 'envm'], ['adec', 'pulse_width', 'glide', 'dist']],
  ui: (H) => ({
    wave: H.en(['SINE', 'PWM'], 'ONDE'),
    acut: H.lin(0, 1, 'CUTOFF', (x) => H.hz(30 * Math.pow(2, x * 8.2))),
    ares: H.lin(0, 1, 'RÉSONANCE', H.pct), envm: H.lin(0, 1, 'ENV MOD', H.pct),
    adec: H.lin(0, 1, 'DECAY', (x) => H.sec(0.18 * Math.pow(14, x))),
    pulse_width: H.lin(0, 1, 'WIDTH', (x) => Math.round(5 + x * 90) + ' %'),
    acc: H.lin(0, 1, 'ACCENT', H.pct), dist: H.lin(0, 1, 'DISTORSION', H.pct), glide: H.lin(0, 0.3, 'SLIDE', H.sec)
  }),
  pages: (P) => [{ n: 'PRINCIPAL', k: ['wave', 'acut', 'ares', 'envm', 'adec', 'pulse_width', 'glide', 'dist'] },
    { n: 'AMPLI · JEU', k: ['atk', 'dec', 'sus', 'rel', 'vel', 'vmode', 'acc', 'gain'] }, { n: 'MODULATION', k: P.MOD }, { n: 'MIX', k: P.MIX }],
  alias: { cut: 'acut', res: 'ares' },
  macros: [{ n: 'CUTOFF', d: [['acut', 0.15, 0.85]] }, { n: 'WIDTH', d: [['pulse_width', 0.05, 0.95]] },
    { n: 'ENV', d: [['envm', 0.1, 1], ['adec', 0.15, 0.7]] }, { n: 'DISTO', d: [['dist', 0, 0.9]] }],
  styles: { basic: { n: 'Basic' }, modulated: { n: 'Modulated' }, distorted: { n: 'Distorted' } },
  random(kv, style, w, R) {
    const p = kv.p, u = (a, b) => a + R() * (b - a), j = (x, d) => Math.max(0, Math.min(1, x + (R() * 2 - 1) * d * (w || 1)));
    const S = {
      basic: { wave: 0, acut: 0.38, ares: 0.5, envm: 0.4, adec: 0.3, pulse_width: 0.6, dist: 0.1 },
      modulated: { wave: 1, acut: 0.25, ares: 0.75, envm: 0.8, adec: 0.5, pulse_width: 0.3, dist: 0.2 },
      distorted: { wave: 1, acut: 0.3, ares: 0.6, envm: 0.7, adec: 0.4, pulse_width: 0.8, dist: 0.55 } }[style] || null;
    if (S) { for (const k in S) p[k] = k === 'wave' ? (R() < 0.8 ? S.wave : 1 - S.wave) : j(S[k], 0.12); }
    else {
      // TOUT ALÉATOIRE : largeur d'impulsion extrême, filtre et résonance hors des plages habituelles,
      // LFO et enveloppe de filtre exotiques — une basse qui n'est plus tout à fait une basse.
      Object.assign(p, { wave: R() < 0.5 ? 0 : 1, acut: u(0, 0.95), ares: u(0.15, 1), envm: u(0.05, 1), adec: u(0, 1),
        pulse_width: u(0, 1), dist: R() < 0.6 ? u(0.2, 1) : u(0, 0.35), glide: u(0, 0.25) });
      Object.assign(p, { cut: 200 * Math.pow(80, R()), res: u(0, 0.8), ftype: R() < 0.6 ? 0 : [1, 2, 5, 6][R() * 4 | 0],
        envDest: R() * 3 | 0, envAmt: u(-0.6, 0.9), lfoDest: 1 + (R() * 6 | 0), lfoDepth: u(0.05, 0.8),
        lfoRate: 0.05 * Math.pow(600, R()), lfoWave: R() * 6 | 0, pan: R() < 0.4 ? u(-0.6, 0.6) : 0 });
    }
    if (S) p.glide = u(0.04, 0.1);
    kv.style = style || '';
    return kv;
  },
  presets: {
    'BASIC': { wave: 0, acut: 0.38, ares: 0.5, envm: 0.4, adec: 0.3, pulse_width: 0.6, dist: 0.1 },
    'MODULATED': { wave: 1, acut: 0.25, ares: 0.75, envm: 0.8, adec: 0.5, pulse_width: 0.3, dist: 0.2 },
    'DISTORTED': { wave: 1, acut: 0.3, ares: 0.6, envm: 0.7, adec: 0.4, pulse_width: 0.8, dist: 0.5 },
    'SUB ROND': { wave: 0, acut: 0.3, ares: 0.2, envm: 0.15, adec: 0.6, pulse_width: 0.5, dist: 0.05 },
    'PWM FIN': { wave: 1, acut: 0.42, ares: 0.55, envm: 0.5, adec: 0.35, pulse_width: 0.12, dist: 0.15 },
    'NEON SUB': { wave: 0, acut: 0.31, ares: 0.25, envm: 0.18, adec: 0.7, pulse_width: 0.45, dist: 0.06 },
    'RUBAN': { wave: 1, acut: 0.45, ares: 0.6, envm: 0.55, adec: 0.32, pulse_width: 0.2, dist: 0.18 },
    'GRAVITE': { wave: 0, acut: 0.22, ares: 0.55, envm: 0.65, adec: 0.5, pulse_width: 0.65, dist: 0.25 },
    'PULSE LENT': { wave: 1, acut: 0.35, ares: 0.4, envm: 0.3, adec: 0.8, pulse_width: 0.35, dist: 0.12 },
    'FUNK 84': { wave: 0, acut: 0.5, ares: 0.7, envm: 0.6, adec: 0.25, pulse_width: 0.75, dist: 0.3 },
    'CAVERNE': { wave: 0, acut: 0.18, ares: 0.45, envm: 0.5, adec: 0.7, pulse_width: 0.5, dist: 0.2 },
    'VELOURS': { wave: 1, acut: 0.3, ares: 0.72, envm: 0.85, adec: 0.55, pulse_width: 0.25, dist: 0.15 },
    'FUSION': { wave: 1, acut: 0.25, ares: 0.6, envm: 0.7, adec: 0.35, pulse_width: 0.8, dist: 0.65 },
    // [DNB] presets manuels du générateur DnB (moteur/dnb-presets.js) — root = note racine de la basse
    'BLN NEURO GRIND': { root: 33, wave: 1, acut: .3, ares: .7, envm: .75, adec: .42, pulse_width: .25, acc: .8, dist: .5, glide: .06,
      atk: .002, dec: .28, sus: .55, rel: .08, envDest: 0, envAmt: .5, lfoDest: 2, lfoRate: .8, lfoWave: 1, lfoDepth: .12 },
    'BLN LIQUID SWING': { root: 31, wave: 1, acut: .4, ares: .45, envm: .35, adec: .55, pulse_width: .55, acc: .45, dist: .2, glide: .05,
      atk: .01, dec: .45, sus: .7, rel: .12, envDest: 0, envAmt: .2, lfoDest: 2, lfoRate: .3, lfoWave: 0, lfoDepth: .12 },
    'BLN JUMP ROLLER': { root: 30, wave: 1, acut: .35, ares: .65, envm: .7, adec: .35, pulse_width: .15, acc: .85, dist: .4, glide: .09,
      atk: .002, dec: .22, sus: .55, rel: .08, envDest: 0, envAmt: .4, lfoDest: 2, lfoRate: 2, lfoWave: 1, lfoDepth: .35 },
    'BLN SUB ROUND': { root: 29, wave: 0, acut: .22, ares: .3, envm: .2, adec: .6, pulse_width: .5, acc: .45, dist: .12, glide: .04,
      atk: .006, dec: .5, sus: .8, rel: .12, envDest: 0, envAmt: .2, lfoDest: 2, lfoRate: .2, lfoWave: 0, lfoDepth: .1 } },
  // le style que « SON DANS LE STYLE » reprend quand on a choisi ce preset
  presetStyles: { 'BASIC': 'basic', 'MODULATED': 'modulated', 'DISTORTED': 'distorted', 'SUB ROND': 'basic', 'PWM FIN': 'modulated',
    'NEON SUB': 'basic', 'RUBAN': 'modulated', 'GRAVITE': 'basic', 'PULSE LENT': 'modulated', 'FUNK 84': 'distorted',
    'CAVERNE': 'basic', 'VELOURS': 'modulated', 'FUSION': 'distorted',
    'BLN NEURO GRIND': 'distorted', 'BLN LIQUID SWING': 'basic', 'BLN JUMP ROLLER': 'modulated', 'BLN SUB ROUND': 'basic' },

  // ---- le son, dans le worklet (texte autonome : n'utilise que E) ----
  dsp: function (E) {
    const SR = E.SR, blep = E.blep, OS = 2, TP = 2 * Math.PI;
    return {
      init(V) { V.m = { ph: 0, z1: 0, z2: 0, z3: 0, z4: 0, hp: 0, fe: 0, wow: 0, ac: 0, g: 0.1, k: 0, hpk: 0.02, dr: 1, dn: 1 }; return V.m; },
      noteOn(V, tr, leg) {
        const s = V.m || this.init(V), ac = V.vel > 0.85 ? 1 : 0;
        // glissé (legato) : l'enveloppe de filtre n'est pas relancée, l'accent garde son état
        if (!leg || !s.fe) { s.ac = ac; s.fe = 1; if (ac) s.wow = Math.min(1.6, s.wow * 0.65 + 1); }
      },
      noteOff() {},
      ctrl(V, tr, dt) {
        const s = V.m || this.init(V), p = tr.p;
        const dec = s.ac ? 0.2 : 0.18 * Math.pow(14, p.adec);
        s.fe *= Math.exp(-dt / (dec * 0.32)); s.wow *= Math.exp(-dt / 0.45);
        const oct = p.envm * s.fe * 4.8 + (s.ac ? p.acc * (s.fe * 2.2 + s.wow * 0.9) : 0) + (V.mCut || 0) * 4 + 0.35 * (V.semi - 48) / 12;
        const fc = Math.min(30 * Math.pow(2, p.acut * 8.2 + oct), SR * 0.42);
        s.g = 1 - Math.exp(-TP * fc / (SR * OS));
        s.k = Math.min(0.99, Math.max(0, p.ares + (V.mRes || 0) * 0.5)) * 4.1;
        s.hpk = 1 - Math.exp(-TP * 140 / (SR * OS));
        const d = 1 + p.dist * 10; s.dr = d; s.dn = 1 / Math.tanh(d);
      },
      tick(V, tr, f) {
        const s = V.m, p = tr.p, dt = Math.min(0.45, f / SR);
        let q = s.ph + dt; if (q >= 1) q -= 1; s.ph = q;
        let x;
        if (p.wave | 0) {
          // impulsion = différence de deux dents de scie décalées de la largeur : sans repliement (blep) et sans composante continue
          const w = 0.05 + 0.9 * Math.max(0, Math.min(1, p.pulse_width));
          let r = q + w; if (r >= 1) r -= 1;
          x = ((2 * q - 1 - blep(q, dt)) - (2 * r - 1 - blep(r, dt))) * 0.85;
        } else x = Math.sin(TP * q) * 1.15;
        const g = s.g, k = s.k;
        for (let o = 0; o < OS; o++) {
          s.hp += s.hpk * (s.z4 - s.hp);
          const u = Math.tanh(1.15 * (x - k * (s.z4 - s.hp)));
          s.z1 += g * (u - s.z1); s.z2 += g * (s.z1 - s.z2); s.z3 += g * (s.z2 - s.z3); s.z4 += g * (s.z3 - s.z4);
        }
        let y = s.z4 * (1 + k * 0.32) * (1 + (s.ac ? p.acc * 0.85 : 0));
        if (p.dist > 0.001) y = Math.tanh(y * s.dr) * s.dn * (0.55 + 0.45 / Math.sqrt(s.dr));
        return y * 0.95;
      }
    };
  }
});
