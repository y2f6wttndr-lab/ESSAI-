/* TAMBOUR·5 — module TEXT TO SPEECH (voix qui prononce une phrase), pour les pistes 5 à 8.
 * Chaque note dit la phrase depuis le début, à la hauteur jouée (en accord, la phrase est dite en harmonie) ; la dernière voyelle tient
 * tant que la note est tenue. Synthèse par formants : une source (dent de scie + souffle) passe dans trois filtres de voyelle (F1, F2, F3),
 * et les consonnes ajoutent un bruit filtré : fricatives (s, ch, f, z, v, j, th), occlusives (p, t, k, b, d, g : silence puis petit éclat),
 * sonantes (m, n, l, r, w, y). Lecture par langue :
 *   FRANÇAIS (lang 0) : ou, eu, au/eau, on/an/en, in/ain, un, ch, qu, ph, gn, ill, nasales, consonnes finales muettes, infinitifs en -er.
 *   ANGLAIS US (lang 1) : ee/ea, oo, ou/ow, ai/ay, oy/oi, th, sh, ch, ng, qu, magic-e (name, time, home), -tion.
 *   ESPAGNOL (lang 2) : ch, ll/y, ñ, j / g(e,i), c(e,i) / z, qu/gu, b/v, h muet, y, x = ks.
 *   JAPONAIS (lang 3) : rōmaji ET kana (hiragana / katakana, convertis en rōmaji avant la lecture : morae CV,
 *   shi/chi/tsu/fu, n, yōon, consonne doublée), comme les presets VOIX. Les kanji ne sont pas lus par ce moteur.
 * PHRASE choisit une phrase toute faite (la même dans les quatre langues) ; TEXTE LIBRE dit le texte tapé dans la fiche de la piste
 * (TB.setParam(piste, 'text', '...')). LANGUE choisit FR, EN US, ES ou JA. CARACTÈRE déplace les formants (homme/femme/enfant/grave, de -1 à 1)
 * sans toucher la hauteur jouée. PROSODIE donne la courbe de phrase : déclinaison, accent de voyelle, montée finale sur « ? ».
 * Licence : GPL-3.0 (voir CREDITS.md).
 */
TB_MODULE({
  id: 'tts', n: 'Text to speech', court: 'TTS', pistes: 'synthe', root: 48,
  mix: { drive: 0.1, send: 0.25, level: 0.7 },
  defaults: () => ({ phrase: 1, text: '', lang: 0, buzz: 0.8, breath: 0.15, formant_q: 0.6, decay: 0.4, cons: 0.6,
    dist: 0.15, vshift: 0, pros: 0.55, atk: 0.005, dec: 0.3, sus: 1, rel: 0.12, vel: 0.3 }),
  labels: [['phrase', 'buzz', 'breath', 'formant_q'], ['decay', 'cons', 'dist', 'gain']],
  ui: (H) => {
    // les phrases changent de langue avec LANGUE : le même numéro dit « bonjour », « hello », « hola » ou « konnichiwa »
    const L = [
      ['TEXTE LIBRE', 'A E I O U', 'BONJOUR', 'MOTEUR', 'SYNTHÉ', 'ROBOT', 'ALERTE', 'TAMBOUR', 'BIENVENUE', 'JE SUIS LA VOIX'],
      ['TEXTE LIBRE', 'A E I O U', 'HELLO', 'MOTOR', 'SYNTHESIZER', 'ROBOT', 'ALERT', 'TAMBOUR', 'WELCOME', 'I AM THE VOICE'],
      ['TEXTE LIBRE', 'A E I O U', 'HOLA', 'MOTOR', 'SINTETIZADOR', 'ROBOT', 'ALERTA', 'TAMBOR', 'BIENVENIDO', 'SOY LA VOZ'],
      ['TEXTE LIBRE', 'A I U E O', 'こんにちは', 'モーター', 'シンセサイザー', 'ロボット', 'アラート', '太鼓', 'ようこそ', 'わたしはこえ']
    ];
    const lg = (kv) => {
      const q = kv && kv.p && kv.p.lang;
      return q === 1 || q === '1' ? 1 : q === 2 || q === '2' ? 2 : q === 3 || q === '3' ? 3 : 0;
    };
    return {
      phrase: { type: 'enum', lbl: 'PHRASE', opts: L[0], dynf: (kv) => L[lg(kv)] },
      lang: H.en(['FR', 'EN US', 'ES', 'JA'], 'LANGUE'),
      buzz: H.lin(0, 1, 'VOIX', H.pct), breath: H.lin(0, 1, 'SOUFFLE', H.pct),
      formant_q: H.lin(0, 1, 'RÉSONANCE', H.pct),
      decay: H.lin(0, 1, 'DÉBIT', (x) => Math.round(0.08 * 1000 + x * 320) + ' ms'),
      cons: H.lin(0, 1, 'CONSONNES', H.pct), dist: H.lin(0, 1, 'DISTORSION', H.pct),
      vshift: H.lin(-1, 1, 'CARACTÈRE', H.bip),
      pros: H.lin(0, 1, 'PROSODIE', H.pct)
    };
  },
  pages: (P) => [{ n: 'PRINCIPAL', k: ['phrase', 'buzz', 'breath', 'formant_q', 'decay', 'cons', 'dist', 'gain'] },
    { n: 'LANGUE · VOIX', k: ['lang', 'vshift', 'pros', 'decay', 'cons', 'formant_q', 'buzz', 'breath'] },
    { n: 'AMPLI · JEU', k: ['atk', 'dec', 'sus', 'rel', 'vel', 'vmode', 'glide', 'tune'] },
    { n: 'MODULATION', k: P.MOD }, { n: 'MIX', k: P.MIX }],
  macros: [{ n: 'DÉBIT', d: [['decay', 0, 1]] }, { n: 'SOUFFLE', d: [['breath', 0, 1], ['buzz', 1, 0.2]] },
    { n: 'RÉSO', d: [['formant_q', 0.1, 0.95]] }, { n: 'DISTO', d: [['dist', 0, 0.9]] }],
  styles: { naturelle: { n: 'Naturelle' }, us: { n: 'EN US' }, es: { n: 'Espagnol' }, ja: { n: 'Japonais' },
    robot: { n: 'Robot' }, chuchote: { n: 'Chuchoté' }, radio: { n: 'Radio' } },
  random(kv, style, w, R) {
    const p = kv.p, u = (a, b) => a + R() * (b - a), j = (x, d) => Math.max(0, Math.min(1, x + (R() * 2 - 1) * d * (w || 1)));
    const S = {
      naturelle: { lang: 0, buzz: 0.72, breath: 0.16, formant_q: 0.55, decay: 0.42, cons: 0.65, dist: 0.02, vshift: 0, pros: 0.6 },
      us: { lang: 1, buzz: 0.7, breath: 0.17, formant_q: 0.55, decay: 0.42, cons: 0.68, dist: 0.02, vshift: 0.05, pros: 0.6 },
      es: { lang: 2, buzz: 0.7, breath: 0.16, formant_q: 0.55, decay: 0.43, cons: 0.67, dist: 0.02, vshift: 0.02, pros: 0.62 },
      ja: { lang: 3, buzz: 0.68, breath: 0.17, formant_q: 0.56, decay: 0.47, cons: 0.62, dist: 0.01, vshift: 0.04, pros: 0.55 },
      robot: { lang: 0, buzz: 0.9, breath: 0.05, formant_q: 0.85, decay: 0.3, cons: 0.6, dist: 0.5, vshift: -0.1, pros: 0.2 },
      chuchote: { lang: 0, buzz: 0.1, breath: 0.85, formant_q: 0.5, decay: 0.55, cons: 0.8, dist: 0, vshift: 0.1, pros: 0.5 },
      radio: { lang: 0, buzz: 0.75, breath: 0.2, formant_q: 0.7, decay: 0.4, cons: 0.6, dist: 0.75, vshift: -0.05, pros: 0.45 } }[style] || null;
    if (S) {
      for (const k in S) {
        // la langue est un choix entier ; vshift est signé et ne doit pas être ramené dans 0..1
        if (k === 'lang') p.lang = S[k];
        else if (k === 'vshift') p.vshift = Math.max(-1, Math.min(1, S[k] + (R() * 2 - 1) * 0.12 * (w || 1)));
        else p[k] = j(S[k], 0.12);
      }
    }
    else {
      // TOUT ALÉATOIRE : voix qui traverse les formants, souffle extrême, consonnes très présentes,
      // débit précipité ou suspendu — la phrase reste intelligible mais la voix devient étrange.
      Object.assign(p, { lang: R() * 4 | 0, buzz: u(0, 1), breath: u(0, 1), formant_q: u(0.2, 1), decay: u(0, 1),
        cons: u(0.2, 1), vshift: u(-0.8, 0.8), pros: u(0.2, 1),
        dist: R() < 0.55 ? u(0.1, 1) : 0 });
      Object.assign(p, { cut: 300 * Math.pow(53, R()), res: u(0, 0.75), ftype: R() < 0.65 ? 0 : [1, 2, 5, 6][R() * 4 | 0],
        envDest: R() * 3 | 0, envAmt: u(-0.5, 0.8), lfoDest: 1 + (R() * 6 | 0), lfoDepth: u(0.05, 0.7),
        lfoRate: 0.08 * Math.pow(400, R()), lfoWave: R() * 6 | 0, pan: R() < 0.4 ? u(-0.6, 0.6) : 0 });
    }
    if (!p.text) p.phrase = 1 + Math.floor(R() * 9);
    kv.style = style || '';
    return kv;
  },
  presets: {
    // --- voix de phrase (gardent le texte tapé : phrase 0) ---
    'NATURELLE': { phrase: 0, lang: 0, buzz: 0.72, breath: 0.16, formant_q: 0.55, decay: 0.42, cons: 0.65, dist: 0.02, vshift: 0, pros: 0.6 },
    'HOMME': { phrase: 0, lang: 0, buzz: 0.82, breath: 0.1, formant_q: 0.5, decay: 0.38, cons: 0.6, dist: 0.02, vshift: -0.35, pros: 0.55 },
    'FEMME': { phrase: 0, lang: 0, buzz: 0.6, breath: 0.2, formant_q: 0.62, decay: 0.44, cons: 0.68, dist: 0, vshift: 0.34, pros: 0.6 },
    'ENFANT': { phrase: 0, lang: 0, buzz: 0.58, breath: 0.22, formant_q: 0.66, decay: 0.5, cons: 0.7, dist: 0, vshift: 0.62, pros: 0.65 },
    'GRAVE': { phrase: 0, lang: 0, buzz: 0.88, breath: 0.07, formant_q: 0.52, decay: 0.36, cons: 0.58, dist: 0.05, vshift: -0.6, pros: 0.5 },
    'DOUCE': { phrase: 0, lang: 0, buzz: 0.45, breath: 0.35, formant_q: 0.5, decay: 0.5, cons: 0.55, dist: 0, vshift: 0.1, pros: 0.7 },
    'NARRATEUR': { phrase: 0, lang: 0, buzz: 0.76, breath: 0.12, formant_q: 0.6, decay: 0.34, cons: 0.7, dist: 0.02, vshift: -0.15, pros: 0.72 },
    'US NATURELLE': { phrase: 0, lang: 1, buzz: 0.7, breath: 0.17, formant_q: 0.55, decay: 0.42, cons: 0.68, dist: 0.02, vshift: 0.05, pros: 0.6 },
    'US HOMME': { phrase: 0, lang: 1, buzz: 0.8, breath: 0.1, formant_q: 0.5, decay: 0.38, cons: 0.62, dist: 0.03, vshift: -0.3, pros: 0.55 },
    'US FEMME': { phrase: 0, lang: 1, buzz: 0.58, breath: 0.2, formant_q: 0.62, decay: 0.44, cons: 0.7, dist: 0, vshift: 0.36, pros: 0.62 },
    'US NARRATEUR': { phrase: 0, lang: 1, buzz: 0.74, breath: 0.13, formant_q: 0.6, decay: 0.34, cons: 0.72, dist: 0.02, vshift: -0.12, pros: 0.72 },
    'US ENFANT': { phrase: 0, lang: 1, buzz: 0.56, breath: 0.22, formant_q: 0.66, decay: 0.5, cons: 0.72, dist: 0, vshift: 0.62, pros: 0.66 },
    // --- voix espagnoles et japonaises ---
    'ES NATURELLE': { phrase: 0, lang: 2, buzz: 0.7, breath: 0.16, formant_q: 0.55, decay: 0.43, cons: 0.67, dist: 0.02, vshift: 0.02, pros: 0.62 },
    'ES HOMME': { phrase: 0, lang: 2, buzz: 0.82, breath: 0.1, formant_q: 0.5, decay: 0.39, cons: 0.6, dist: 0.02, vshift: -0.32, pros: 0.56 },
    'ES FEMME': { phrase: 0, lang: 2, buzz: 0.6, breath: 0.2, formant_q: 0.62, decay: 0.45, cons: 0.69, dist: 0, vshift: 0.34, pros: 0.62 },
    'ES NARRATEUR': { phrase: 0, lang: 2, buzz: 0.75, breath: 0.12, formant_q: 0.6, decay: 0.35, cons: 0.71, dist: 0.02, vshift: -0.12, pros: 0.72 },
    'ES ENFANT': { phrase: 0, lang: 2, buzz: 0.57, breath: 0.22, formant_q: 0.66, decay: 0.5, cons: 0.72, dist: 0, vshift: 0.62, pros: 0.66 },
    'JA NATURELLE': { phrase: 0, lang: 3, buzz: 0.68, breath: 0.17, formant_q: 0.56, decay: 0.47, cons: 0.62, dist: 0.01, vshift: 0.04, pros: 0.55 },
    'JA HOMME': { phrase: 0, lang: 3, buzz: 0.8, breath: 0.1, formant_q: 0.5, decay: 0.4, cons: 0.58, dist: 0.02, vshift: -0.28, pros: 0.52 },
    'JA FEMME': { phrase: 0, lang: 3, buzz: 0.58, breath: 0.21, formant_q: 0.62, decay: 0.48, cons: 0.64, dist: 0, vshift: 0.34, pros: 0.58 },
    'JA NARRATEUR': { phrase: 0, lang: 3, buzz: 0.72, breath: 0.13, formant_q: 0.6, decay: 0.38, cons: 0.66, dist: 0.02, vshift: -0.1, pros: 0.66 },
    'JA ENFANT': { phrase: 0, lang: 3, buzz: 0.55, breath: 0.22, formant_q: 0.66, decay: 0.53, cons: 0.66, dist: 0, vshift: 0.6, pros: 0.6 },
    // --- voix d'effet (les noms JIANT d'origine) ---
    'PAROLE': { phrase: 2, buzz: 0.8, breath: 0.15, formant_q: 0.6, decay: 0.4, cons: 0.6, dist: 0.1 },
    'ROBOT': { phrase: 5, buzz: 0.95, breath: 0, formant_q: 0.9, decay: 0.25, cons: 0.5, dist: 0.7, vshift: -0.1, pros: 0.15 },
    'FANTÔME': { phrase: 7, buzz: 0.15, breath: 0.85, formant_q: 0.5, decay: 0.7, cons: 0.8, dist: 0, vshift: 0.1, pros: 0.4 },
    'ALERTE': { phrase: 6, buzz: 0.9, breath: 0.1, formant_q: 0.75, decay: 0.2, cons: 0.7, dist: 0.45, vshift: 0, pros: 0.25 },
    'RADIO': { phrase: 1, buzz: 0.7, breath: 0.2, formant_q: 0.7, decay: 0.3, cons: 0.6, dist: 0.45, vshift: -0.05, pros: 0.4 },
    'CHANTEUR': { phrase: 2, buzz: 0.55, breath: 0.12, formant_q: 0.55, decay: 0.45, cons: 0.75, dist: 0.12, vshift: 0.1, pros: 0.55 },
    'MACHINE': { phrase: 5, buzz: 0.95, breath: 0.05, formant_q: 0.9, decay: 0.2, cons: 0.5, dist: 0.65, vshift: -0.1, pros: 0.1 },
    'SOUFFLE': { phrase: 4, buzz: 0.2, breath: 0.9, formant_q: 0.45, decay: 0.7, cons: 0.85, dist: 0.05, vshift: 0.15, pros: 0.45 },
    'PRÉDICATEUR': { phrase: 7, buzz: 0.9, breath: 0.05, formant_q: 0.85, decay: 0.18, cons: 0.55, dist: 0.6, vshift: -0.15, pros: 0.3 },
    'SECRET': { phrase: 4, buzz: 0.1, breath: 0.9, formant_q: 0.5, decay: 0.75, cons: 0.85, dist: 0, vshift: 0.1, pros: 0.45 },
    'ONDE COURTE': { phrase: 6, buzz: 0.7, breath: 0.25, formant_q: 0.65, decay: 0.35, cons: 0.6, dist: 0.7, vshift: 0, pros: 0.2 },
    'SPECTRE': { phrase: 7, buzz: 0.2, breath: 0.8, formant_q: 0.55, decay: 0.65, cons: 0.75, dist: 0.1, vshift: 0.0, pros: 0.3 } },
  // le style que « SON DANS LE STYLE » reprend quand on a choisi ce preset
  presetStyles: { 'NATURELLE': 'naturelle', 'HOMME': 'naturelle', 'FEMME': 'naturelle', 'ENFANT': 'naturelle', 'GRAVE': 'naturelle',
    'DOUCE': 'naturelle', 'NARRATEUR': 'naturelle', 'US NATURELLE': 'us', 'US HOMME': 'us', 'US FEMME': 'us', 'US NARRATEUR': 'us',
    'US ENFANT': 'us', 'ES NATURELLE': 'es', 'ES HOMME': 'es', 'ES FEMME': 'es', 'ES NARRATEUR': 'es', 'ES ENFANT': 'es',
    'JA NATURELLE': 'ja', 'JA HOMME': 'ja', 'JA FEMME': 'ja', 'JA NARRATEUR': 'ja', 'JA ENFANT': 'ja',
    'PAROLE': 'naturelle', 'ROBOT': 'robot', 'FANTÔME': 'chuchote', 'ALERTE': 'robot', 'RADIO': 'radio',
    'CHANTEUR': 'naturelle', 'MACHINE': 'robot', 'SOUFFLE': 'chuchote', 'PRÉDICATEUR': 'robot', 'SECRET': 'chuchote',
    'ONDE COURTE': 'radio', 'SPECTRE': 'chuchote' },
  // langue de chaque preset : sert à grouper les voix dans l'écran PAROLE (0 FR, 1 EN US, 2 ES, 3 JA)
  presetLang: { 'US NATURELLE': 1, 'US HOMME': 1, 'US FEMME': 1, 'US NARRATEUR': 1, 'US ENFANT': 1,
    'ES NATURELLE': 2, 'ES HOMME': 2, 'ES FEMME': 2, 'ES NARRATEUR': 2, 'ES ENFANT': 2,
    'JA NATURELLE': 3, 'JA HOMME': 3, 'JA FEMME': 3, 'JA NARRATEUR': 3, 'JA ENFANT': 3 },

  // ---- le son, dans le worklet (texte autonome : n'utilise que E) ----
  dsp: function (E) {
    const SR = E.SR, blep = E.blep;
    // la même phrase dans chaque langue : le numéro de PHRASE garde son sens quand on change LANGUE
    const PHRASES = [
      ['', 'a e i o u', 'bonjour', 'moteur', 'synthé', 'robot', 'alerte', 'tambour', 'bienvenue', 'je suis la voix'],
      ['', 'a e i o u', 'hello', 'motor', 'synthesizer', 'robot', 'alert', 'tambour', 'welcome', 'i am the voice'],
      ['', 'a e i o u', 'hola', 'motor', 'sintetizador', 'robot', 'alerta', 'tambor', 'bienvenido', 'soy la voz'],
      ['', 'a i u e o', 'konnichiwa', 'mootaa', 'shintesaizaa', 'robotto', 'araato', 'taiko', 'yookoso', 'watashi wa koe']
    ];
    // voyelles : F1 et F2 (français, anglais US, espagnol, japonais, nasales françaises)
    const V0 = {
      a: [700, 1220], e: [400, 2000], E: [380, 1500], i: [280, 2250], o: [450, 800], u: [300, 870],
      U: [330, 1300],   // u japonais non arrondi (comme dans la voix)
      eh: [580, 1800], ax: [500, 1450], oe: [500, 1400], Y: [300, 1800],
      an: [650, 1100], on: [500, 900], in: [400, 1600], un: [500, 1400],
      ih: [400, 1900], ae: [660, 1700], aa: [750, 1100], ah: [620, 1200], ao: [600, 900], uh: [450, 1050], er: [480, 1350]
    };
    // segment : [type, F1, F2, durée (−1 = voyelle : suit le DÉBIT), voix, bruit, centre du bruit, Q du bruit]
    // types : 0 voyelle · 1 fricative · 2 occlusive · 3 sonante · 4 pause
    const C = {
      s: [1, 0, 0, .075, 0, 1, 6000, 3], S: [1, 0, 0, .085, 0, 1, 3000, 2.5], f: [1, 0, 0, .07, 0, .7, 2000, 1],
      z: [1, 0, 0, .07, .35, .8, 6000, 3], v: [1, 0, 0, .065, .35, .6, 2000, 1], j: [1, 0, 0, .075, .35, .8, 3000, 2.5],
      p: [2, 0, 0, .065, 0, 1, 900, 1.2], t: [2, 0, 0, .06, 0, 1, 4000, 1.5], k: [2, 0, 0, .065, 0, 1, 2000, 1.5],
      b: [2, 0, 0, .06, .3, .7, 900, 1.2], d: [2, 0, 0, .055, .3, .7, 4000, 1.5], g: [2, 0, 0, .06, .3, .7, 2000, 1.5],
      m: [3, 250, 1100, .06, .7, 0, 0, 1], n: [3, 250, 1600, .055, .7, 0, 0, 1],
      l: [3, 380, 1300, .05, .9, 0, 0, 1], r: [3, 450, 1200, .05, .8, .15, 1500, 1], h: [1, 0, 0, .05, 0, .5, 1500, .7],
      // anglais US
      T: [1, 0, 0, .06, 0, .45, 5000, 2], D: [1, 0, 0, .055, .4, .35, 4000, 2], Z: [1, 0, 0, .07, .5, .55, 2800, 1.8],
      C: [2, 0, 0, .07, 0, .95, 3000, 2], J: [2, 0, 0, .07, .35, .8, 3000, 2], N: [3, 250, 2000, .055, .7, 0, 0, 1],
      w: [3, 300, 700, .05, .8, 0, 0, 1], y: [3, 280, 2250, .05, .8, 0, 0, 1],
      // espagnol (jota, rr) et japonais (tsu)
      X: [1, 0, 0, .07, 0, .55, 1500, 1.2], rr: [3, 450, 1200, .085, .85, .15, 1500, 1],
      ts: [2, 0, 0, .06, 0, .9, 6000, 2],
      // le r français (uvulaire, frotté) et le r anglais (sonante) ; zh de « je »
      R: [1, 0, 0, .06, .35, .45, 1300, 1.2]
    };
    const ALIAS = { sh: 'S', ch: 'C', ny: 'n', ng: 'N', th: 'T', dh: 'D', zh: 'Z', j: 'j', x: 'k' };
    const cache = new Map();

    /* ---------------- français : lettres → phonèmes ---------------- */
    function g2pFR(w) {
      let s = String(w || '').toLowerCase().replace(/[’'`]/g, '').replace(/œ/g, 'oe').replace(/æ/g, 'e');
      const EX = {
        et: ['e'], est: ['eh'], cest: ['s', 'eh'], sept: ['s', 'eh', 't'], six: ['s', 'i', 's'], dix: ['d', 'i', 's'],
        huit: ['w', 'i', 't'], deux: ['d', 'oe'], trois: ['t', 'R', 'w', 'a'], un: ['un'], une: ['Y', 'n'], homme: ['o', 'm'],
        femme: ['f', 'a', 'm'], monsieur: ['m', 'Y', 's', 'y', 'oe'], oui: ['w', 'i'], non: ['n', 'on'], cinq: ['s', 'in', 'k'],
        les: ['l', 'e'], des: ['d', 'e'], ces: ['s', 'e'], mes: ['m', 'e'], tes: ['t', 'e'], ses: ['s', 'e'],
        ville: ['v', 'i', 'l'], mille: ['m', 'i', 'l'], tranquille: ['t', 'R', 'an', 'k', 'i', 'l']
      };
      if (EX[s]) return EX[s].slice();
      // fin muette AVANT les accents : « synthé » garde son é, « porte » perd son e (et fait sonner le t)
      let garde = 0;
      if (s.length > 2 && /[^éèêë]es$/.test(s)) { s = s.slice(0, -1); garde = 1; }
      if (s.length > 2 && /e$/.test(s)) { s = s.slice(0, -1); garde = 1; }
      if (!garde && s.length > 1) {
        for (let k = 0; k < 3; k++) {
          const d = s[s.length - 1], av = s[s.length - 2] || '';
          if ('stdxz'.includes(d) || d === 'p') { s = s.slice(0, -1); continue; }
          if (d === 'c' && 'nmr'.includes(av)) { s = s.slice(0, -1); continue; }
          if (d === 'g' && 'nm'.includes(av)) { s = s.slice(0, -1); continue; }
          break;
        }
        // infinitif en -er : « chanter » → « chanté » (mer, hier, hiver, fer, cher gardent leur r)
        if (/er$/.test(s) && s.length >= 5 && !/(eur|ier|ver|mer|fer|cher)$/.test(s)) { s = s.slice(0, -2) + 'e'; garde = 2; }
      }
      s = s.replace(/[àâä]/g, 'a').replace(/[é]/g, '1').replace(/[èêë]/g, 'E').replace(/[îï]/g, 'i')
        .replace(/[ôö]/g, 'o').replace(/[ùûü]/g, 'u').replace(/ç/g, 's').replace(/ÿ/g, 'i');
      const o = [], V = 'aeiouyE1';
      const voy = (k) => k >= 0 && k < s.length && V.includes(s[k]);
      const n = s.length;
      for (let i = 0; i < n; i++) {
        const c = s[i], n1 = s[i + 1] || '', n2 = s[i + 2] || '', n3 = s[i + 3] || '';
        if (c === 'c' && n1 === 'h') { o.push('S'); i++; continue; }
        if (c === 'p' && n1 === 'h') { o.push('f'); i++; continue; }
        if (c === 't' && n1 === 'h') { o.push('t'); i++; continue; }
        if (c === 'g' && n1 === 'n') { o.push('n', 'y'); i++; continue; }
        if (c === 'q' && n1 === 'u') { o.push('k'); i++; continue; }
        if (c === 'g' && n1 === 'u' && 'eiyE'.includes(n2)) { o.push('g'); i++; continue; }
        if ((c === 'a' || c === 'e' || c === 'o') && n1 === 'i' && n2 === 'l') {
          o.push(c === 'a' ? 'a' : c === 'e' ? 'eh' : 'w', 'y'); i += 2; continue;
        }
        if (c === 'e' && n1 === 'u' && n2 === 'i' && n3 === 'l') { o.push('oe', 'y'); i += 3; continue; }
        if (c === 'i' && n1 === 'l' && n2 === 'l') { o.push('i', 'y'); i += 2; continue; }
        if (c === 't' && n1 === 'i' && n2 === 'o' && n3 === 'n') { o.push('s', 'y', 'on'); i += 3; continue; }
        if (s.startsWith('eau', i)) { o.push('o'); i += 2; continue; }
        if (c === 'i' && n1 === 'e' && n2 === 'n') { o.push('y', 'in'); i += 2; continue; }
        if (c === 'o' && n1 === 'i' && n2 === 'n') { o.push('w', 'in'); i += 2; continue; }
        if ((c === 'a' || c === 'e') && n1 === 'i' && n2 === 'n') { o.push('in'); i += 2; continue; }
        if ('ae'.includes(c) && (n1 === 'n' || n1 === 'm') && (i + 2 >= n || !V.includes(n2) && n2 !== n1)) { o.push('an'); i++; continue; }
        if (c === 'o' && (n1 === 'n' || n1 === 'm') && (i + 2 >= n || !V.includes(n2) && n2 !== n1)) { o.push('on'); i++; continue; }
        if ((c === 'i' || c === 'y') && (n1 === 'n' || n1 === 'm') && (i + 2 >= n || !V.includes(n2) && n2 !== n1)) { o.push('in'); i++; continue; }
        if (c === 'u' && (n1 === 'n' || n1 === 'm') && (i + 2 >= n || !V.includes(n2) && n2 !== n1)) { o.push('un'); i++; continue; }
        if (c === 'o' && n1 === 'i') { o.push('w', 'a'); i++; continue; }
        if (c === 'a' && n1 === 'u') { o.push('o'); i++; continue; }
        if (c === 'e' && n1 === 'u') { o.push('oe'); i++; continue; }
        if ((c === 'a' || c === 'e') && n1 === 'i') { o.push('eh'); i++; continue; }
        if (c === 'o' && n1 === 'u') { o.push('u'); i++; continue; }
        if (c === 'a' && n1 === 'y') { o.push('eh', 'i'); i++; continue; }
        if (c === 'o' && n1 === 'y') { o.push('w', 'a', 'i'); i++; continue; }
        if (c === 'u' && n1 === 'i') { o.push('Y', 'i'); i++; continue; }
        if (c === 'y' && i === 0 && voy(1)) { o.push('y'); continue; }
        if (c === 'y') { o.push('i'); continue; }
        if (c === 'a') { o.push('a'); continue; }
        if (c === 'E') { o.push('eh'); continue; }
        if (c === '1') { o.push('e'); continue; }
        if (c === 'e') { o.push(i === n - 1 ? (garde === 2 ? 'e' : 'ax') : 'e'); continue; }
        if (c === 'i') { o.push('i'); continue; }
        if (c === 'o') { o.push('o'); continue; }
        if (c === 'u') { o.push('Y'); continue; }
        if (c === 'c') { o.push(n1 && 'eiyE1'.includes(n1) ? 's' : 'k'); continue; }
        if (c === 'g') { o.push(n1 && 'eiyE1'.includes(n1) ? 'Z' : 'g'); continue; }
        if (c === 'j') { o.push('Z'); continue; }
        if (c === 's') { o.push(voy(i - 1) && voy(i + 1) ? 'z' : 's'); continue; }
        if (c === 'r') { o.push('R'); continue; }
        if (c === 'x') { o.push('k', 's'); continue; }
        if (c === 'h') continue;
        if (c === 'w') { o.push('w'); continue; }
        if (c === n1) continue;
        if ('bdfklmnptvz'.includes(c)) o.push(c);
      }
      return o;
    }
    /* ---------------- anglais US : lettres → phonèmes ---------------- */
    function g2pEN(w) {
      const o = [], R = [['tion', ['S', 'ax', 'n']], ['igh', ['aa', 'i']], ['ough', ['ao']], ['th', ['T']], ['sh', ['S']],
        ['ch', ['C']], ['ph', ['f']], ['ck', ['k']], ['ng', ['N']], ['qu', ['k', 'w']], ['wh', ['w']], ['ee', ['i']],
        ['ea', ['i']], ['oo', ['u']], ['ou', ['ah', 'u']], ['ow', ['o', 'u']], ['ai', ['eh', 'i']], ['ay', ['eh', 'i']],
        ['oy', ['o', 'i']], ['oi', ['o', 'i']], ['er', ['er']], ['ir', ['er']], ['ur', ['er']], ['ar', ['aa', 'r']],
        ['or', ['ao', 'r']], ['au', ['ao']], ['aw', ['ao']], ['ei', ['eh', 'i']], ['ie', ['i']], ['ue', ['u']]];
      const magic = /^[aeiou][bcdfgklmnprstvz]e$/;
      for (let i = 0; i < w.length;) {
        let hit = 0;
        for (const [s, p] of R) if (w.startsWith(s, i)) { o.push(...p); i += s.length; hit = 1; break; }
        if (hit) continue;
        const c = w[i], m3 = w.substr(i, 3);
        if ('aeiou'.includes(c)) {
          if (magic.test(m3) && i + 3 === w.length) {
            o.push({ a: 'eh', e: 'i', i: 'aa', o: 'o', u: 'u' }[c]);
            if (c === 'i') o.push('i');
            o.push(m3[1] === 'c' ? 's' : m3[1] === 'g' ? 'J' : m3[1]);
            i += 3; continue;
          }
          o.push({ a: 'ae', e: 'eh', i: 'ih', o: 'aa', u: 'ah' }[c]); i++; continue;
        }
        if (c === 'y') { o.push(i === 0 ? 'y' : 'i'); i++; continue; }
        if (c === 'c') { o.push('eiy'.includes(w[i + 1] || '') ? 's' : 'k'); i++; continue; }
        if (c === 'x') { o.push('k', 's'); i++; continue; }
        if (c === 'r') { o.push('r'); i++; continue; }
        if (c === 'j') { o.push('J'); i++; continue; }
        if ('bdfghklmnpqtvz'.includes(c)) o.push(c);
        i++;
      }
      return o;
    }
    /* ---------------- espagnol : lettres → phonèmes (seseo, proche du module VOIX) ---------------- */
    function g2pES(w) {
      const o = [], V = 'aeiouáéíóú';
      w = String(w || '').toLowerCase().replace(/[’'`]/g, '');
      for (let i = 0; i < w.length; i++) {
        const c = w[i], n = w[i + 1] || '', n2 = w[i + 2] || '';
        if (V.includes(c)) { o.push({ 'á': 'a', 'é': 'e', 'í': 'i', 'ó': 'o', 'ú': 'u' }[c] || c); continue; }
        if (c === 'ü') { o.push('u'); continue; }
        if (c === 'ñ') { o.push('n', 'y'); continue; }
        if (c === 'c' && n === 'h') { o.push('ch'); i++; continue; }
        if (c === 'l' && n === 'l') { o.push('y'); i++; continue; }
        if (c === 'r' && n === 'r') { o.push('rr'); i++; continue; }
        if (c === 'r') { o.push((i === 0 || 'lns'.includes(w[i - 1] || '')) ? 'rr' : 'r'); continue; }
        if (c === 'q' && n === 'u' && 'ei'.includes(n2)) { o.push('k'); i++; continue; }
        if (c === 'q') { o.push('k'); continue; }
        if (c === 'g' && n === 'ü') { o.push('g', 'u'); i++; continue; }
        if (c === 'g' && n === 'u' && 'ei'.includes(n2)) { o.push('g'); i++; continue; }
        if (c === 'g' && 'ei'.includes(n)) { o.push('X'); continue; }
        if (c === 'g') { o.push('g'); continue; }
        if (c === 'c' && 'ei'.includes(n)) { o.push('s'); continue; }
        if (c === 'c') { o.push('k'); continue; }
        if (c === 'z') { o.push('s'); continue; }
        if (c === 'j') { o.push('X'); continue; }
        if (c === 'h') continue;
        if (c === 'v') { o.push('b'); continue; }
        if (c === 'y') { o.push(i === w.length - 1 || !V.includes(n) ? 'i' : 'y'); continue; }
        if (c === 'x') { o.push('k', 's'); continue; }
        if (c === 'w') { o.push('w'); continue; }
        if (c === 'k') { o.push('k'); continue; }
        if ('bdfmnlpst'.includes(c)) o.push(c);
      }
      // diphtongues : i/u faibles collés à une voyelle forte deviennent y/w
      for (let i = 0; i < o.length; i++) {
        const p = o[i]; if (p !== 'i' && p !== 'u') continue;
        const pr = o[i - 1], nx = o[i + 1];
        if ((nx === 'a' || nx === 'e' || nx === 'o') || (pr === 'a' || pr === 'e' || pr === 'o')) o[i] = p === 'i' ? 'y' : 'w';
      }
      return o;
    }
    /* ---------------- japonais : kana → rōmaji (hiragana / katakana) ---------------- */
    // Le moteur lit le rōmaji (morae CV). Les phrases japonaises des presets sont écrites en kana :
    // on les ramène au rōmaji avant g2pJA. Les kanji restent hors de portée d'un synthétiseur par règles.
    const KANA = {
      'あ':'a','い':'i','う':'u','え':'e','お':'o','か':'ka','き':'ki','く':'ku','け':'ke','こ':'ko',
      'が':'ga','ぎ':'gi','ぐ':'gu','げ':'ge','ご':'go','さ':'sa','し':'shi','す':'su','せ':'se','そ':'so',
      'ざ':'za','じ':'ji','ず':'zu','ぜ':'ze','ぞ':'zo','た':'ta','ち':'chi','つ':'tsu','て':'te','と':'to',
      'だ':'da','ぢ':'ji','づ':'zu','で':'de','ど':'do','な':'na','に':'ni','ぬ':'nu','ね':'ne','の':'no',
      'は':'ha','ひ':'hi','ふ':'fu','へ':'he','ほ':'ho','ば':'ba','び':'bi','ぶ':'bu','べ':'be','ぼ':'bo',
      'ぱ':'pa','ぴ':'pi','ぷ':'pu','ぺ':'pe','ぽ':'po','ま':'ma','み':'mi','む':'mu','め':'me','も':'mo',
      'や':'ya','ゆ':'yu','よ':'yo','ら':'ra','り':'ri','る':'ru','れ':'re','ろ':'ro','わ':'wa','ゐ':'wi',
      'ゑ':'we','を':'o','ん':'n','ゔ':'vu',
      'ぁ':'a','ぃ':'i','ぅ':'u','ぇ':'e','ぉ':'o','ゃ':'ya','ゅ':'yu','ょ':'yo','ゎ':'wa'
    };
    // yōon (きゃ…) et sons étrangers (ふぁ, てぃ, うぃ…) : deux ou trois kana pour une syllabe
    const KANA2 = {
      'きゃ':'kya','きゅ':'kyu','きょ':'kyo','ぎゃ':'gya','ぎゅ':'gyu','ぎょ':'gyo',
      'しゃ':'sha','しゅ':'shu','しょ':'sho','じゃ':'ja','じゅ':'ju','じょ':'jo',
      'ちゃ':'cha','ちゅ':'chu','ちょ':'cho','ぢゃ':'ja','ぢゅ':'ju','ぢょ':'jo',
      'にゃ':'nya','にゅ':'nyu','にょ':'nyo','ひゃ':'hya','ひゅ':'hyu','ひょ':'hyo',
      'びゃ':'bya','びゅ':'byu','びょ':'byo','ぴゃ':'pya','ぴゅ':'pyu','ぴょ':'pyo',
      'みゃ':'mya','みゅ':'myu','みょ':'myo','りゃ':'rya','りゅ':'ryu','りょ':'ryo',
      'ふぁ':'fa','ふぃ':'fi','ふぇ':'fe','ふぉ':'fo','てぃ':'ti','でぃ':'di',
      'うぃ':'wi','うぇ':'we','うぉ':'wo','しぇ':'she','じぇ':'je','ちぇ':'che',
      'つぁ':'tsa','つぃ':'tsi','つぇ':'tse','つぉ':'tso','ゔぁ':'va','ゔぃ':'vi','ゔぇ':'ve','ゔぉ':'vo'
    };
    function kanaToRomaji(s) {
      let t = String(s || '');
      // katakana → hiragana (même tableau)
      t = t.replace(/[\u30A1-\u30F6]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));
      if (!/[\u3041-\u3096]/.test(t)) return t;
      let o = '', i = 0, sokuon = false;
      while (i < t.length) {
        const c = t[i], n = t[i + 1] || '';
        if (c === 'っ') { sokuon = true; i++; continue; }              // petite tsu : double la consonne suivante
        if (c === 'ー') { const v = (o.match(/[aeiou]$/) || [''])[0]; if (v) o += v; i++; continue; }
        const tri = c + n + (t[i + 2] || ''), bi = c + n;
        let r = '', pas = 1;
        if (KANA2[tri]) { r = KANA2[tri]; pas = 3; }
        else if (KANA2[bi]) { r = KANA2[bi]; pas = 2; }
        else if (KANA[c]) { r = KANA[c]; pas = 1; }
        if (!r) { i += 1; continue; }                                   // kanji ou signe inconnu : ignoré
        if (sokuon && r) {
          // っか → kka, っし → sshi, っち → tchi, っつ → ttsu (même découpe que g2pJA)
          const d = r.startsWith('ch') || r.startsWith('ts') ? 't' : r[0];
          o += d; sokuon = false;
        }
        o += r; i += pas;
      }
      return o;
    }
    /* ---------------- japonais : rōmaji → phonèmes (même principe que le module VOIX) ---------------- */
    function g2pJA(w) {
      const o = [], V = 'aeiou';
      let i = 0;
      w = String(w || '').toLowerCase().replace(/[’'`]/g, '');
      while (i < w.length) {
        const c = w[i], n = w[i + 1] || '';
        if (V.includes(c)) { o.push(c === 'u' ? 'U' : c); i++; continue; }
        if (c === n && c !== 'n') { if (C[c] || ALIAS[c]) o.push(c); i++; continue; }   // consonne doublée (っ) : on la répète
        const tri = w.substr(i, 3), bi = w.substr(i, 2);
        if (tri === 'shi') { o.push('sh', 'i'); i += 3; continue; }
        if (tri === 'chi') { o.push('ch', 'i'); i += 3; continue; }
        if (tri === 'tsu') { o.push('ts', 'U'); i += 3; continue; }
        if (bi === 'fu') { o.push('f', 'U'); i += 2; continue; }
        if (bi === 'sh' || bi === 'ch') { o.push(bi); i += 2; continue; }
        if (c === 'n' && !V.includes(n) && n !== 'y') { o.push('n'); i++; continue; }
        if (n === 'y') { o.push(c === 'r' ? 'r' : c, 'y'); i += 2; continue; }
        if (c === 'r') { o.push('r'); i++; continue; }
        if (c === 'j') { o.push('j'); i++; continue; }
        if (V0[c] || C[c] || ALIAS[c]) o.push(c);
        i++;
      }
      return o;
    }
    /* ---------------- phonèmes → segments ---------------- */
    function segs(ph) {
      const out = [];
      for (let k = 0; k < ph.length; k++) {
        const p = ph[k];
        if (V0[p]) out.push([0, V0[p][0], V0[p][1], -1, 1, 0, 0, 1]);
        else {
          const key = C[p] ? p : ALIAS[p];
          if (key && C[key]) out.push(C[key].slice());
        }
      }
      return out;
    }
    // un mot dit en une fois (l'apostrophe du français ne coupe pas le mot : l'amour → lamour)
    function parse(txt, lang) {
      txt = String(txt || '').toLowerCase().slice(0, 120);
      if (lang === 3) txt = kanaToRomaji(txt);
      const key = lang + '|' + txt;
      if (cache.has(key)) return cache.get(key);
      const out = [];
      const mots = txt.replace(/[?]/g, ' ').split(/\s+/).filter(Boolean);
      const q = /[?]\s*$/.test(txt);
      for (const m of mots) {
        for (const w of m.split(/[-_']/)) {
          if (!w) continue;
          const seg = segs(lang === 2 ? g2pES(w) : lang === 3 ? g2pJA(w) : lang ? g2pEN(w) : g2pFR(w));
          if (seg.length) { out.push(...seg); out.push([4, 0, 0, .075, 0, 0, 0, 1]); }
        }
      }
      out.q = q;
      while (out.length && out[out.length - 1][0] === 4) out.pop();
      if (!out.length) out.push([0, 700, 1220, -1, 1, 0, 0, 1]);
      if (cache.size > 64) cache.clear();
      cache.set(key, out);
      return out;
    }
    // filtre d'état (TPT) : coefficients au rythme de contrôle, passe-bande au rythme audio
    const coef = (c, f, q) => { const g = Math.tan(Math.PI * Math.min(f, SR * 0.45) / SR), k = 1 / q; c.a1 = 1 / (1 + g * (g + k)); c.a2 = g * c.a1; c.a3 = g * c.a2; };
    const bp = (c, x) => { const v3 = x - c.z2, v1 = c.a1 * c.z1 + c.a2 * v3, v2 = c.z2 + c.a2 * c.z1 + c.a3 * v3; c.z1 = 2 * v1 - c.z1; c.z2 = 2 * v2 - c.z2; return v1; };
    const flt = () => ({ a1: 1, a2: 0, a3: 0, z1: 0, z2: 0 });
    return {
      init(V) {
        V.m = { ph: 0, L: null, seg: 0, st: 0, f1: 700, f2: 1220, va: 0, na: 0, nf: 3000, nq: 1,
          F1: flt(), F2: flt(), F3: flt(), FN: flt(), q: 0, f0m: 0, acc: 0, jit: 1 };
        return V.m;
      },
      noteOn(V, tr, leg) {
        const s = V.m || this.init(V), p = tr.p, lg = p.lang | 0, ph = p.phrase | 0;
        const txt = ph > 0 ? (((PHRASES[lg] || PHRASES[0])[ph]) || (PHRASES[lg] || PHRASES[0])[1]) : (p.text || PHRASES[lg][1]);
        s.L = parse(txt, lg); s.q = s.L.q ? 1 : 0;
        s.seg = 0; s.st = 0; s.f0m = 0; s.acc = 0;
        if (!leg) { const g = s.L[0]; s.f1 = g[1] || 700; s.f2 = g[2] || 1220; s.va = 0; s.na = 0; }
      },
      noteOff() {},
      ctrl(V, tr, dt) {
        const s = V.m || this.init(V), p = tr.p;
        if (!s.L) s.L = parse(PHRASES[0][1], 0);
        const L = s.L, pros = p.pros == null ? 0.55 : p.pros, vd = 0.085 + p.decay * 0.34;
        let g = L[s.seg], d = g[3] < 0 ? vd : g[3] * (0.7 + 0.6 * p.decay);
        s.st += dt;
        // la dernière voyelle d'une phrase se tient : la note décide de sa longueur
        if (s.st >= d && s.seg < L.length - 1) {
          s.seg++; s.st = 0; g = L[s.seg];
          d = g[3] < 0 ? vd : g[3] * (0.7 + 0.6 * p.decay);
          if (g[0] === 0) s.acc = 1;
        }
        const last = s.seg >= L.length - 1, held = last && (g[0] === 0 || g[0] === 3), over = !held && last && s.st >= d;
        let va = g[4], na = g[5];
        if (g[0] === 2) { const cl = d * 0.65; if (s.st < cl) na = 0; else { va = 0; na *= Math.exp(-(s.st - cl) / 0.012); } }
        if (g[0] === 4 || over) { va = 0; na = 0; }
        const ka = 1 - Math.exp(-dt / 0.008), kf = 1 - Math.exp(-dt / 0.03);
        s.va += (va - s.va) * ka; s.na += (na - s.na) * ka;
        s.f1 += (g[1] - s.f1) * kf; s.f2 += (g[2] - s.f2) * kf;
        if (g[6]) { s.nf = g[6]; s.nq = g[7]; }
        // prosodie : déclinaison de la phrase, montée sur « ? », accent au début de chaque voyelle
        const u = L.length > 1 ? s.seg / (L.length - 1) : 1;
        s.f0m = pros * (0.028 - 0.056 * u + (s.q ? 0.075 * Math.max(0, (u - 0.6) / 0.4) : 0));
        s.acc *= Math.exp(-dt / 0.09);
        const sh = Math.pow(2, (V.mCut || 0) * 0.5 + (p.vshift || 0) * 0.45), q = 2 + p.formant_q * 14;
        coef(s.F1, s.f1 * sh, q); coef(s.F2, s.f2 * sh, q * 1.3); coef(s.F3, 2550 * sh, 260); coef(s.FN, s.nf, s.nq);
      },
      tick(V, tr, f) {
        const s = V.m, p = tr.p, pros = p.pros == null ? 0.55 : p.pros;
        // prosodie appliquée à la fréquence AVANT le pas de phase, puis micro-jitter : deux voix ne sont jamais parfaitement droites
        f *= 1 + (s.f0m || 0) + (s.acc || 0) * 0.012 * pros;
        const dt = Math.min(0.45, f * (s.jit || 1) / SR);
        let q = s.ph + dt; if (q >= 1) { q -= 1; s.jit = 1 + (Math.random() * 2 - 1) * 0.005 * (1 + pros); }
        s.ph = q;
        const saw = 2 * q - 1 - blep(q, dt), nz = Math.random() * 2 - 1;
        const src = (saw * p.buzz + nz * p.breath * 0.6) * s.va;
        const voiced = bp(s.F1, src) * 1.1 + bp(s.F2, src) * 0.75 + bp(s.F3, src) * 0.34;
        const cons = bp(s.FN, nz) * s.na * p.cons * 1.6;
        let y = voiced + cons;
        if (p.dist > 0.01) { const dr = 1 + p.dist * 12; y = Math.tanh(y * dr) / Math.sqrt(dr); }
        return y * 0.9;
      }
    };
  }
});
