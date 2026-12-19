const MODS = {"acid":(function (E) {
    const SR = E.SR, blep = E.blep, OS = 2;
    return {
      init(V) { V.m = { ph: 0, z1: 0, z2: 0, z3: 0, z4: 0, hp: 0, fe: 0, wow: 0, ac: 0, g: 0.1, k: 0, hpk: 0.02, dr: 1 }; return V.m; },
      noteOn(V, tr, leg) {
        const s = V.m || this.init(V), ac = V.vel > 0.85 ? 1 : 0;
        // glissé (legato) : l'enveloppe de filtre n'est pas relancée, l'accent garde son état
        if (!leg || !s.fe) { s.ac = ac; s.fe = 1; if (ac) s.wow = Math.min(1.6, s.wow * 0.65 + 1); }
      },
      noteOff() {},
      ctrl(V, tr, dt) {
        const s = V.m || this.init(V), p = tr.p;
        const dec = s.ac ? 0.2 : 0.18 * Math.pow(14, p.adec);   // accent : decay court et fixe
        s.fe *= Math.exp(-dt / (dec * 0.32)); s.wow *= Math.exp(-dt / 0.45);
        const oct = p.envm * s.fe * 4.8 + (s.ac ? p.acc * (s.fe * 2.2 + s.wow * 0.9) : 0) + (V.mCut || 0) * 4 + 0.35 * (V.semi - 48) / 12;
        const fc = Math.min(30 * Math.pow(2, p.acut * 8.2 + oct), SR * 0.42);
        s.g = 1 - Math.exp(-2 * Math.PI * fc / (SR * OS));
        s.k = Math.min(0.99, Math.max(0, p.ares + (V.mRes || 0) * 0.5)) * 4.1;
        s.hpk = 1 - Math.exp(-2 * Math.PI * 140 / (SR * OS));
        const d = 1 + p.dist * 10; s.dr = d; s.dn = 1 / Math.tanh(d);
      },
      tick(V, tr, f) {
        const s = V.m, p = tr.p, dt = Math.min(0.45, f / SR);
        let q = s.ph + dt; if (q >= 1) q -= 1; s.ph = q;
        let x;
        if (p.wave | 0) { let r = q + 0.5; if (r >= 1) r -= 1; x = ((2 * q - 1 - blep(q, dt)) - (2 * r - 1 - blep(r, dt))) * 0.85; }
        else x = 2 * q - 1 - blep(q, dt);
        const g = s.g, k = s.k;
        // échelle 4 pôles saturée, suréchantillonnée ×2 ; la boucle de retour passe par un passe-haut (graves amincis avec la résonance)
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
  }),"bassline":(function (E) {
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
  }),"tts":(function (E) {
    const SR = E.SR, blep = E.blep;
    // la même phrase dans chaque langue : le numéro de PHRASE garde son sens quand on change LANGUE
    const PHRASES = [
      ['', 'a e i o u', 'bonjour', 'moteur', 'synthé', 'robot', 'alerte', 'tambour', 'bienvenue', 'je suis la voix'],
      ['', 'a e i o u', 'hello', 'motor', 'synthesizer', 'robot', 'alert', 'tambour', 'welcome', 'i am the voice']
    ];
    // voyelles : F1 et F2 (français, anglais US, nasales françaises)
    const V0 = {
      a: [700, 1220], e: [400, 2000], E: [380, 1500], i: [280, 2250], o: [450, 800], u: [300, 870],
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
      const key = lang + '|' + txt;
      if (cache.has(key)) return cache.get(key);
      const out = [];
      const mots = txt.replace(/[?]/g, ' ').split(/\s+/).filter(Boolean);
      const q = /[?]\s*$/.test(txt);
      for (const m of mots) {
        for (const w of m.split(/[-_']/)) {
          if (!w) continue;
          const seg = segs(lang ? g2pEN(w) : g2pFR(w));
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
  }),"acoustique":(function (E) {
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
  })};
