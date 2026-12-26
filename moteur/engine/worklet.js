/* FICHIER FABRIQUÉ — ne pas modifier à la main.
 * Processeurs déconstruits (worklet/parties/) + DSP des modules (briques/sources/modules/).
 * Régénérer : node moteur-audio/outils/assembler.js
 * Licence : GPL-3.0 (voir CREDITS.md).
 */
(function () {
'use strict';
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
function TB_AUDIO_WORKLET(MODS) {
'use strict';
const SR=sampleRate,TP=2*Math.PI,CR=16;
const clamp=(x,a=0,b=1)=>x<a?a:x>b?b:x;
const rnd=()=>Math.random()*2-1;
const st2r=s=>Math.pow(2,s/12);
function blep(t,dt){if(t<dt){t/=dt;return t+t-t*t-1;}if(t>1-dt){t=(t-1)/dt;return t*t+t+t+1;}return 0;}
const coef=t=>1-Math.exp(-4.6/(Math.max(.0005,t)*SR));
// ---- enveloppe ADSR ----
class ADSR{constructor(){this.v=0;this.s=0;}
 on(leg){if(!leg||this.s==0||this.s==4)this.s=1;}
 off(){if(this.s)this.s=4;}
 tick(a,d,s,r){switch(this.s){
  case 1:this.v+=1/(Math.max(.0005,a)*SR);if(this.v>=1){this.v=1;this.s=2;}break;
  case 2:if(d!==this.dk){this.dk=d;this.dc=coef(d);}this.v+=(s-this.v)*this.dc;if(Math.abs(this.v-s)<1e-4){this.v=s;this.s=3;}break;
  case 3:this.v=s;break;
  case 4:if(r!==this.rk){this.rk=r;this.rc=coef(r);}this.v+=(0-this.v)*this.rc;if(this.v<1e-4){this.v=0;this.s=0;}break;}
  return this.v;}}
// ---- filtre d'état variable (TPT) + modes de JIANT ----
class Filt{constructor(){this.i1=0;this.i2=0;this.j1=0;this.j2=0;this.g=.5;this.k=1.4;this.a1=0;this.a2=0;this.a3=0;this.buf=null;this.w=0;this.cl=0;this.N=100;this.fb=0;this.d=.5;}
 set(type,fc,res,f0){this.type=type;fc=Math.min(Math.max(fc,16),SR*.45);
  if(type==3||type==4){this.N=Math.min(SR/20,Math.max(2,SR/f0));this.fb=(type==3?1:-1)*Math.min(.985,res*.99);this.d=Math.min(.99,fc/(SR*.25));if(!this.buf){this.buf=new Float32Array(Math.ceil(SR/20)+4);}return;}
  this.g=Math.tan(Math.PI*fc/SR);this.k=type==5?2-1.97*res:2-1.96*res;
  this.a1=1/(1+this.g*(this.g+this.k));this.a2=this.g*this.a1;this.a3=this.g*this.a2;
  if(type==6){const k2=1.414,a1=1/(1+this.g*(this.g+k2));this.b1=a1;this.b2=this.g*a1;this.b3=this.g*this.b2;this.k=2-1.6*res;this.a1=1/(1+this.g*(this.g+this.k));this.a2=this.g*this.a1;this.a3=this.g*this.a2;}}
 run(x){const t=this.type;
  if(t==3||t==4){const L=this.buf.length,N=this.N,rp=this.w-N;let r=rp;while(r<0)r+=L;const i0=r|0,u=r-i0,y0=this.buf[i0%L],y1=this.buf[(i0+1)%L],dl=y0+(y1-y0)*u;
   this.cl+=this.d*(dl-this.cl);const y=x+this.fb*this.cl;this.buf[this.w]=y;this.w=(this.w+1)%L;return y*.6;}
  if(t==5)x=Math.tanh(x*1.4);
  let v3=x-this.i2,v1=this.a1*this.i1+this.a2*v3,v2=this.i2+this.a2*this.i1+this.a3*v3;this.i1=2*v1-this.i1;this.i2=2*v2-this.i2;
  if(t==5){this.i1=Math.tanh(this.i1);return v2;}
  if(t==1)return x-this.k*v1-v2;if(t==2)return v1*this.k*.8;
  if(t==6){let w3=v2-this.j2,w1=this.b1*this.j1+this.b2*w3,w2=this.j2+this.b2*this.j1+this.b3*w3;this.j1=2*w1-this.j1;this.j2=2*w2-this.j2;return w2;}
  return v2;}}
// ---- LFO ----
function lfoWave(w,ph,st){const f=ph-Math.floor(ph);
 switch(w){case 0:return Math.sin(TP*f);case 1:return 1-4*Math.abs(f-.5);case 2:return 2*f-1;case 3:return f<.5?1:-1;
  case 4:{const k=Math.floor(ph);if(st.k!==k){st.k=k;st.sh=rnd();}return st.sh;}
  default:{const k=Math.floor(ph);if(st.k!==k){st.k=k;st.a=st.b==null?rnd():st.b;st.b=rnd();}const u=f*f*(3-2*f);return st.a+(st.b-st.a)*u;}}}
/* =================================== VOIX (JIANT VOICE) =================================== */
function kres(){return{a:0,b:0,c:0,y1:0,y2:0};}
function kset(r,f,bw){f=Math.min(f,SR*.45);const e=Math.exp(-Math.PI*bw/SR);r.c=-e*e;r.b=2*e*Math.cos(TP*f/SR);r.a=1-r.b-r.c;}
function krun(r,x){const y=r.a*x+r.b*r.y1+r.c*r.y2;r.y2=r.y1;r.y1=y;return y;}
function kanti(){return{a:1,b:0,c:0,x1:0,x2:0};}
function kaset(r,f,bw){const e=Math.exp(-Math.PI*bw/SR),c=-e*e,b=2*e*Math.cos(TP*f/SR),a=1-b-c;r.a=1/a;r.b=-b/a;r.c=-c/a;}
function karun(r,x){const y=r.a*x+r.b*r.x1+r.c*r.x2;r.x2=r.x1;r.x1=x;return y;}
// diagramme des voyelles du bouton VOWEL : i, e, è, a, o ouvert, o, ou (F1 F2 F3, voix d'homme)
const VCHART=[[270,2290,3010],[400,2100,2650],[580,1800,2600],[750,1250,2550],[600,950,2550],[450,850,2450],[320,850,2300]];
// [stabilité] même calcul, écrit dans un tampon réutilisé (aucune allocation dans le fil audio)
function chartInto(x,o){x=clamp(x)*(VCHART.length-1);const i=Math.min(VCHART.length-2,Math.floor(x)),u=x-i,A=VCHART[i],B=VCHART[i+1];for(let k=0;k<3;k++)o[k]=A[k]+(B[k]-A[k])*u;return o;}
const NOPH=Object.freeze({}),VBW=[60,90,150,200,260];
// phonèmes (46 dans JIANT ; ici le même jeu, valeurs d'après les tables publiées de Klatt 1980 / Hillenbrand 1995)
const PH={
 a:{t:'V',f:[750,1250,2550]},e:{t:'V',f:[450,1900,2550]},i:{t:'V',f:[280,2250,2950]},o:{t:'V',f:[460,850,2450]},u:{t:'V',f:[310,800,2300]},
 U:{t:'V',f:[330,1300,2400]},ih:{t:'V',f:[400,1900,2550]},eh:{t:'V',f:[580,1800,2600]},ae:{t:'V',f:[660,1700,2400]},aa:{t:'V',f:[750,1100,2450]},
 ao:{t:'V',f:[600,900,2450]},uh:{t:'V',f:[450,1050,2300]},ah:{t:'V',f:[620,1200,2550]},er:{t:'V',f:[480,1350,1650]},ax:{t:'V',f:[500,1450,2500]},
 // français : nasales, eu, u, r uvulaire, j de « je », glides
 an:{t:'V',f:[650,1100,2550]},on:{t:'V',f:[500,900,2450]},in:{t:'V',f:[400,1600,2550]},un:{t:'V',f:[500,1400,2400]},
 oe:{t:'V',f:[500,1400,2400]},Y:{t:'V',f:[300,1800,2400]},
 R:{t:'F',v:1,f:[450,1500,1900],fr:[1300,1.2],a:.28},Z:{t:'F',v:1,f:[350,1700,2600],fr:[2600,1.6],a:.7},
 p:{t:'S',v:0,f:[400,900,2300],b:[1100,1],asp:1},b:{t:'S',v:1,f:[400,900,2300],b:[1100,1]},
 t:{t:'S',v:0,f:[400,1700,2700],b:[3800,1.5],asp:1},d:{t:'S',v:1,f:[400,1700,2700],b:[3800,1.5]},
 k:{t:'S',v:0,f:[300,2100,2500],b:[2100,2],asp:1},g:{t:'S',v:1,f:[300,2100,2500],b:[2100,2]},
 ch:{t:'A',v:0,f:[350,2000,2700],fr:[3100,1.6],a:1},ts:{t:'A',v:0,f:[350,1800,2700],fr:[6200,2.2],a:1},j:{t:'A',v:1,f:[350,2000,2700],fr:[2900,1.6],a:.7},
 s:{t:'F',v:0,f:[350,1700,2700],fr:[6000,2.5],a:1},sh:{t:'F',v:0,f:[350,1900,2600],fr:[3000,1.8],a:1},f:{t:'F',v:0,f:[350,1000,2300],fr:[5200,.5],a:.35},
 z:{t:'F',v:1,f:[350,1700,2700],fr:[5800,2.3],a:.7},th:{t:'F',v:0,f:[350,1400,2600],fr:[5000,.5],a:.25},x:{t:'F',v:0,f:[350,1300,2400],fr:[1500,1],a:.55},
 h:{t:'H',v:0,f:null},m:{t:'N',f:[250,1000,2200]},n:{t:'N',f:[250,1700,2600]},ny:{t:'N',f:[250,2000,2800]},ng:{t:'N',f:[250,2200,2600]},
 l:{t:'L',f:[360,1300,2800]},r:{t:'T',f:[450,1500,1900]},rr:{t:'R',f:[450,1500,1900]},y:{t:'G',f:[280,2250,3000]},w:{t:'G',f:[300,700,2200]},
 '-':{t:'HOLD'}};
const isV=p=>PH[p]&&PH[p].t=='V';
// --- texte → phonèmes, par langue ---
function g2pES(w){const o=[];w=w.replace(/ny/g,'ñ');for(let i=0;i<w.length;i++){const c=w[i],n=w[i+1]||'',n2=w[i+2]||'';
 if('aeiouáéíóú'.includes(c)){o.push({á:'a',é:'e',í:'i',ó:'o',ú:'u'}[c]||c);continue;}
 if(c=='ü'){o.push('u');continue;}
 if(c=='c'&&n=='h'){o.push('ch');i++;continue;}
 if(c=='l'&&n=='l'){o.push('y');i++;continue;}
 if(c=='r'&&n=='r'){o.push('rr');i++;continue;}
 if(c=='r'){o.push(i==0||'lns'.includes(w[i-1]||'')?'rr':'r');continue;}
 if(c=='q'&&n=='u'){o.push('k');i++;continue;}
 if(c=='g'&&n=='u'&&'ei'.includes(n2)){o.push('g');i++;continue;}
 if(c=='g'&&'ei'.includes(n)){o.push('x');continue;}
 if(c=='c'&&'ei'.includes(n)){o.push('s');continue;}
 if(c=='c'){o.push('k');continue;}
 if(c=='z'){o.push('s');continue;}if(c=='j'){o.push('x');continue;}if(c=='h')continue;if(c=='v'){o.push('b');continue;}
 if(c=='ñ'){o.push('ny');continue;}if(c=='x'){o.push('k','s');continue;}
 if(c=='y'){o.push(i==w.length-1?'i':'y');continue;}
 if(PH[c])o.push(c);}
 // voyelles faibles (i, u) collées à une voyelle forte → semi-voyelles (diphtongues)
 for(let i=0;i<o.length;i++){const p=o[i];if(p!='i'&&p!='u')continue;const pr=o[i-1],nx=o[i+1];
  if((nx=='a'||nx=='e'||nx=='o')||(pr=='a'||pr=='e'||pr=='o'))o[i]=p=='i'?'y':'w';}
 return o;}
function g2pJA(w){const o=[];let i=0;const V='aeiou';
 while(i<w.length){const c=w[i],n=w[i+1]||'';
  if(V.includes(c)){o.push(c=='u'?'U':c);i++;continue;}
  if(c==n&&c!='n'){o.push('-c');i++;continue;}
  const tri=w.substr(i,3),bi=w.substr(i,2);
  if(tri=='shi'){o.push('sh','i');i+=3;continue;}if(tri=='chi'){o.push('ch','i');i+=3;continue;}if(tri=='tsu'){o.push('ts','U');i+=3;continue;}
  if(bi=='fu'){o.push('f','U');i+=2;continue;}if(bi=='sh'||bi=='ch'){o.push(bi);i+=2;continue;}
  if(c=='n'&&!V.includes(n)&&n!='y'){o.push('n','#');i++;continue;}
  if(n=='y'){o.push(c=='r'?'r':c,'y');i+=2;continue;}
  if(c=='r'){o.push('r');i++;continue;}if(c=='j'){o.push('j');i++;continue;}
  if(PH[c])o.push(c);i++;}return o;}
function g2pFR(w){let s=String(w||'').toLowerCase().replace(/[’']/g,'').replace(/œ/g,'oe').replace(/æ/g,'e');
 // exceptions utiles (mots très fréquents ou irréguliers)
 const EX={et:['e'],est:['eh'],cest:['s','eh'],sept:['s','eh','t'],six:['s','i','s'],dix:['d','i','s'],huit:['w','i','t'],deux:['d','oe'],
  trois:['t','R','w','a'],un:['un'],une:['Y','n'],homme:['o','m'],femme:['f','a','m'],monsieur:['m','Y','s','y','oe'],oui:['w','i'],
  non:['n','on'],cinq:['s','in','k'],les:['l','e'],des:['d','e'],ces:['s','e'],mes:['m','e'],tes:['t','e'],ses:['s','e'],
  ville:['v','i','l'],mille:['m','i','l'],tranquille:['t','R','an','k','i','l']};
 if(EX[s])return EX[s].slice();
 // fin muette AVANT les accents : « synthé » garde son é, « porte » perd son e (et fait sonner le t)
 let garde=0;
 if(s.length>2&&/[^éèêë]es$/.test(s)){s=s.slice(0,-1);garde=1;}
 if(s.length>2&&/e$/.test(s)){s=s.slice(0,-1);garde=1;}
 if(!garde&&s.length>1){
  for(let k=0;k<3;k++){const d=s[s.length-1],av=s[s.length-2]||'';
   if('stdxz'.includes(d)||d==='p'){s=s.slice(0,-1);continue;}
   if(d==='c'&&'nmr'.includes(av)){s=s.slice(0,-1);continue;}
   if(d==='g'&&'nm'.includes(av)){s=s.slice(0,-1);continue;}break;}
  // infinitif en -er : « chanter » → « chanté » (mer, hier, hiver, fer, cher gardent leur r)
  if(/er$/.test(s)&&s.length>=5&&!/(eur|ier|ver|mer|fer|cher)$/.test(s)){s=s.slice(0,-2)+'e';garde=2;}}
 s=s.replace(/[àâä]/g,'a').replace(/[é]/g,'1').replace(/[èêë]/g,'E').replace(/[îï]/g,'i').replace(/[ôö]/g,'o')
  .replace(/[ùûü]/g,'u').replace(/ç/g,'s').replace(/ÿ/g,'i');
 const o=[],V='aeiouyE1',voy=(k)=>k>=0&&k<s.length&&V.includes(s[k]),n=s.length;
 for(let i=0;i<n;i++){const c=s[i],n1=s[i+1]||'',n2=s[i+2]||'',n3=s[i+3]||'';
  if(c==='c'&&n1==='h'){o.push('sh');i++;continue;}
  if(c==='p'&&n1==='h'){o.push('f');i++;continue;}
  if(c==='t'&&n1==='h'){o.push('t');i++;continue;}
  if(c==='g'&&n1==='n'){o.push('ny');i++;continue;}
  if(c==='q'&&n1==='u'){o.push('k');i++;continue;}
  if(c==='g'&&n1==='u'&&'eiyE'.includes(n2)){o.push('g');i++;continue;}
  if((c==='a'||c==='e'||c==='o')&&n1==='i'&&n2==='l'){o.push(c==='a'?'a':c==='e'?'eh':'w','y');i+=2;continue;}
  if(c==='e'&&n1==='u'&&n2==='i'&&n3==='l'){o.push('oe','y');i+=3;continue;}
  if(c==='i'&&n1==='l'&&n2==='l'){o.push('i','y');i+=2;continue;}
  if(c==='t'&&n1==='i'&&n2==='o'&&n3==='n'){o.push('s','y','on');i+=3;continue;}
  if(s.startsWith('eau',i)){o.push('o');i+=2;continue;}
  if(c==='i'&&n1==='e'&&n2==='n'){o.push('y','in');i+=2;continue;}
  if(c==='o'&&n1==='i'&&n2==='n'){o.push('w','in');i+=2;continue;}
  if((c==='a'||c==='e')&&n1==='i'&&n2==='n'){o.push('in');i+=2;continue;}
  if('ae'.includes(c)&&(n1==='n'||n1==='m')&&(i+2>=n||!V.includes(n2)&&n2!==n1)){o.push('an');i++;continue;}
  if(c==='o'&&(n1==='n'||n1==='m')&&(i+2>=n||!V.includes(n2)&&n2!==n1)){o.push('on');i++;continue;}
  if((c==='i'||c==='y')&&(n1==='n'||n1==='m')&&(i+2>=n||!V.includes(n2)&&n2!==n1)){o.push('in');i++;continue;}
  if(c==='u'&&(n1==='n'||n1==='m')&&(i+2>=n||!V.includes(n2)&&n2!==n1)){o.push('un');i++;continue;}
  if(c==='o'&&n1==='i'){o.push('w','a');i++;continue;}
  if(c==='a'&&n1==='u'){o.push('o');i++;continue;}
  if(c==='e'&&n1==='u'){o.push('oe');i++;continue;}
  if((c==='a'||c==='e')&&n1==='i'){o.push('eh');i++;continue;}
  if(c==='o'&&n1==='u'){o.push('u');i++;continue;}
  if(c==='a'&&n1==='y'){o.push('eh','i');i++;continue;}
  if(c==='o'&&n1==='y'){o.push('w','a','i');i++;continue;}
  if(c==='u'&&n1==='i'){o.push('Y','i');i++;continue;}
  if(c==='y'&&i===0&&voy(1)){o.push('y');continue;}
  if(c==='y'){o.push('i');continue;}
  if(c==='a'){o.push('a');continue;}
  if(c==='E'){o.push('eh');continue;}
  if(c==='1'){o.push('e');continue;}
  if(c==='e'){o.push(i===n-1?(garde===2?'e':'ax'):'e');continue;}
  if(c==='i'){o.push('i');continue;}
  if(c==='o'){o.push('o');continue;}
  if(c==='u'){o.push('Y');continue;}
  if(c==='c'){o.push(n1&&'eiyE1'.includes(n1)?'s':'k');continue;}
  if(c==='g'){o.push(n1&&'eiyE1'.includes(n1)?'Z':'g');continue;}
  if(c==='j'){o.push('Z');continue;}
  if(c==='s'){o.push(voy(i-1)&&voy(i+1)?'z':'s');continue;}
  if(c==='r'){o.push('R');continue;}
  if(c==='x'){o.push('k','s');continue;}
  if(c==='h')continue;
  if(c==='w'){o.push('w');continue;}
  if(c===n1)continue;
  if('bdfklmnptvz'.includes(c))o.push(c);}
 return o;}
function g2pEN(w){const o=[];const R=[['tion',['sh','ax','n']],['igh',['aa','i']],['ough',['ao']],['th',['th']],['sh',['sh']],['ch',['ch']],['ph',['f']],['ck',['k']],['ng',['ng']],['qu',['k','w']],['wh',['w']],
 ['ee',['i']],['ea',['i']],['oo',['u']],['ou',['ah','u']],['ow',['o','u']],['ai',['e','i']],['ay',['e','i']],['oy',['o','i']],['oi',['o','i']],['er',['er']],['ir',['er']],['ur',['er']],['ar',['aa','r']],['or',['ao','r']]];
 const magic=/^[aeiou][bcdfgklmnprstvz]e$/;
 for(let i=0;i<w.length;){let hit=0;for(const[s,p]of R)if(w.startsWith(s,i)){o.push(...p);i+=s.length;hit=1;break;}if(hit)continue;
  const c=w[i],m3=w.substr(i,3);
  if('aeiou'.includes(c)){if(magic.test(m3)&&i+3==w.length){o.push({a:'e',e:'i',i:'aa',o:'o',u:'u'}[c]);if(c=='i')o.push('i');o.push(m3[1]=='c'?'s':m3[1]=='g'?'j':m3[1]);i+=3;continue;}
   o.push({a:'ae',e:'eh',i:'ih',o:'aa',u:'ah'}[c]);i++;continue;}
  if(c=='y'){o.push(i==0?'y':'i');i++;continue;}if(c=='c'){o.push('eiy'.includes(w[i+1]||'')?'s':'k');i++;continue;}
  if(c=='x'){o.push('k','s');i++;continue;}if(c=='e'&&i==w.length-1){i++;continue;}
  if(c=='r'){o.push('r');i++;continue;}if(c=='j'){o.push('j');i++;continue;}if(PH[c])o.push(c);i++;}
 return o;}
const SCAT=['du ba du ba','shu bi du wa','ba da ba da','du wap du wap','ski ba di bop','da di la da','bop shu wa','zu bi du bi'];
function syllabify(ph){const out=[];let cur={on:[],v:null,co:[]},pend=[];
 const push=()=>{if(cur.v)out.push(cur);cur={on:[],v:null,co:[]};};
 for(let i=0;i<ph.length;i++){const p=ph[i];
  if(p=='|'){if(cur.v){cur.co.push(...pend);pend=[];push();}continue;}
  if(p=='-'){push();out.push({on:[],v:'-',co:[]});continue;}
  if(p=='#'){if(cur.v){cur.co.push(...pend);pend=[];push();}continue;}
  if(p=='-c'){if(cur.v){cur.co.push('t');}continue;}
  if(isV(p)){if(cur.v){// consonnes entre deux voyelles : la dernière (ou un groupe valide) va à la syllabe suivante
    let k=pend.length;if(k>=2){const cl=pend[k-2]+pend[k-1];k=/^(p|b|t|d|k|g|f)(l|r)$/.test(cl)?k-2:k-1;}else k=k?k-1:0;
    cur.co.push(...pend.slice(0,k));const on=pend.slice(k);push();cur.on=on;}else cur.on=pend.slice();
   pend=[];cur.v=p;continue;}
  pend.push(p);}
 if(cur.v){cur.co.push(...pend);push();}return out;}
function lyricToSyl(text,lang){const fr=lang==4;if(fr)text=String(text||'').replace(/[’']/g,'_');text=(text||'').toLowerCase().replace((fr?/[^a-zàâäéèêëîïôöùûüÿçœñ_\- ]/g:/[^a-zñáéíóúü_\- ]/g),' ');const ph=[];
 for(const word of text.split(/\s+/).filter(Boolean)){const parts=word.split('_');parts.forEach((w,j)=>{
  const chunks=w.split(/(-)/);for(const c of chunks){if(c=='-'){ph.push('-');continue;}if(!c)continue;ph.push(...(lang==4?g2pFR(c):lang==3?g2pJA(c):lang==2?g2pEN(c):g2pES(c)));}});ph.push('|');}
 return syllabify(ph);}
// durées de base (s) de chaque phase de consonne
function consPhases(p,lang,sc){const P=PH[p];if(!P)return[];const d=x=>x*sc;
 switch(P.t){
  case 'S':return[{k:'clo',p,dur:d(.045),v:P.v},{k:'bur',p,dur:d(.008)},...(P.asp?[{k:'asp',p,dur:d(lang==2?.04:.012)}]:[])];
  case 'A':return[{k:'clo',p,dur:d(.035),v:P.v},{k:'fri',p,dur:d(.07)}];
  case 'F':return[{k:'fri',p,dur:d(.085)}];
  case 'H':return[{k:'asp',p,dur:d(.06)}];
  case 'N':return[{k:'nas',p,dur:d(.06)}];
  case 'L':return[{k:'liq',p,dur:d(.05)}];
  case 'G':return[{k:'liq',p,dur:d(.04)}];
  case 'T':return[{k:'tap',p,dur:d(.025)}];
  case 'R':return[{k:'tap',p,dur:d(.022)},{k:'liq',p,dur:d(.02)},{k:'tap',p,dur:d(.022)},{k:'liq',p,dur:d(.02)},{k:'tap',p,dur:d(.022)}];}
 return[];}
const VOIX={
 init(V){const s=V.m={R:[kres(),kres(),kres(),kres(),kres()],NP:kres(),NZ:kanti(),F1:kres(),F2:kres(),gp:Math.random(),lu:0,tl:0,jit:1,shim:1,
  F:[500,1500,2500,3500,4500],AV:0,AF:0,AH:0,AN:0,burst:0,fr:[5000,2],seg:[],si:0,st:0,tg:null,rv:rnd(),rf:rnd(),rp:rnd(),prevV:null,vib:0,T3:new Float64Array(3)};return s;},
 noteOn(V,tr,leg){const s=V.m||VOIX.init(V),p=tr.p;s.rv=rnd();s.rf=rnd();s.rp=rnd();
  if(!leg){s.gp=Math.random();V.vt=0;}
  if(p.lang>0){const syl=tr.curSyl(V.t0);s.seg.length=0;s.si=0;s.st=0;
   const sc=(.45+p.cons*1.5)*(leg?.6:1);
   if(syl){if(syl.v!='-')for(const c of syl.on){const ph=consPhases(c,p.lang,sc);for(let q=0;q<ph.length;q++)s.seg.push(ph[q]);}s.vow=syl.v=='-'?(s.vow||'a'):syl.v;s.coda=syl.co;}
   else{s.vow='a';s.coda=[];}
   s.seg.push({k:'vow',p:s.vow,dur:1e9});}
  else{s.seg.length=0;}},
 noteOff(V,tr){const s=V.m;if(tr.p.lang>0&&s){const sc=.45+tr.p.cons*1.5;const rest=[];for(const c of(s.coda||[])){const ph=consPhases(c,tr.p.lang,sc);for(let q=0;q<ph.length;q++)rest.push(ph[q]);}
   if(rest.length){s.seg=s.seg.slice(0,s.si+1);s.seg[s.si].dur=s.st;for(let q=0;q<rest.length;q++)s.seg.push(rest[q]);s.seg.push({k:'end',dur:1e9});V.relDelay=rest.reduce((a,b)=>a+b.dur,0);}}},
 // calcul des cibles (toutes les 16 échantillons)
 ctrl(V,tr,dt){const s=V.m,p=tr.p,shift=clamp(p.shift+(V.mB||0)*.5,-1,1),sc=Math.pow(2,shift*.42)*(1+s.rf*p.rand*.06),
  bwk=1.75-1.35*p.reso,artic=p.artic,T3=s.T3;let F,AV=1-p.breath*.55,AF=0,AH=p.breath*.9,AN=0,fr=s.fr;
  if(p.lang>0&&s.seg.length){let g=s.seg[s.si];s.st+=dt;while(g&&s.st>=g.dur&&s.si<s.seg.length-1){s.st-=g.dur;s.si++;g=s.seg[s.si];if(g.k=='bur')s.burst=1;}
   const P=PH[g.p]||NOPH;if(P.f)F=P.f;else{F=T3;for(let k=0;k<3;k++)T3[k]=s.F[k]/sc;}
   switch(g.k){
    case 'vow':F=PH[g.p].f;break;
    case 'clo':AV=g.v?.18:0;AH=0;T3[0]=200;T3[1]=P.f[1];T3[2]=P.f[2];F=T3;break;
    case 'bur':AV=g.v?.5:0;AF=.9;fr=P.b;break;
    case 'asp':AV=0;AH=.7+p.breath*.3;F=(PH[s.vow]||PH.a).f;break;
    case 'fri':AV=P.v?.55:0;AF=P.a;fr=P.fr;AH=P.v?0:.08;break;
    case 'nas':AV=.85;AN=1;break;
    case 'liq':AV=.9;break;
    case 'tap':AV=.35;break;
    case 'end':AV=0;AH=0;for(let k=0;k<3;k++)T3[k]=s.F[k]/sc;F=T3;break;}
   if(V.machine)AH*=.5;}
  else{// LANG OFF : VOWEL → VOWEL2 selon TALK
   const t=V.vt,tk=p.talk;let m=0;
   if(tk>0&&tk<=.5)m=1-Math.exp(-t*tk*14);
   else if(tk>.5){const r=1+(tk-.5)*14;s.tph=(s.tph||0)+dt*r*(1+.25*Math.sin(t*1.7+s.rv*3));m=.5-.5*Math.cos(TP*s.tph);}
   const x=clamp(p.vowel+(V.mA||0)*.5+s.rv*p.rand*.25),x2=clamp(p.vowel2+s.rv*p.rand*.25);F=chartInto(x+(x2-x)*m,T3);}
  const tf=.006+(1-artic)*.05,ta=.003+(1-artic)*.02,kf=1-Math.exp(-dt/tf),ka=1-Math.exp(-dt/ta);
  for(let k=0;k<5;k++){const tg=(k<3?F[k]:k==3?3500:4500)*sc;s.F[k]+=(tg-s.F[k])*kf;}
  s.AV+=(AV-s.AV)*ka;s.AF+=(AF-s.AF)*ka*1.6;s.AH+=(AH-s.AH)*ka;s.AN+=(AN-s.AN)*ka;s.fr=fr;
  for(let k=0;k<5;k++)kset(s.R[k],s.F[k],VBW[k]*bwk);
  kset(s.NP,270,100);kaset(s.NZ,450,100);kset(s.F1,fr[0],fr[0]/(fr[1]*2.2));kset(s.F2,fr[0]*1.45,fr[0]/(fr[1]*2.6));
  s.OQ=.68-p.buzz*.3;s.tc=.22+p.buzz*.7;},
 tick(V,tr,f){const s=V.m,p=tr.p;
  // vibrato ≈5,5 Hz ±20 ct après ≈0,3 s, aucun pendant un glissé ; BUZZ en haut : ni vibrato ni jitter (son machine)
  const mach=p.buzz>.88;if(!mach&&!V.gliding){const a=clamp((V.vt-.3)/.3);f*=1+.0116*a*Math.sin(TP*5.5*V.vt+s.rp);}
  f*=1+s.rp*p.rand*.015;
  const dt=f*s.jit/SR;s.gp+=dt;if(s.gp>=1){s.gp-=1;s.jit=mach?1:1+rnd()*.006*(1+p.rand*2);s.shim=mach?1:1+rnd()*.06;}
  const ph=s.gp,OQ=s.OQ,tpk=OQ*.62;let u=ph<tpk?.5*(1-Math.cos(Math.PI*ph/tpk)):ph<OQ?Math.cos(.5*Math.PI*(ph-tpk)/(OQ-tpk)):0;
  let du=(u-s.lu)/(dt*6+1e-9);s.lu=u;du=du>2?2:du<-2?-2:du;s.tl+=s.tc*(du-s.tl);
  const nz=rnd();let x=s.tl*s.AV*s.shim*.6+nz*s.AH*(.25+.75*u)*.35;
  if(s.AN>.01){const nx=karun(s.NZ,krun(s.NP,x));x=x+(nx-x)*s.AN;}
  let y=x;for(let k=0;k<5;k++)y=krun(s.R[k],y);
  let fz=0;if(s.AF>.002||s.burst>.002){const n2=rnd();fz=(krun(s.F1,n2)*.8+krun(s.F2,n2)*.45)*s.AF*.9+n2*s.burst*.6;s.burst*=.993;}
  return(y*1.6+fz)*.42;}};
/* =================================== ANIMAUX (JIANT ANIMAL) =================================== */
const GROUPS=['HOLD','TRILL','1+1','1+2','1+3','2+2','2+4','3+3','3+9','4+4','6+6','8+8','16+16','32+32'];
const GN=GROUPS.map(g=>{const m=g.match(/^(\d+)\+(\d+)$/);return m?[+m[1],+m[2]]:null;});
const tempK=T=>Math.max(.05,(T-2.57)/(22-2.57));  // loi de Dolbear : ≈2,4× plus rapide à 30 °C qu'à 14 °C
function BPn(){return{b0:0,b2:0,a1:0,a2:0,x1:0,x2:0,y1:0,y2:0};}
function bpset(r,f,Q){f=Math.min(Math.max(f,20),SR*.45);const w=TP*f/SR,al=Math.sin(w)/(2*Q),a0=1+al;r.b0=al/a0;r.b2=-al/a0;r.a1=-2*Math.cos(w)/a0;r.a2=(1-al)/a0;}
function bprun(r,x){const y=r.b0*x+r.b2*r.x2-r.a1*r.y1-r.a2*r.y2;r.x2=r.x1;r.x1=x;r.y2=r.y1;r.y1=y;return y;}
function rcOsc(){return{v:.4,o:1,lo:NaN,hi:NaN,Lc:0,Ld:0,kF:NaN,kC:NaN,kc:0,kd:0};}
// oscillateur RC à trigger de Schmitt (40106/4093) : charge et décharge exponentielles entre deux seuils
// [stabilité] mêmes formules ; chaque résultat est gardé tant que ses entrées restent identiques
function rcStep(r,F,cap,lo,hi,extra){if(r.lo!==lo||r.hi!==hi){r.lo=lo;r.hi=hi;r.Lc=Math.log((1-lo)/(1-hi));r.Ld=Math.log(hi/lo);r.kF=NaN;}
 if(r.kF!==F||r.kC!==cap){r.kF=F;r.kC=cap;const d=.08+.84*cap;r.kc=1-Math.exp(-r.Lc*F/(d*SR));r.kd=1-Math.exp(-r.Ld*F/((1-d)*SR));}const kc=r.kc,kd=r.kd;
 if(r.o){r.v+=(1-r.v)*kc+(extra||0);if(r.v>=hi)r.o=0;}else{r.v+=(0-r.v)*kd+(extra||0);if(r.v<=lo)r.o=1;}return r.o;}
const ANIMAL={
 init(V){V.m={cm:{f:rcOsc(),s:rcOsc(),g:rcOsc(),c:rcOsc(),dc:0,lp:0,tn:0},pu:{pc:0,cyc:0,bp:BPn(),dc:0},wh:{x:.001,y:0,cn:0,pn:0},
  wi:{ph:0,dr:0,drt:0,dt2:0,lp:0,lp2:0,dc:0},cc:0,gl:{ph:0,k:0,lx:.4,F1:BPn(),F2:BPn(),amp:1,per:1,lp:0,lsK:NaN,ls:1},ar:{t:0,k:0,tt:0,u:0},nz:0,szK:NaN,szR:1};return V.m;},
 noteOn(V,tr,leg){if(!V.m)ANIMAL.init(V);const a=V.m.ar;if(!leg){a.t=0;a.k=0;a.tt=0;}},
 noteOff(){},
 ctrl(){},
 // rythme d'appel commun (tous les modes sauf CMOS)
 // [stabilité] rend l'enveloppe ; la position dans l'appel est rangée dans a.u (avant : un tableau neuf à chaque échantillon)
 rhythm(V,p,re){const a=V.m.ar,g=p.group|0;a.tt+=1/SR;
  if(g==0){a.u=Math.min(1,a.tt*3);return 1;}
  a.t+=re/SR;if(a.t>=1){a.t-=1;a.k++;}const u=a.t;a.u=u;
  if(g==1)return Math.pow(Math.sin(Math.PI*u),.6);
  const G=GN[g],n=G[0],m=G[1],slot=a.k%(n+m);if(slot>=n)return 0;return u<.8?Math.pow(Math.sin(Math.PI*u/.8),.5):0;},
 hook(p,u,re){const nar=Math.min(1,16/Math.max(.01,re));return st2r(p.sweep*24*Math.exp(-u*5)*nar);},
 one(md,V,tr,f,pr){const p=tr.p,M=V.m;
  switch(md){
  case 0:{// CMOS : oscillateur RC une octave au-dessus de la note, déclenché et balayé par des oscillateurs lents
   const c=M.cm,h=p.hyst,w=.14+.3*Math.abs(h),ce=.5+h*.12,lo=Math.max(.04,ce-w/2),hi=Math.min(.96,ce+w/2);
   const rate=p.rate,gs=rcStep(c.s,rate,p.cap,.33,.66);
   let g3=1;if(p.cgroup>0){const o3=rcStep(c.g,Math.max(.03,rate*.06),.5,.33,.66);g3=o3?1:1-p.cgroup;}
   const fm=p.fm,span=fm/100*5,dir=h<0?-1:1,sw=(c.s.v-.5)/.33;
   c.tn+=.002*(rnd()-c.tn);const touch=1+p.touch*(c.tn*2.5+.05*Math.sin(TP*50*V.vt));
   const F=2*f*Math.pow(2,dir*span*sw*.5)*touch;
   const oc=p.couple>0?rcStep(c.c,F*1.5,.5,.33,.66):0;
   const of=rcStep(c.f,F,.5,lo,hi,p.couple>0?(oc?1:-1)*p.couple*.03:0);
   const gate=fm<30?1:Math.max(0,1-(fm-30)/10),gg=gate*(gs?1:0)+(1-gate);
   let s=(of?1:-1)*gg*g3*pr;c.dc+=.002*(s-c.dc);s-=c.dc;c.lp+=.45*(s-c.lp);return c.lp*.45;}
  case 1:{// PULSE : impulsions dans un résonateur accordé sur la note
   const q=M.pu,re=p.rate*tempK(p.temp),e=ANIMAL.rhythm(V,p,re),u=M.ar.u,fz=f*ANIMAL.hook(p,u,re),k=Math.max(1,Math.round(Math.pow(2,(1-p.click)*6)));
   q.pc+=fz*(1+p.detune*.04*rnd())/SR;let x=0;if(q.pc>=1){q.pc-=1;q.cyc++;if(q.cyc%k==0)x=1+p.detune*rnd()*.6;}
   const Q=1.2+p.q*p.q*60;if((M.cc&15)==0)bpset(q.bp,fz*(1+p.detune*.03),Q);
   const y=bprun(q.bp,x*e*pr),G=(SR/fz)*k*1.3/(1+40/Q);return Math.tanh(y*G);}
  case 2:{// WHSTL : syrinx à oscillateur de Hopf, le son naît au-dessus d'un seuil de pression
   const w=M.wh,re=p.rate*tempK(p.temp),e=ANIMAL.rhythm(V,p,re),u=M.ar.u;w.cn+=.003*(rnd()-w.cn);
   const press=pr*e*(p.press*1.2)+p.chaos*.35*w.cn,mu=(press-.3)*3,fz=f*ANIMAL.hook(p,u,re)*(1+p.chaos*.02*w.cn);
   const r2=w.x*w.x+w.y*w.y,kk=1+(900/SR)*(mu-r2);let x=w.x*kk,y=w.y*kk;const om=TP*fz/SR,co=Math.cos(om),si=Math.sin(om);
   w.x=x*co-y*si;w.y=x*si+y*co;if(r2<1e-8){w.x+=1e-4;}
   const amp=Math.sqrt(w.x*w.x+w.y*w.y)+1e-9;return(w.x+p.chaos*.4*(w.x*w.x-w.y*w.y)/amp)*.45;}
  case 3:{// WING : impulsion à bande limitée au battement d'ailes, dérive lente et effet Doppler
   const q=M.wi,re=p.rate*tempK(p.temp),e=ANIMAL.rhythm(V,p,re),u=M.ar.u;q.drt+=1/SR;if(q.drt>.25){q.drt=0;q.dt2=rnd();}q.dr+=.00008*((q.dt2||0)-q.dr);
   const dop=(p.group|0)==0?1:1+p.dopplr*.06*-Math.tanh((u-.5)*6),fz=f*st2r(q.dr*p.drift*2)*dop;
   const dt=Math.min(.45,fz/SR);q.ph+=dt;if(q.ph>=1)q.ph-=1;let pw=.28,s=(q.ph<pw?1:-1)-(blep(q.ph,dt))+blep((q.ph-pw+1)%1,dt);
   const c=1-Math.exp(-TP*Math.min(SR*.4,fz*(2+p.buzz*40))/SR);q.lp+=c*(s-q.lp);q.lp2+=c*(q.lp-q.lp2);q.dc+=.0015*(q.lp2-q.dc);return(q.lp2-q.dc)*e*pr*.8;}
  case 4:{// GLOTT : impulsion glottique dans deux formants (doublement de période puis chaos)
   const g=M.gl,re=p.rate,e=ANIMAL.rhythm(V,p,re),u=M.ar.u,fz=f*ANIMAL.hook(p,u,re),r=p.rough;
   g.ph+=fz/(SR*g.per);if(g.ph>=1){g.ph-=1;g.k++;
    if(r<=.5){g.amp=g.k%2?1-r*2:1;g.per=g.k%2?1+r*.3:1-r*.3;}
    else{const L=3.57+(r-.5)*.86;g.lx=L*g.lx*(1-g.lx);g.amp=.6+g.lx*.6;g.per=1+(g.lx-.5)*.5*(r-.5)*2;}}
   const x=g.ph<.55?Math.sin(Math.PI*g.ph/.55)**2:0,src=(x-.3)*g.amp;g.lp+=.5*(src-g.lp);
   if(g.lsK!==p.size){g.lsK=p.size;g.ls=Math.pow(2,p.size/24);}const ls=g.ls,m=p.mouth,F1=(300+m*500)*ls,F2=(700+m*550)*ls;
   if((M.cc&15)==0){bpset(g.F1,F1,6);bpset(g.F2,F2,8);}
   const nz=rnd()*p.air*.6,ex=g.lp+nz;return(bprun(g.F1,ex)*2.2+bprun(g.F2,ex)*1.4)*e*pr*.8;}}
  return 0;},
 tick(V,tr,f){V.m.cc=(V.m.cc+1)|0;const p=tr.p,pr=clamp(.35+.65*V.vel)*clamp(p.press*1.15+(V.mA||0)*.5,0,1.4)/1.15;
  const M=V.m;if(M.szK!==p.size){M.szK=p.size;M.szR=st2r(p.size);}const fz=p.mode==4?f:f*M.szR;
  if(tr.mx<1&&tr.pmode!=null&&tr.pmode!=p.mode){const a=tr.mx;const f0=tr.pmode==4?f:f*M.szR;return ANIMAL.one(tr.pmode,V,tr,f0,p.mode==0?1:pr)*(1-a)*AGAIN[tr.pmode|0]+ANIMAL.one(p.mode,V,tr,fz,p.mode==0?1:pr)*a*AGAIN[p.mode|0];}
  return ANIMAL.one(p.mode,V,tr,fz,p.mode==0?(.5+.5*V.vel):pr)*AGAIN[p.mode|0];}};
const AGAIN=[.6,1.8,1.4,.7,3];

/* =================================== NAPPES =================================== */
const CHORDS=[[0],[0,12],[0,7],[0,4,7],[0,3,7],[0,2,7],[0,5,7],[0,4,7,10],[0,4,7,11],[0,3,7,10],[0,4,7,10,14],[0,3,7,10,14],[0,4,7,14],[0,5,10,15],[0,7,12,19]];
const USPR=n=>n==1?[0]:Array.from({length:n},(_,i)=>-1+2*i/(n-1));
function chordNotes(p){let c=CHORDS[p.chord|0].slice();for(let k=0;k<(p.inv|0)&&c.length>1;k++){c.push(c.shift()+12);}
 if(p.spread>0)c=c.map((s,i)=>s+(i%2?Math.round(p.spread*2)*12:0));return c;}
const CRH=[1,2,3,4.07,5.1,6.3];
const NAPPE={
 init(V){V.m={ph:[],ev:Math.random()*TP,sub:0,lp:[0,0]};return V.m;},
 noteOn(V,tr,leg){if(!V.m)NAPPE.init(V);const s=V.m,p=tr.p;if(leg&&s.ph.length)return;s.dm=null;s.mul=null;
  s.cn=chordNotes(p);const U=Math.max(1,p.uni|0);s.U=U;
  // [stabilité] les tableaux de phases ne sont reconstruits que si l'accord (taille) ou l'unisson change : avant, trois cartographies par accord
  const nb=s.cn.length;
  if(s.ph.length!=nb||s.pp.length!=nb||s.ad.length!=nb||s.ph[0].length!=U+1||s.pp[0].length!=U*2){
   s.ph=Array.from({length:nb},()=>Array.from({length:U+1},()=>Math.random()));s.pp=Array.from({length:nb},()=>Array.from({length:U*2},()=>Math.random()));
   s.ad=Array.from({length:nb},()=>new Float32Array(8).map(()=>Math.random()*TP));}},
 noteOff(){},
 ctrl(V,tr,dt){const s=V.m,p=tr.p;s.ev+=dt*TP*(.02+p.evo*p.evo*2);const e=Math.sin(s.ev);V.cutMod=e*p.fbreath*2.2;s.e=e;
  // valeurs précalculées pour le bloc de contrôle (évite pow et allocations à chaque échantillon)
  const U=s.U,sp=s.sp&&s.sp.length==U?s.sp:(s.sp=USPR(U)),det=p.det*(1+.5*e*p.evoAmt)*(1+(V.mA||0)),wd=p.width*tr.img;
  if(!s.mul||s.mul.length!=s.cn.length)s.mul=new Float64Array(s.cn.length);for(let k=0;k<s.cn.length;k++)s.mul[k]=st2r(s.cn[k]);
  if(!s.dm||s.dm.length!=U){s.dm=new Float64Array(U);s.pl=new Float64Array(U);s.pr=new Float64Array(U);}
  for(let j=0;j<U;j++){s.dm[j]=1+sp[j]*det/1200*.693;const pn=sp[j]*wd;s.pl[j]=(1-pn)*.5;s.pr[j]=(1+pn)*.5;}
  s.cr=det;s.wd=wd;s.pw=s.pw||0;},
 tick(V,tr,f){const s=V.m,p=tr.p,U=s.U,eng=p.eng|0,t=V.vt,dm=s.dm;if(!dm)NAPPE.ctrl(V,tr,0);let L=0,R=0;
  for(let k=0;k<s.cn.length;k++){const fk=f*s.mul[k],ph=s.ph[k];
   if(eng==0||eng==3){for(let j=0;j<U;j++){const fr=fk*s.dm[j],dt=fr<SR*.45?fr/SR:.45;let q=ph[j]+dt;if(q>=1)q-=1;ph[j]=q;
     let v=2*q-1-blep(q,dt);if(eng==3){const sq=q<.5?1:-1;const m=.5+.5*Math.sin(s.ev*.7+j+k);v=v*(1-m*p.tex)+sq*m*p.tex*.7;v*=.7+.3*Math.sin(s.ad[k][j%8]+t*(.3+j*.11));}
     L+=v*s.pl[j];R+=v*s.pr[j];}
    if(p.mid>0){const dt=Math.min(.45,fk/SR);let q=ph[U]+dt;if(q>=1)q-=1;ph[U]=q;const v=(2*q-1-blep(q,dt))*p.mid*U*.4;L+=v*.5;R+=v*.5;}}
   else if(eng==1){const pp=s.pp[k],pwm=.4*p.tex;for(let j=0;j<U;j++){const pw=.5+pwm*Math.sin(TP*.6*t+j*1.3+k),fr=fk*s.dm[j],dt=fr<SR*.45?fr/SR:.45;
     let q=pp[j]+dt;if(q>=1)q-=1;pp[j]=q;let r=q+pw;if(r>=1)r-=1;const v=(2*q-1-blep(q,dt))-(2*r-1-blep(r,dt));L+=v*s.pl[j]*.8;R+=v*s.pr[j]*.8;}}
   else{const H=CRH,a=s.ad[k],dd=s.cr/1200*.3,wd=s.wd*.8;for(let h=0;h<6;h++){const fr=fk*H[h]*(1+(h%2?dd:-dd));if(fr>SR*.45)continue;
     a[h]+=TP*fr/SR;if(a[h]>TP)a[h]-=TP;const g=(1-p.tex*.85*(.5+.5*Math.sin(TP*(.15+h*.13)*t+h+k+s.ev)))/(h+1.5);const v=Math.sin(a[h])*g*2.2,pn=(h%2?1:-1)*wd;L+=v*(1-pn)*.5;R+=v*(1+pn)*.5;}}}
  if(p.sub>0){s.sub+=f*.5/SR;if(s.sub>=1)s.sub-=1;const v=Math.sin(TP*s.sub)*p.sub*1.4;L+=v;R+=v;}
  const nn=1/Math.sqrt(s.cn.length*Math.max(1,U*.6));V.oL=L*nn;V.oR=R*nn;return 0;}};
/* =================================== FM (4 opérateurs) =================================== */
// MOD[a][i] = opérateurs qui modulent l'opérateur i ; CAR[a] = porteuses
const FMALG=[
 {n:'4→3→2→1',mod:[[1],[2],[3],[]],car:[0]},
 {n:'(3+4)→2→1',mod:[[1],[2,3],[],[]],car:[0]},
 {n:'4→3→1 + 2→1',mod:[[1,2],[],[3],[]],car:[0]},
 {n:'4→(2,3)→1',mod:[[1,2],[3],[3],[]],car:[0]},
 {n:'2→1 + 4→3',mod:[[1],[],[3],[]],car:[0,2]},
 {n:'4→(1,2,3)',mod:[[3],[3],[3],[]],car:[0,1,2]},
 {n:'4→3 + 1 + 2',mod:[[],[],[3],[]],car:[0,1,2]},
 {n:'1+2+3+4 (orgue)',mod:[[],[],[],[]],car:[0,1,2,3]}];
const FMW=[x=>Math.sin(x),x=>{const s=Math.sin(x);return s>0?s:0;},x=>Math.abs(Math.sin(x)),x=>{const s=Math.sin(x);return Math.cos(x)>0?s:0;}];
const FM={
 init(V){V.m={ph:new Float64Array(4),o:new Float64Array(4),fb:[[0,0],[0,0],[0,0],[0,0]],env:[new ADSR(),new ADSR(),new ADSR(),new ADSR()],isC:new Uint8Array(4),dr:new Float64Array(4),drOk:0};return V.m;},
 noteOn(V,tr,leg){if(!V.m)FM.init(V);const s=V.m;if(!leg)for(let i=0;i<4;i++){s.env[i].v=0;}for(let i=0;i<4;i++)s.env[i].on(leg);},
 noteOff(V){const s=V.m;if(s)for(let i=0;i<4;i++)s.env[i].off();},
 ctrl(V,tr){const s=V.m,p=tr.p,A=FMALG[p.alg|0],C=A.car;s.ks=Math.pow(2,-(p.ks||0)*(V.note-60)/24);
  for(let i=0;i<4;i++){let c=0;for(let j=0;j<C.length;j++)if(C[j]===i){c=1;break;}s.isC[i]=c;const o=p.ops[i];s.dr[i]=Math.pow(2,o.det/1200)*o.ratio;}s.drOk=1;},
 tick(V,tr,f){const s=V.m,p=tr.p,A=FMALG[p.alg|0],ops=p.ops,bA=1+(V.mA||0),bB=clamp((V.mB||0)+1,0,2);if(!s.drOk)FM.ctrl(V,tr);const ks=s.ks;
  for(let i=3;i>=0;i--){const op=ops[i],e=s.env[i].tick(op.a*ks,op.d*ks,op.s,op.r*ks),fr=op.fix?op.fhz:f*s.dr[i];
   s.ph[i]+=TP*fr/SR;if(s.ph[i]>TP*1e3)s.ph[i]-=TP*1e3;
   let m=0;const MI=A.mod[i];for(let q=0;q<MI.length;q++)m+=s.o[MI[q]]*7;
   const fbv=op.fb*bB*(s.fb[i][0]+s.fb[i][1])*.5*3.2;
   const lv=op.lvl*(1-op.vel+op.vel*V.vel)*(s.isC[i]?1:bA*p.bright);
   const y=FMW[op.wave|0](s.ph[i]+m+fbv)*e*lv;s.fb[i][1]=s.fb[i][0];s.fb[i][0]=y;s.o[i]=y;}
  let out=0;const C=A.car;for(let q=0;q<C.length;q++)out+=s.o[C[q]];return out/Math.sqrt(C.length);},
 done(V){const s=V.m;if(!s)return true;const C=FMALG[V.tr.p.alg|0].car;for(let q=0;q<C.length;q++)if(s.env[C[q]].s!=0)return false;return true;}};

VOIX.syl=lyricToSyl;
const KINDS={voix:VOIX,animal:ANIMAL,nappe:NAPPE,fm:FM};
// [modules] moteurs de son ajoutés (moteur/module-*.js) : chacun reçoit les outils communs et rend { init, noteOn, noteOff, ctrl?, tick }
if(MODS)for(const k in MODS){try{KINDS[k]=MODS[k]({SR,TP,CR,clamp,rnd,st2r,blep,coef,ADSR,Filt});}catch (e) { if (typeof console !== 'undefined' && console.error) console.error('[TAMBOUR:worklet]', e); }}

/* =================================== VOIX DE POLYPHONIE =================================== */
// [interface] chaque note est comptée : un note-off du séquenceur ne coupe plus une note tenue au clavier (même numéro).
// [stabilité] constantes des calculs de contrôle (avant : recréées toutes les 16 échantillons)
const LFOD=[-1,0,1,3,4,5,6],KTRK=[0,.5,1,1],MDI=Object.assign(Object.create(null),{pitch:0,cut:1,res:2,amp:3,A:4,B:5,pan:6});
function chRd(B,N,w,d){let r=w-d;while(r<0)r+=N;const i0=r|0,u=r-i0;return B[i0%N]+(B[(i0+1)%N]-B[i0%N])*u;}
class Voice{constructor(tr,i){this.tr=tr;this.i=i;this.act=0;this.gate=0;this.note=60;this.vel=1;this.age=0;this.env=new ADSR();this.env2=new ADSR();
 this.fl=new Filt();this.fr=new Filt();this.lfo={ph:0,st:{}};this.cs=0;this.pan=0;this.det=0;this.vt=0;this.semi=60;this.from=60;this.gt=0;this.gd=0;this.gliding=0;this.m=null;this.rnd=0;this.oL=0;this.oR=0;this.mA=0;this.mB=0;this.cutMod=0;this.fade=0;this.pend=null;this.relDelay=0;this.relCourt=0;}}
class Track{
 constructor(kind,p){this.kind=kind;this.K=KINDS[kind]||KINDS.fm;this.p=p;this.v=Array.from({length:8},(_,i)=>new Voice(this,i));this.stack=[];this.sus=0;this.held=new Set();this.cnt=new Map();this.pb=0;this.mw=0;
  this.lfo={ph:0,st:{}};this.img=1;this.mx=1;this.pmode=p.mode;this.syl=null;this.sylKey='';this.sylI=-1;this.sylT=-1;this.age=0;
  this.ch={b:new Float32Array(Math.ceil(SR*.05)),w:0,ph:0};this.src=new Float64Array(7);this.md=new Float64Array(7);}
 setP(k,v){const ks=k.split('.');if(ks.length==2){const m=ks[0].match(/^op(\d)$/);if(m){this.p.ops[+m[1]-1][ks[1]]=v;return;}}
  if(k=='mode'&&this.kind=='animal'&&v!==this.p.mode){this.pmode=this.p.mode;this.mx=0;}
  this.p[k]=v;}
 // syllabe courante (même syllabe pour toutes les notes d'un accord → chœur)
 curSyl(t){const p=this.p,key=p.lang+'|'+p.lyric+'|'+p.text;
  if(key!==this.sylKey){this.sylKey=key;const txt=p.lyric>0&&typeof SCAT!=='undefined'?SCAT[(p.lyric-1)%8]:(p.text||'');
   const f=this.K&&this.K.syl?this.K.syl:(typeof lyricToSyl=='function'?lyricToSyl:null);
   this.syl=f?f(txt||'la la la',p.lang):null;
   if(!this.syl||!this.syl.length){this.syl=[];for(const w of (txt||'la la la').split(/\s+/))if(w)this.syl.push({on:[],v:'a',co:[]});}
   this.sylI=-1;}
  if(!this.syl.length)return null;
  if(p.pos>0)return this.syl[(p.pos-1)%this.syl.length];
  if(Math.abs(t-this.sylT)>.004){this.sylI=(this.sylI+1)%this.syl.length;this.sylT=t;}return this.syl[this.sylI];}
 alloc(){const n=Math.max(1,Math.min(this.maxPoly||8,this.p.poly|0));let best=null;
  for(let i=0;i<n;i++){const v=this.v[i];if(!v.act)return v;}
  for(let i=0;i<n;i++){const v=this.v[i];if(!v.gate&&(!best||v.age<best.age||best.gate))best=v;}
  if(best)return best;for(let i=0;i<n;i++){const v=this.v[i];if(!best||v.age<best.age)best=v;}return best;}
 start(v,note,vel,t,leg,det=0,pan=0){const p=this.p;this.age++;
  v.age=this.age;v.note=note;v.vel=vel;v.gate=1;v.det=det;v.pan=pan;v.t0=t;v.relDelay=0;v.relCourt=0;
  const gl=p.glide>0&&v.act&&(leg||p.vmode==1),voxLeg=this.kind=='voix'&&p.lang>0&&leg&&v.act;
  if(gl||voxLeg){v.from=v.semi;v.gt=0;v.gd=Math.max(gl?p.glide:0,voxLeg?.06:0);v.gliding=1;}else{v.semi=note;v.from=note;v.gd=0;v.gliding=0;}
  if(!v.act||!leg){v.vt=0;v.env.on(false);v.env2.on(false);if(p.lfoMode==0){v.lfo.ph=p.lfoPhase||0;}v.lt=0;}
  else{v.env.on(true);v.env2.on(true);}
  v.act=1;v.rnd=Math.random();this.K.noteOn(v,this,leg&&v.act);}
 noteOn(note,vel,t){const p=this.p;this.cnt.set(note,(this.cnt.get(note)||0)+1);this.held.add(note);const k=this.stack.indexOf(note);if(k>=0)this.stack.splice(k,1);this.stack.push(note);
  const vm=p.vmode|0;
  if(vm==0){const v=this.alloc();if(v.act&&v.gate){v.pn=note;v.pv=vel;v.pt=t;v.pend=1;v.fade=1;return;}this.start(v,note,vel,t,false);return;}
  const tgt=this.pick(),leg=vm==2&&this.stack.length>1;
  if(vm==3){const U=Math.max(2,Math.min(8,this.maxPoly||8,p.uniN|0)),sp=USPR(U);for(let j=0;j<U;j++)this.start(this.v[j],tgt,vel,t,leg&&this.v[j].act,sp[j]*p.uniDet,sp[j]*this.img);for(let j=U;j<8;j++)if(this.v[j].act){this.v[j].gate=0;this.v[j].env.off();}return;}
  this.start(this.v[0],tgt,vel,t,(vm==2&&this.v[0].gate)||false);}
 pick(){const s=this.stack,pr=this.p.prio|0;if(!s.length)return 60;if(pr==1)return Math.min(...s);if(pr==2)return Math.max(...s);return s[s.length-1];}
 noteOff(note,t){const nc=(this.cnt.get(note)||0)-1;if(nc>0){this.cnt.set(note,nc);return;}this.cnt.delete(note);this.held.delete(note);if(this.sus)return;const k=this.stack.indexOf(note);if(k>=0)this.stack.splice(k,1);const vm=this.p.vmode|0;
  if(vm==0){for(const v of this.v)if(v.act&&v.gate&&v.note==note)this.rel(v);return;}
  if(this.stack.length){const n=this.pick();for(let vi=0;vi<8;vi++){if(vm!=3&&vi>0)break;const v=this.v[vi];if(v.act&&v.note!==n){const vel=v.vel;this.start(v,n,vel,t,true,v.det,v.pan);}}return;}
  for(const v of this.v)if(v.act&&v.gate)this.rel(v);}
 rel(v){v.gate=0;this.K.noteOff(v,this);if(v.relDelay>0){v.relT=v.relDelay;}else{v.env.off();v.env2.off();}}
 susOff(){this.sus=0;for(const v of this.v)if(v.act&&v.gate&&!this.held.has(v.note)){const k=this.stack.indexOf(v.note);if(k>=0)this.stack.splice(k,1);this.rel(v);}}
 allOff(rel){this.held.clear();this.cnt.clear();this.stack=[];const dur=rel==null?.015:rel;
  for(const v of this.v){if(dur===0){v.act=0;v.gate=0;v.env.s=0;v.env.v=0;v.env2.s=0;v.env2.v=0;v.pend=0;v.relDelay=0;v.relT=0;v.relCourt=0;}
   else if(v.act){v.gate=0;v.pend=0;v.fade=0;v.relDelay=0;v.relT=0;v.relCourt=dur;v.env.off();v.env2.off();if(this.K.noteOff)this.K.noteOff(v,this);v.relDelay=0;}}}
 render(L,R,i0,i1,T){const p=this.p,K=this.K,kind=this.kind;
  if(this.mx<1)this.mx=Math.min(1,this.mx+(i1-i0)/(SR*.6));
  // LFO de piste (FREE)
  const lr=p.lfoRate,lfoFree=p.lfoMode==1;
  const VV=this.v;for(let vi=0;vi<VV.length;vi++){const v=VV[vi];if(!v.act)continue;
   for(let i=i0;i<i1;i++){
    if(v.cs<=0){v.cs=CR;const dt=CR/SR;
     // fondu de vol de voix
     if(v.fade>0&&v.pend){v.fade-=.25;if(v.fade<=0){this.start(v,v.pn,v.pv,v.pt,false);v.pend=0;v.fade=0;}}
     if(v.relT>0){v.relT-=dt;if(v.relT<=0){v.relT=0;v.env.off();v.env2.off();}}
     // glissé (en S pour la voix, linéaire ailleurs)
     if(v.gd>0){v.gt+=dt;let u=Math.min(1,v.gt/v.gd);if(kind=='voix')u=u*u*(3-2*u);v.semi=v.from+(v.note-v.from)*u;if(u>=1){v.gd=0;v.gliding=0;}}else v.semi=v.note;
     // LFO
     let lph;if(lfoFree){lph=this.lfo.ph;}else{v.lfo.ph+=lr*dt;lph=v.lfo.ph;}
     const fade=p.lfoFade>0?clamp(v.vt/p.lfoFade):1,lv=lfoWave(p.lfoWave|0,lph,lfoFree?this.lfo.st:v.lfo.st)*fade;
     const e2=v.env2.v;
     // matrice : sources → destinations
     // [stabilité] sources et destinations dans deux tampons de la piste (avant : un tableau et un objet neufs toutes les 16 échantillons)
     const SRC=this.src,MD=this.md;SRC[0]=0;SRC[1]=lv;SRC[2]=e2;SRC[3]=v.vel;SRC[4]=(v.note-60)/24;SRC[5]=v.rnd*2-1;SRC[6]=this.mw;MD.fill(0);
     const lfoD=LFOD[p.lfoDest|0];if(lfoD>=0)MD[lfoD]+=lv*p.lfoDepth;
     const mods=p.mods;if(mods)for(let q=0;q<mods.length;q++){const s=mods[q];if(!s||!s.src||!s.dst)continue;const di=MDI[s.dst];if(di===undefined)continue;MD[di]+=SRC[s.src]*s.amt;}
     const edi=p.envDest|0;
     v.mA=MD[4]+(edi===2?v.env.v*p.envAmt:0);v.mB=MD[5];
     // hauteur : profondeur 1 = ±12 demi-tons (LFO, matrice), ±24 pour l'enveloppe
     v.pMod=MD[0]*12+(edi===1?v.env.v*p.envAmt*24:0);
     v.aMod=MD[3];v.panM=MD[6];v.mCut=MD[1];v.mRes=MD[2];
     if(K.ctrl)K.ctrl(v,this,dt);
     const ft=p.ftype|0,kt=KTRK[p.keytrk|0]*(v.semi-60)/12,oct=kt+MD[1]*4+(edi===0?v.env.v*p.envAmt*6:0)+(v.cutMod||0),
      fc=p.cut*Math.pow(2,oct),res=clamp(p.res+MD[2]*.5,0,.99),f0=440*st2r(v.semi-69+this.pb);
     v.fl.set(ft,fc,res,f0);if(kind=='nappe')v.fr.set(ft,fc,res,f0);
     const pn=clamp(v.pan+p.pan+(v.panM||0),-1,1);v.gl=Math.cos((pn+1)*Math.PI/4);v.gr=Math.sin((pn+1)*Math.PI/4);
     v.vg=(1-p.vel+p.vel*v.vel);}
    v.cs--;v.vt+=1/SR;
    // [stabilité] Math.pow seulement quand la hauteur change (avant : à chaque échantillon, un cinquième du temps des synthés)
    const fx=v.semi-69+this.pb+(v.pMod||0)+p.tune+v.det/100;if(fx!==v.fx){v.fx=fx;v.fq=440*st2r(fx);}const f=v.fq;
    const e=v.env.tick(p.atk,p.dec,p.sus,v.relCourt||p.rel);v.env2.tick(p.a2,p.d2,p.s2,v.relCourt||p.r2);
    let fadeG=v.pend?Math.max(0,v.fade):1;
    const g=e*v.vg*(1+(v.aMod||0))*fadeG*p.gain;
    let sl,sr;
    if(kind=='nappe'){K.tick(v,this,f);sl=v.fl.run(v.oL)*g;sr=v.fr.run(v.oR)*g;}
    else{const s=v.fl.run(K.tick(v,this,f))*g;sl=s*v.gl;sr=s*v.gr;}
    // garde-fou : une valeur invalide tue la voix au lieu de la bloquer (les modules réinitialisent V.m au prochain noteOn)
    if(sl!==sl||sr!==sr||Math.abs(sl)>1e4){v.fl=new Filt();v.fr=new Filt();v.m=null;v.act=0;v.gate=0;v.env.s=0;v.env.v=0;v.pend=0;break;}
    L[i]+=sl;R[i]+=sr;
    if(v.env.s==0&&!v.pend&&!(v.relT>0)){if(kind!='fm'||K.done(v)){v.act=0;v.gate=0;break;}}
    if(kind=='fm'&&!v.gate&&v.env.s==0&&K.done(v)){v.act=0;break;}}}
  if(lfoFree)this.lfo.ph+=lr*(i1-i0)/SR;
  // chorus intégré des nappes
  if(kind=='nappe'&&p.chorus>0){const c=this.ch,B=c.b,N=B.length,mx=p.chorus;
   for(let i=i0;i<i1;i++){c.ph+=.35/SR;const m=(L[i]+R[i])*.5;B[c.w]=m;
    const d1=SR*(.009+.004*Math.sin(TP*c.ph)),d2=SR*(.011+.004*Math.sin(TP*c.ph+2.1));
    L[i]+=chRd(B,N,c.w,d1)*mx*.7;R[i]+=chRd(B,N,c.w,d2)*mx*.7;c.w=(c.w+1)%N;}}}}
/* =================================== PROCESSEUR =================================== */
class TBSynth extends AudioWorkletProcessor{
 constructor(o){super();const op=o.processorOptions||{};this.tr=new Track(op.kind,op.params);if(op.eco)this.tr.maxPoly=4;if(op.maxPoly)this.tr.maxPoly=op.maxPoly;this.pw=Math.pow(10,-1.8);this.lg=1;this.tr.img=op.params.img==null?1:op.params.img;this.ev=[];
  (op.events||[]).forEach(e=>this.ev.push(e));this.ev.sort((a,b)=>a.t-b.t);this.cnt=0;
  this.port.onmessage=e=>{const d=e.data,arr=Array.isArray(d)?d:[d];for(const m of arr){if(m.t!=null)this.ev.push(m);else this.apply(m);}this.ev.sort((a,b)=>a.t-b.t);};}
 apply(m){const T=this.tr;switch(m.y){
  case 'on':T.noteOn(m.n,m.v==null?1:m.v,m.t||currentTime);break;
  case 'off':T.noteOff(m.n,m.t||currentTime);break;
  case 'p':T.setP(m.k,m.v);if(m.k=='img')T.img=m.v;break;
  case 'P':T.p=m.p;T.img=m.p.img==null?1:m.p.img;break;
  case 'pb':T.pb=m.v;break;case 'mw':T.mw=m.v;break;
  case 'sus':if(m.v)T.sus=1;else T.susOff();break;
  case 'all':T.allOff(m.hard?0:undefined);break;
  case 'mp':T.maxPoly=m.v>0?Math.min(8,m.v|0):0;break;   // [RÉGULATEUR] plafond de voix réglable ; 0 = plafond d'origine (éco 4, moyenne 8)
  case 'syl':T.sylI=(m.i|0)-1;T.sylT=-1;break;
  case 'sleep':this.sleep=!!m.v;if(this.sleep)T.allOff(0);break;}}
 process(ins,outs){if(this.sleep){this.ev.length=0;const O=outs[0];if(O){O[0].fill(0);if(O[1])O[1].fill(0);}return true;}const out=outs[0],L=out[0],R=out[1]||out[0],n=L.length,t0=currentTime,dtb=n/SR;
  let i0=0;while(this.ev.length&&this.ev[0].t<t0+dtb){const e=this.ev.shift();const i=Math.max(0,Math.min(n,Math.round((e.t-t0)*SR)));if(i>i0){this.tr.render(L,R,i0,i,t0);i0=i;}this.apply(e);}
  if(i0<n)this.tr.render(L,R,i0,n,t0);
  // niveleur toujours actif (comme sur JIANT) : chaque son reste à un volume régulier
  const lev=this.tr.p.lev==null?1:this.tr.p.lev;
  if(lev>0){let s2=0;for(let i=0;i<n;i++)s2+=L[i]*L[i]+R[i]*R[i];const pw=s2/(2*n),tg=Math.pow(10,-1.8);
   if(pw>1e-7)this.pw+=(pw-this.pw)*(pw>this.pw*this.lg*this.lg?.06:.004);
   let g=Math.sqrt(tg/Math.max(this.pw,1e-9));g=g<.5?.5:g>3?3:g;g=1+(g-1)*lev;const g0=this.lg;this.lg+=(g-this.lg)*(g<this.lg?.08:.01);
   for(let i=0;i<n;i++){const k=g0+(this.lg-g0)*i/n;L[i]*=k;R[i]*=k;}}
  for(let i=0;i<n;i++){const a=L[i],b=R[i];L[i]=a>1.5?1.5:a<-1.5?-1.5:a;R[i]=b>1.5?1.5:b<-1.5?-1.5:b;if(a!==a){L[i]=0;R[i]=0;}}
  return true;}}
registerProcessor('tb-synth',TBSynth);
/* ============ COMPRESSEUR / LIMITEUR SANS ANTICIPATION (latence nulle) ============
 * Remplace DynamicsCompressorNode, qui retarde tout le signal de 6 ms (anticipation fixe) : trois en série = 18 ms.
 * Mêmes réglages (threshold, knee, ratio, attack, release). Le gain de rattrapage automatique (0,5 × réduction à 0 dB,
 * proche du niveau d’avant) est optionnel : autoMakeup=1 reproduit les kits DSP v1, autoMakeup=0 laisse au seul étage
 * « makeup » du graphe le soin de compenser (règle des kits v2, limiteur compris).
 * Option clip : écrêtage doux au-dessus de −1 dB (sécurité du limiteur, puisqu'il n'anticipe pas les crêtes). */
class TBDyn extends AudioWorkletProcessor{
 static get parameterDescriptors(){const k='k-rate';return[{name:'threshold',defaultValue:-24,minValue:-100,maxValue:0,automationRate:k},{name:'knee',defaultValue:30,minValue:0,maxValue:40,automationRate:k},
  {name:'ratio',defaultValue:12,minValue:1,maxValue:20,automationRate:k},{name:'attack',defaultValue:.003,minValue:0,maxValue:1,automationRate:k},{name:'release',defaultValue:.25,minValue:0,maxValue:1,automationRate:k},
  {name:'autoMakeup',defaultValue:1,minValue:0,maxValue:1,automationRate:k}];}
 constructor(o){super();const op=o.processorOptions||{};this.clip=!!op.clip;this.e=0;this.red=0;this.port.onmessage=()=>this.port.postMessage(this.red);}
 static gr(x,th,kn,ra){const d=x-th;if(kn>0&&2*Math.abs(d)<=kn)return(1-1/ra)*(d+kn/2)*(d+kn/2)/(2*kn);return 2*d<-kn?0:(1-1/ra)*d;}
 process(ins,outs,P){const I=ins[0],O=outs[0],oL=O[0],oR=O[1]||O[0],n=oL.length;
  if(!I||!I.length){if(this.e<.01){oL.fill(0);if(O[1])oR.fill(0);return true;}}
  const L=I&&I[0]?I[0]:null,R=I&&I[1]?I[1]:L,th=P.threshold[0],kn=P.knee[0],ra=Math.max(1,P.ratio[0]);
  const at=Math.exp(-1/(Math.max(5e-5,P.attack[0])*sampleRate)),rl=Math.exp(-1/(Math.max(1e-3,P.release[0])*sampleRate));
  // détection par blocs de 8 échantillons (crête du bloc), gain interpolé : 8 fois moins de log/pow, même comportement
  const auto=P.autoMakeup?P.autoMakeup[0]:1,mk=auto>0?Math.pow(10,.5*TBDyn.gr(0,th,kn,ra)/20):1,at8=Math.pow(at,8),rl8=Math.pow(rl,8);let e=this.e,mx=0,g0=this.g0==null?Math.pow(10,-e/20)*mk:this.g0,g1=g0;
  for(let i=0;i<n;i++){let a=L?L[i]:0,b=R?R[i]:0;if(a!==a)a=0;if(b!==b)b=0;
   if((i&7)===0){let x=0;for(let j=i;j<i+8&&j<n;j++){let u=L?(L[j]<0?-L[j]:L[j]):0,v=R?(R[j]<0?-R[j]:R[j]):0;if(u!==u)u=0;if(v!==v)v=0;if(u>x)x=u;if(v>x)x=v;}
    const xd=x>1e-6?20*Math.log10(x):-120,t=TBDyn.gr(xd,th,kn,ra);e=t>e?at8*e+(1-at8)*t:rl8*e+(1-rl8)*t;if(e>mx)mx=e;g0=g1;g1=Math.pow(10,-e/20)*mk;}
   const g=g0+(g1-g0)*((i&7)+1)/8;let y=a*g,z=b*g;
   if(this.clip){const c=.89,w=1-c;if(y>c)y=c+w*Math.tanh((y-c)/w);else if(y<-c)y=-c-w*Math.tanh((-y-c)/w);if(z>c)z=c+w*Math.tanh((z-c)/w);else if(z<-c)z=-c-w*Math.tanh((-z-c)/w);}
   oL[i]=y;if(O[1])oR[i]=z;}
  this.e=e;this.g0=g1;this.red=mx;return true;}}
registerProcessor('tb-dyn',TBDyn);
/* =========================== OUTILS DE FILTRAGE (insert de piste et effets de jeu) =========================== */
// biquad RBJ : 0 = plateau grave, 1 = cloche, 2 = plateau aigu → [b0, b1, b2, a1, a2]
function bqc(t,f,q,g){const w=2*Math.PI*Math.min(Math.max(f,10),SR*.45)/SR,cs=Math.cos(w),sn=Math.sin(w),A=Math.pow(10,g/40);let b0,b1,b2,a0,a1,a2;
 if(t==1){const al=sn/(2*q);b0=1+al*A;b1=-2*cs;b2=1-al*A;a0=1+al/A;a1=-2*cs;a2=1-al/A;}
 else{const al=sn/2*Math.SQRT2,sq=2*Math.sqrt(A)*al;
  if(t==0){b0=A*((A+1)-(A-1)*cs+sq);b1=2*A*((A-1)-(A+1)*cs);b2=A*((A+1)-(A-1)*cs-sq);a0=(A+1)+(A-1)*cs+sq;a1=-2*((A-1)+(A+1)*cs);a2=(A+1)+(A-1)*cs-sq;}
  else{b0=A*((A+1)+(A-1)*cs+sq);b1=-2*A*((A-1)+(A+1)*cs);b2=A*((A+1)+(A-1)*cs-sq);a0=(A+1)-(A-1)*cs+sq;a1=2*((A-1)-(A+1)*cs);a2=(A+1)-(A-1)*cs-sq;}}
 return[b0/a0,b1/a0,b2/a0,a1/a0,a2/a0];}
// filtre à variables d'état (TPT) : modulable sans craquement ; s = [ic1, ic2]
class SVF{constructor(){this.a=0;this.b=0;this.g=.1;this.k=1;this.a1=0;this.a2=0;this.a3=0;}
 set(f,q){const g=Math.tan(Math.PI*Math.min(Math.max(f,15),SR*.46)/SR),k=1/Math.max(.5,q);this.g=g;this.k=k;this.a1=1/(1+g*(g+k));this.a2=g*this.a1;this.a3=g*this.a2;}
 run(x){const v3=x-this.b,v1=this.a1*this.a+this.a2*v3,v2=this.b+this.a2*this.a+this.a3*v3;this.a=2*v1-this.a;this.b=2*v2-this.b;this.lp=v2;this.bp=v1;this.hp=x-this.k*v1-v2;return v2;}}
// ligne à retard circulaire avec lecture interpolée
class Dly{constructor(n){this.n=1;while(this.n<n)this.n<<=1;this.m=this.n-1;this.b=new Float32Array(this.n);this.w=0;}
 put(x){this.b[this.w]=x;this.w=(this.w+1)&this.m;}
 get(d){const p=this.w-1-d,i=Math.floor(p),f=p-i,a=this.b[i&this.m],c=this.b[(i+1)&this.m];return a+(c-a)*f;}
 // C6 : lecture cubique (Hermite) pour les relectures à vitesse variable (PITCH).
 getCubic(d){const p=this.w-1-d,i=Math.floor(p),f=p-i,b=this.b,m=this.m;
  const y0=b[(i-1)&m],y1=b[i&m],y2=b[(i+1)&m],y3=b[(i+2)&m];
  const c0=y1,c1=.5*(y2-y0),c2=y0-2.5*y1+2*y2-.5*y3,c3=-.5*y0+1.5*y1-1.5*y2+.5*y3;
  return ((c3*f+c2)*f+c1)*f+c0;}
 clear(){this.b.fill(0);}}
const sdb=(x)=>x>1e-6?20*Math.log10(x):-120;
// écrêtage doux au-dessus de 0,9
const sc=(y)=>{const a=y<0?-y:y;return a<.9?y:(y<0?-1:1)*(.9+.1*Math.tanh((a-.9)/.1));};

/* ================ INSERT DE PISTE : EQ 3 bandes → filtre + LFO → grain (échantillonnage, bits) → drive → compresseur → sortie ================
 * Réglages 0..1 (ou −1..1) envoyés par le moteur : lo mid mf hi · flt res lfr lfd · sr bits · drv · cmp crel · out.
 * Tout réglage au neutre est contourné (aucun calcul). Aucune anticipation : latence nulle. */
const LFDIV=[1,2,4,8,16,32,64];
class TBIns extends AudioWorkletProcessor{
 constructor(o){super();const op=o.processorOptions||{};this.p=Object.assign({lo:0,mid:0,mf:.5,hi:0,flt:0,res:.25,lfr:.5,lfd:0,bits:0,sr:0,drv:0,cmp:0,crel:.35,out:.5},op.p||{});
  this.bpm=op.bpm||120;this.t0=op.t0||0;this.eq=null;this.sig='';this.z=new Float64Array(12);this.f=[new SVF(),new SVF()];this.hp=0;this.hv=[0,0];this.e=0;this.og=1;
  this.eqd=true;this.port.onmessage=(e)=>{const m=e.data;if(m.y=='p'){this.p[m.k]=m.v;this.eqd=true;}else if(m.y=='P'){Object.assign(this.p,m.p);this.eqd=true;}else if(m.y=='clk'){this.bpm=m.bpm;if(m.t0!=null)this.t0=m.t0;}else if(m.y=='sleep'){this.sleep=!!m.v;}};}
 process(ins,outs){if(this.sleep){const O=outs[0];if(O){O[0].fill(0);if(O[1])O[1].fill(0);}return true;}const I=ins[0],O=outs[0],oL=O[0],oR=O[1]||O[0],n=oL.length,p=this.p;
  const iL=I&&I[0]?I[0]:null,iR=I&&I[1]?I[1]:iL;
  if(!iL){oL.fill(0);if(O[1])oR.fill(0);return true;}
  for(let i=0;i<n;i++){oL[i]=iL[i];oR[i]=iR[i];}
  // EQ
  if(this.eqd){this.eqd=false;this.eqOn=Math.abs(p.lo)>.004||Math.abs(p.mid)>.004||Math.abs(p.hi)>.004;this.eq=[bqc(0,150,.7,p.lo*18),bqc(1,200*Math.pow(25,p.mf),.9,p.mid*18),bqc(2,5000,.7,p.hi*18)];}
  if(this.eqOn){const z=this.z;for(let b=0;b<3;b++){const c=this.eq[b],b0=c[0],b1=c[1],b2=c[2],a1=c[3],a2=c[4];
   for(let ch=0;ch<2;ch++){const X=ch?oR:oL,o=b*4+ch*2;let z1=z[o],z2=z[o+1];for(let i=0;i<n;i++){const x=X[i],y=b0*x+z1;z1=b1*x-a1*y+z2;z2=b2*x-a2*y;X[i]=y;}z[o]=z1;z[o+1]=z2;}}}
  // filtre (négatif = passe-bas, positif = passe-haut) + LFO calé sur le tempo
  if(Math.abs(p.flt)>.01){const d=p.flt,base=d<0?20000*Math.pow(60/20000,-d):20*Math.pow(8000/20,d),hp=d>0,q=.7+p.res*11;
   const per=LFDIV[Math.max(0,Math.min(6,Math.round(p.lfr*6)))]*15/this.bpm;
   for(let i0=0;i0<n;i0+=16){let f=base;
    if(Math.abs(p.lfd)>.01){const t=currentTime+i0/SR-this.t0,ph=t/per;f*=Math.pow(2,p.lfd*3*Math.sin(2*Math.PI*(ph-Math.floor(ph))));}
    this.f[0].set(f,q);this.f[1].set(f,q);const e=Math.min(n,i0+16);
    for(let ch=0;ch<2;ch++){const X=ch?oR:oL,F=this.f[ch];for(let i=i0;i<e;i++){F.run(X[i]);X[i]=hp?F.hp:F.lp;}}}}
  // grain : échantillonnage (sr) puis bits
  if(p.sr>.01||p.bits>.01){const R=p.sr>.01?SR*Math.pow(800/SR,p.sr):SR,st=R/SR,q=p.bits>.01?Math.pow(2,23-21*p.bits):0;
   for(let i=0;i<n;i++){this.hp+=st;if(this.hp>=1){this.hp-=Math.floor(this.hp);this.hv[0]=oL[i];this.hv[1]=oR[i];}
    let a=this.hv[0],b=this.hv[1];if(q){a=Math.round(a*q)/q;b=Math.round(b*q)/q;}oL[i]=a;oR[i]=b;}}
  // drive
  if(p.drv>.01){const g=Math.pow(10,p.drv*36/20),k=1/Math.sqrt(g);for(let i=0;i<n;i++){oL[i]=Math.tanh(oL[i]*g)*k;oR[i]=Math.tanh(oR[i]*g)*k;}}
  // compresseur (attaque 3 ms, relâche 20–800 ms, rattrapage automatique)
  if(p.cmp>.01){const th=-p.cmp*36,ra=1+p.cmp*7,at=Math.exp(-1/(.003*SR)),rl=Math.exp(-1/((.02+p.crel*.78)*SR)),mk=Math.pow(10,-th*(1-1/ra)*.5/20);let e=this.e;
   for(let i=0;i<n;i++){const x=Math.max(Math.abs(oL[i]),Math.abs(oR[i])),xd=sdb(x),t=xd>th?(xd-th)*(1-1/ra):0;e=t>e?at*e+(1-at)*t:rl*e+(1-rl)*t;const g=Math.pow(10,-e/20)*mk;oL[i]=sc(oL[i]*g);oR[i]=sc(oR[i]*g);}this.e=e;}
  // sortie
  const tg=Math.pow(10,(p.out-.5)*36/20);if(Math.abs(tg-1)>1e-4||Math.abs(this.og-1)>1e-4){const g0=this.og;for(let i=0;i<n;i++){const g=g0+(tg-g0)*i/n;oL[i]*=g;oR[i]*=g;}this.og=tg;}
  for(let i=0;i<n;i++){if(oL[i]!==oL[i]||oR[i]!==oR[i]){oL.fill(0);oR.fill(0);this.z.fill(0);this.f[0].a=this.f[0].b=this.f[1].a=this.f[1].b=0;this.hp=0;this.hv[0]=this.hv[1]=0;this.e=0;break;}}
  return true;}}
registerProcessor('tb-ins',TBIns);
/* ===================== MIXEUR CONSOLE : TILT BASS/AIGU + FILTRE BIPOLAIRE (STRAWBERRY) =====================
 * Étages en série sur le bus master TAMBOUR, stéréo à gain lié :
 *   EQ tilt passif (plateaux 220 Hz et 3,2 kHz) → filtre passe-bas / passe-haut 24 dB/oct.
 *
 * Générateur réglable : p.tone = 0..1 (0,5 = réponse plate) ; p.flt = 0..1 : 0,5 = NEUTRE,
 * à gauche (0..0,5) = passe-bas 20 kHz → 400 Hz, à droite (0,5..1) = passe-haut 30 Hz → 18 kHz.
 * C'est la loi exacte du FILTER STRAWBERRY : zone morte ±0,04 autour du centre, 30·600^x en
 * passe-haut, 20000·(400/20000)^x en passe-bas, Q 0,6 puis 0,9 → 3,0, sortie filtrée par sc().
 * Loi de tilt adoucie : on utilise tanh(k.x)/tanh(k) avec k=0,5, qui respecte la table cible
 * (±6 dB à mi-course, ±12 dB aux bouts). Tilt PASSIF : vers AIGU on ne fait que baisser le grave
 * (low shelf −g), vers BASS on ne fait que baisser l'aigu (high shelf g) ; aucune bande n'est
 * amplifiée, le niveau ne monte donc jamais au-dessus du neutre.
 *
 * Le tilt et la position du filtre sont lissés avant recalcul des filtres (~18 ms), comme le
 * lissage du FILTER STRAWBERRY. Aucun retard d'anticipation, aucun FFT, aucun solve par échantillon.
 */
const MX_GMAX=12,MX_BASS_HZ=220,MX_TREBLE_HZ=3200;
class TBMix extends AudioWorkletProcessor{
 constructor(o){
  super();
  const op=(o&&o.processorOptions)||{};
  this.p=Object.assign({tone:.5,flt:.5},op.p||{});
  this.g=0;                         // gain de tilt courant (dB), lissé
  this.flv=Math.max(0,Math.min(1,this.p.flt==null?.5:+this.p.flt));   // position du filtre (0,5 = neutre), lissée
  this.alpha=1-Math.exp(-1/(.018*SR));
  this.z=new Float64Array(8);       // 2 plateaux × 2 canaux × 2 états
  this.f1=[new SVF(),new SVF()];     // 1re section du filtre
  this.f2=[new SVF(),new SVF()];     // 2e section → 24 dB/oct au total
  for(const f of this.f1) f.set(20000,.6);
  for(const f of this.f2) f.set(20000,.9);
  this.port.onmessage=(e)=>{const m=e.data;if(!m)return;if(m.y==='P')this.p=Object.assign(this.p,m.p||m);else if(m.y==='p')this.p[m.k]=m.v;};
 }
 process(ins,outs){
  const I=ins[0],O=outs[0];if(!O||!O[0])return true;
  const oL=O[0],oR=O[1]||O[0],n=oL.length,iL=I&&I[0],iR=(I&&I[1])||iL;
  if(!iL){oL.fill(0);oR.fill(0);return true;}
  const x=Math.max(-1,Math.min(1,2*(+this.p.tone||0)-1));
  const gT=MX_GMAX*Math.tanh(.5*x)/Math.tanh(.5);
  const flCible=Math.max(0,Math.min(1,this.p.flt==null?.5:+this.p.flt));
  let ok=true;
  for(let i0=0;i0<n;i0+=16){
   const e=Math.min(n,i0+16);
   const k=1-Math.pow(1-this.alpha,e-i0);
   this.g+=(gT-this.g)*k;
   this.flv+=(flCible-this.flv)*k;
   const g=this.g,fv=Math.max(0,Math.min(1,this.flv));
   let cL=null,cH=null;
   // EQ tilt passif : aucune bande n'est amplifiée. Vers AIGU (g>0) on baisse le grave ; vers BASS (g<0) on baisse l'aigu.
   if(g>1e-4)cL=bqc(0,MX_BASS_HZ,.7,-g);else if(g<-1e-4)cH=bqc(2,MX_TREBLE_HZ,.7,g);
   // FILTER STRAWBERRY : milieu = NEUTRE ; d<0 = passe-bas (grave à gauche), d>0 = passe-haut (aigu à droite).
   const d=(fv-.5)*2,m=Math.abs(d)<.04?0:(Math.abs(d)-.04)/.96,hp=d>0,w=Math.min(1,m*25);
   if(m>0){
    const fc=hp?Math.min(18000,30*Math.pow(600,m)):20000*Math.pow(400/20000,m),q=Math.min(3,.9+m*2.6);
    this.f1[0].set(fc,.6);this.f1[1].set(fc,.6);
    this.f2[0].set(fc,q);this.f2[1].set(fc,q);
   }
   for(let i=i0;i<e;i++){
    let L=iL[i],R=iR[i];
    if(cL){
     let z1=this.z[0],z2=this.z[1];
     let y=cL[0]*L+z1;z1=cL[1]*L-cL[3]*y+z2;z2=cL[2]*L-cL[4]*y;this.z[0]=z1;this.z[1]=z2;L=y;
     z1=this.z[2];z2=this.z[3];
     y=cL[0]*R+z1;z1=cL[1]*R-cL[3]*y+z2;z2=cL[2]*R-cL[4]*y;this.z[2]=z1;this.z[3]=z2;R=y;
    }
    if(cH){
     let z1=this.z[4],z2=this.z[5],y;
     y=cH[0]*L+z1;z1=cH[1]*L-cH[3]*y+z2;z2=cH[2]*L-cH[4]*y;this.z[4]=z1;this.z[5]=z2;L=y;
     z1=this.z[6];z2=this.z[7];
     y=cH[0]*R+z1;z1=cH[1]*R-cH[3]*y+z2;z2=cH[2]*R-cH[4]*y;this.z[6]=z1;this.z[7]=z2;R=y;
    }
    if(m>0){
     this.f1[0].run(L);this.f2[0].run(hp?this.f1[0].hp:this.f1[0].lp);const hL=sc(hp?this.f2[0].hp:this.f2[0].lp);
     this.f1[1].run(R);this.f2[1].run(hp?this.f1[1].hp:this.f1[1].lp);const hR=sc(hp?this.f2[1].hp:this.f2[1].lp);
     L+=(hL-L)*w;R+=(hR-R)*w;
    }
    oL[i]=L;oR[i]=R;
    if(!Number.isFinite(L)||!Number.isFinite(R)){ok=false;break;}
   }
   if(!ok)break;
  }
  if(!ok){oL.fill(0);oR.fill(0);this.z.fill(0);this.g=gT;this.flv=flCible;for(const f of this.f1.concat(this.f2))f.a=f.b=0;}
  return true;
 }
}
registerProcessor('tb-mix',TBMix);
/* ================ EFFETS DE JEU : 16 effets en série sur le bus des effets de jeu (pistes envoyées, voir le moteur) ================
 * Page STRAWBERRY : 0 CRUSH · 1 PITCH · 2 REVERB · 3 STUTTER · 4 FILTER · 5 REVERSE · 6 DIRTY · 7 COMPRESSOR
 * Page VANILLA    : 8 COMB · 9 RING · 10 CUTTER · 11 TALKBOX · 12 VIBROFLANGE · 13 DUB · 14 TEMPO DELAY · 15 GATE
 * Chaque effet a un réglage x (0..1, position du doigt) et une quantité qui monte ou descend en 8 ms (pas de clic).
 * Les réglages continus sont lissés (≈20 ms) : glisser le doigt ne fait plus craquer (filtre, pitch, ring, talkbox…).
 * STUTTER, CUTTER, TEMPO DELAY et DUB suivent le tempo (et la grille du séquenceur pendant la lecture).
 * REVERB (réseau de 8 lignes à rétroaction, diffusion d'entrée, amortissement), DUB et TEMPO DELAY gardent leur queue.
 * GATE : vrai gate à seuil (x = seuil de −54 à −8 dB, hystérésis 6 dB, attaque 0,3 ms, maintien 25 ms, relâche 160 → 40 ms).
 * Un effet arrêté ne calcule rien (sauf l'historique de STUTTER/REVERSE et les queues). L'ordre de traitement va de 0 à 15.
 * Jeu « humain » (réglages communs, message cfg) : MIX = dosage sec/mouillé de tous les effets ; DOUCEUR = durée d'entrée (8 → 260 ms)
 * et de sortie (×1,6), en courbe douce ; HUMAIN = glissé du doigt plus long, légère dérive des effets continus, bords adoucis,
 * répétitions du STUTTER qui s'estompent, CUTTER qui respire (durée et profondeur variables) ; GROOVE = la grille suit le shuffle du séquenceur. */
const VOW=[[730,1090,2440],[530,1840,2480],[270,2290,3010],[570,840,2410],[300,870,2240]];
// V4 : équilibrage des cinq voyelles (facteurs mesurés par l'audit effets, à valider à l'écoute)
const TKNORM=[1.785,1.461,.391,1.427,.544];
const PFXCONT=[1,1,1,0,1,0,1,1,1,1,0,1,1,0,0,1,1,1],PFXTAIL=[0,0,1,0,0,0,0,0,0,0,0,0,0,1,1,0,0,0];
const LN2=Math.log(2),lch=(u)=>{const a=u<0?-u:u;return a+Math.log1p(Math.exp(-2*a))-LN2;};   // primitive de tanh (anti-repliement)
// réverb : réseau de 8 lignes (matrice de Householder), 4 passe-tout de diffusion, amortissement par ligne
class FDN{constructor(){const s=SR/44100,L=[1031,1327,1523,1801,2069,2297,2503,2777],AP=[142,107,379,277];
  this.d=L.map((l)=>new Float32Array(Math.round(l*s)));this.i=new Int32Array(8);this.lp=new Float32Array(8);this.g=new Float32Array(8);this.y=new Float32Array(8);
  this.ap=AP.map((l)=>({b:new Float32Array(Math.round(l*s)),i:0}));this.rt=-1;this.dc=.5;this.ol=0;this.or=0;}
 set(rt,dc){if(Math.abs(rt-this.rt)>1e-3){this.rt=rt;for(let j=0;j<8;j++)this.g[j]=Math.pow(10,-3*this.d[j].length/(rt*SR));}this.dc=dc;}
 run(x){for(let k=0;k<4;k++){const a=this.ap[k],b=a.b[a.i],y=b-.7*x;a.b[a.i]=x+.7*y;a.i=a.i+1>=a.b.length?0:a.i+1;x=y;}
  const y=this.y,dc=this.dc;let s=0;
  for(let j=0;j<8;j++){const D=this.d[j],v=D[this.i[j]];this.lp[j]+=(v-this.lp[j])*dc;const w=this.lp[j]*this.g[j];y[j]=w;s+=w;}
  s*=.25;
  for(let j=0;j<8;j++){const D=this.d[j];D[this.i[j]]=y[j]-s+x*(j&1?-.35:.35);this.i[j]=this.i[j]+1>=D.length?0:this.i[j]+1;}
  this.ol=(y[0]+y[1]-y[2]-y[3]+y[4]+y[5]-y[6]-y[7])*.42;this.or=(y[0]-y[1]+y[2]-y[3]-y[4]+y[5]-y[6]+y[7])*.42;}
  // [stabilité] réinitialisation SANS allocation (un incident dans le fil audio ne doit rien construire)
  clear(){for(const d of this.d)d.fill(0);this.i.fill(0);this.lp.fill(0);this.g.fill(0);this.y.fill(0);for(const a of this.ap){a.b.fill(0);a.i=0;}this.ol=0;this.or=0;}}
const PX_ST=[8,4,2,1,.5,.25],PX_RL=[4,2,1,.5,.25],PX_CUT=[16,8,4,2,1,.5,.25],PX_TKG=[1,.65,.4],PX_DUB=[.5,.75,1,1.5,2],PX_TD=[.25,.5,.75,1,1.5,2],PX_SL=[.25,.125,.0625,.03125,.015625],PX_REV=[16,8,4,2,1];
// T2 : temps de lissage du réglage par effet (PITCH, GATE, CUTTER, COMPRESSEUR plus réactifs ; REVERB, DUB plus lents)
const PFXTAU=[20,20,60,20,20,20,20,4,20,20,4,20,20,60,20,4,20,20];
// T3 : trims provisoires (dB) par effet — exemples du plan + valeurs calibrées par l'audit.
const T3TRIM=[2,0,-2,.2,0,2,1.5,2,3,1,2,0,1,.3,-1,-.5,2,0];
const T3LIN=T3TRIM.map((v)=>Math.pow(10,v/20));
class TBPfx extends AudioWorkletProcessor{
  constructor(o){super();const op=(o&&o.processorOptions)||{};this.on=new Float32Array(18);this.x=new Float32Array(18).fill(.5);this.xs=new Float32Array(18).fill(.5);this.a=new Float32Array(18);this.live=new Float32Array(18);this.qz=new Float32Array(18);this.tg=new Float32Array(18).fill(1);
  this.bpm=op.bpm||120;this.t0=op.t0||0;this.run=op.run|0;this.n=0;this.da=1/(.008*SR);
   this.cf={mix:.8,att:.35,hum:.5,sw:1,shuf:0};if(op.cf)Object.assign(this.cf,op.cf);this.dr=new Float32Array(18);this.drv=new Float32Array(18);this.ct=0;
   if(op.on)for(let k=0;k<18;k++){this.on[k]=op.on[k]?1:0;this.a[k]=this.on[k];}if(op.x)for(let k=0;k<18;k++)if(op.x[k]!=null)this.x[k]=this.xs[k]=op.x[k];
  const H=1<<18;this.H=H;this.sh=[new Float32Array(H),new Float32Array(H)];this.sh2=[new Float32Array(H),new Float32Array(H)];this.rh=[new Float32Array(H),new Float32Array(H)];
  this.cr={ph:0,l:0,r:0,lpL:0,lpR:0,d:0x1234567};this.ps=[new Dly(8192),new Dly(8192)];this.pp=0;
  this.fdn=new FDN();this.pre=new Dly(4096);
  this.st={s0:0,L:1,k:-1,a:0,fr:Math.max(64,Math.round(.008*SR)),f:new Float32Array(256),p:new Float64Array(256),fa:0,fn:0,fi:0,filled:0,ck:-1};this.rl={s0:0,L:1,k:-1,a:0};this.rs={s0:0,L:1};this.fl=[new SVF(),new SVF()];this.fl2=[new SVF(),new SVF()];this.dy={e:0,t:1};this.cb=[new Dly(2048),new Dly(2048)];this.rg=0;this.cg=1;
  this.dir={u:[0,0],t:[0,0]};this.gt={env:0,o:0,h:0,g:1};this.sl={k:-1,on:0,L:0,s0:0,a:0};this.cu={k:-1,t:0};this.dq=[{x1:0,x2:0,y1:0,y2:0},{x1:0,x2:0,y1:0,y2:0}];
  this.tk=[[new SVF(),new SVF(),new SVF()],[new SVF(),new SVF(),new SVF()]];this.tkb=new SVF();this.tkn=0x2468ace1;this.vf=[new Dly(2048),new Dly(2048)];this.vph=0;this.vfb=[0,0];
  this.db=[new Dly(1<<17),new Dly(1<<17)];this.dt=0;this.dlp=[0,0];this.dhp=[0,0];this.tdl=[new Dly(1<<17),new Dly(1<<17)];this.tdt=0;this.wt=0;this.tlp=[0,0];this.thp=[0,0];
  this._gapLast=-1;this._gapCount=0;this._gapBlocks=0;
  this.port.onmessage=(e)=>{const m=e.data;
   if(m.y=='fx'){if(m.x!=null)this.x[m.k]=m.x;if(m.on!=null){const was=this.on[m.k];this.on[m.k]=m.on?1:0;if(m.on&&!was)this.engage(m.k);}}
   else if(m.y=='clk'){this.bpm=m.bpm;this.t0=m.t0;this.run=m.run|0;if(m.shuf!=null)this.cf.shuf=m.shuf;}
   else if(m.y=='cfg')Object.assign(this.cf,m.cf);
   else if(m.y=='kill')this.on.fill(0);};}
 // position sur la grille (en doubles croches) d'un échantillon absolu ; avec GROOVE, la grille suit le shuffle du séquenceur
 // (les doubles croches impaires arrivent en retard de shuffle × ½ pas, comme les notes)
 g16(s){const p=(currentTime+(s-this.n)/SR-this.t0)*this.bpm/15,w=this.cf.sw?this.cf.shuf*.5:0;if(w<=0)return p;
  const m=Math.floor(p/2)*2,f=p-m,c=1+w;return m+(f<c?f/c:1+(f-c)/(1-w));}
 // hasard reproductible pour un numéro (cycle, répétition) : −1..1
 hz(k){const x=Math.sin(k*12.9898+78.233)*43758.5453;return(x-Math.floor(x))*2-1;}
 // une queue s'arrête après un silence plus long que son plus grand retard (sinon on la couperait entre deux échos)
 quiet(k,tg,a,q,n,lim){if(tg===0&&a===0&&q){this.qz[k]+=n;if(this.qz[k]>lim)this.live[k]=0;}else this.qz[k]=0;}
 // un effet qui démarre part de la position du doigt (pas de balayage depuis l'ancienne valeur)
  engage(k){if(!this.run)this.t0=currentTime;if(this.a[k]===0){this.xs[k]=this.x[k];
   if(k==3){this.st.k=-1;this.st.ck=-1;this.st.a=0;}if(k==16){this.rl.k=-1;this.rl.a=0;}if(k==17){this.sl.on=0;this.sl.a=0;}if(k==5)this.rs.s0=-1;if(k==10)this.cu.k=-1;if(k==15){this.gt.o=0;this.gt.g=1;this.gt.env=0;}}}
 process(ins,outs){const I=ins[0],O=outs[0],L=O[0],R=O[1]||O[0],n=L.length,H=this.H,M=H-1;
  if(this._gapLast>=0){const dt=currentTime-this._gapLast;if(dt>n/SR*1.5)this._gapCount++;}
  this._gapLast=currentTime;this._gapBlocks++;
  if((this._gapBlocks&127)===0)this.port.postMessage({y:'gap',gaps:this._gapCount,blocks:this._gapBlocks});
  const iL=I&&I[0]?I[0]:null,iR=I&&I[1]?I[1]:iL;
  if(iL)for(let i=0;i<n;i++){L[i]=iL[i];R[i]=iR[i];}else{L.fill(0);if(O[1])R.fill(0);}
  // V8 : enveloppe pré-effets pour le GATE (la réverbération ou le souffle ajoutés en amont ne le déclenchent plus)
  if(!this.gdry||this.gdry.length<n)this.gdry=new Float32Array(n);
  for(let i=0;i<n;i++){const l=iL?(iL[i]<0?-iL[i]:iL[i]):0,r=iR?(iR[i]<0?-iR[i]:iR[i]):0;this.gdry[i]=l>r?l:r;}
  if(!this.A||this.A.length<n)this.A=new Float32Array(n);const A=this.A,s0=this.n,cf=this.cf,hum=cf.hum,mix=cf.mix;let any=false;
  const ktr=1-Math.exp(-n/(.1*SR));
  for(let kk=0;kk<18;kk++){const c=this.on[kk]?1+(T3LIN[kk]-1)*mix:1;this.tg[kk]+=(c-this.tg[kk])*ktr;}
  const ta=.008+cf.att*.25,du=1/(ta*SR),dd=1/(ta*1.6*SR);
  // dérive lente des réglages continus (HUMAIN) : marche au hasard filtrée, ±1,5 % au plus
  this.ct+=n;const dc=1-Math.exp(-n/(.6*SR));
  for(let k=0;k<18;k++){
   const aAvant=this.a[k];let a=aAvant;const tg=this.on[k],tail=PFXTAIL[k];
   // arrêté et sans queue : aucun calcul (STUTTER et REVERSE gardent leur historique)
   if(a===0&&tg===0&&k!=3&&k!=5&&!(tail&&this.live[k]>0))continue;
   for(let i=0;i<n;i++){a+=a<tg?Math.min(du,tg-a):-Math.min(dd,a-tg);const sm=a*a*(3-2*a);A[i]=(sm>=1?1:Math.pow(sm,.6))*mix;}this.a[k]=a;
   if(tail){if(tg>0||a>0){this.live[k]=SR*12;this.qz[k]=0;}else this.live[k]-=n;}
   const x=this.x[k];let xs=x;if(PFXCONT[k]){xs=this.xs[k]+(x-this.xs[k])*(1-Math.exp(-n/(((PFXTAU[k]||20)/1000+hum*.05)*SR)));this.xs[k]=xs;
    if(hum>0&&k!==7&&k!==15){this.drv[k]+=(Math.random()*2-1-this.drv[k])*dc;this.dr[k]+=(this.drv[k]-this.dr[k])*dc;xs=Math.max(0,Math.min(1,xs+this.dr[k]*.015*hum));}}else this.xs[k]=x;
   any=true;const tr3=this.tg[k];
   switch(k){
    case 0:{// CRUSH : glisser vers le haut = moins d'échantillons et de bits
     const rate=16000*Math.pow(500/16000,xs),st=rate/SR,q=Math.pow(2,11-8*Math.pow(xs,1.4)),c=this.cr;
     const fc=Math.min(rate*.225,16000),aa=1-Math.exp(-2*Math.PI*fc/SR);
     for(let i=0;i<n;i++){const w=A[i];c.lpL+=(L[i]-c.lpL)*aa;c.lpR+=(R[i]-c.lpR)*aa;c.ph+=st;
      if(c.ph>=1){c.ph-=Math.floor(c.ph);c.d=(Math.imul(c.d,1664525)+1013904223)>>>0;const d1=c.d/4294967296;c.d=(Math.imul(c.d,1664525)+1013904223)>>>0;const d2=c.d/4294967296;c.l=Math.round(c.lpL*q+(d1+d2-1))/q;
       c.d=(Math.imul(c.d,1664525)+1013904223)>>>0;const d3=c.d/4294967296;c.d=(Math.imul(c.d,1664525)+1013904223)>>>0;const d4=c.d/4294967296;c.r=Math.round(c.lpR*q+(d3+d4-1))/q;}
      L[i]+=(c.l*tr3-L[i])*w;R[i]+=(c.r*tr3-R[i])*w;}break;}
    case 1:{// PITCH : milieu = 0, haut = jusqu'à +12, bas = jusqu'à −12 demi-tons (deux têtes de lecture fondues)
     const d=(xs-.5)*2,st2=Math.abs(d)<.04?0:Math.sign(d)*(Math.abs(d)-.04)/.96*12,r=Math.pow(2,st2/12),W=Math.max(.03,Math.min(.12,(.03+.09/Math.max(.25,Math.abs(st2)))))*SR,sp=(1-r)/W;
     for(let i=0;i<n;i++){const w=A[i];for(let ch=0;ch<2;ch++){const X=ch?R:L,D=this.ps[ch];D.put(X[i]);}
      this.pp+=sp;this.pp-=Math.floor(this.pp);const p1=this.pp,p2=(p1+.5)%1,g1=Math.sin(Math.PI*p1),g2=Math.sin(Math.PI*p2),G1=g1*g1,G2=g2*g2;
      for(let ch=0;ch<2;ch++){const X=ch?R:L,D=this.ps[ch],y=D.getCubic(p1*W+1)*G1+D.getCubic(p2*W+1)*G2;X[i]+=(y*tr3-X[i])*w;}}break;}
    case 2:{// REVERB : glisser vers le haut = plus grande et plus longue (0,7 → 8 s), plus sombre ; la queue continue après le relâché
     const F=this.fdn,P=this.pre,pd=Math.round((.010+.02*xs)*SR);F.set(.7*Math.pow(12,xs),.62-.3*xs);let e=0;
     for(let i=0;i<n;i++){P.put((L[i]+R[i])*.5*A[i]);F.run(P.b[(P.w-1-pd)&P.m]);L[i]+=F.ol*tr3;R[i]+=F.or*tr3;e+=(F.ol<0?-F.ol:F.ol)+(F.or<0?-F.or:F.or);}
     this.quiet(k,tg,a,e<2e-5*n,n,.35*SR);break;}
    case 3:{// STUTTER : répète la dernière tranche calée sur la grille (½ mesure → 1/64)
     const T=this.sh,S=this.st;
     for(let i=0;i<n;i++){const l=L[i],r=R[i],ix=(s0+i)&M;T[0][ix]=l;T[1][ix]=r;S.fa+=(l*l+r*r)*.5;S.fn++;
      if(S.fn>=S.fr){S.fi=(S.fi+1)&255;S.f[S.fi]=Math.sqrt(S.fa/S.fn);S.p[S.fi]=s0+i+1;if(S.filled<256)S.filled++;S.fa=0;S.fn=0;}}
     if(a===0&&tg===0)break;
     const LEN=PX_ST,idx=Math.min(5,Math.floor(x*6)),len=LEN[idx],Ls=Math.max(32,Math.min(H>>1,Math.round(len*15/this.bpm*SR)));
     // nouvelle longueur : prise au début (ou à la fin de la répétition en cours), pas au milieu d'une tranche → pas de saccade
     const fresh=S.k<0||!(tg>0&&a>0);
     if((S.k!==idx||S.L!==Ls)&&(fresh||((s0-S.s0)%S.L)<n||(s0-S.s0)<S.L)){const g=this.g16(s0),start=Math.floor(g/len)*len,ss=s0-Math.round((g-start)*15/this.bpm*SR);S.s0=Math.max(s0-H+Ls+n,ss);S.L=Ls;S.k=idx;S.a=0;}
     // S4 : quand la tranche serait répétée, si son RMS est >6 dB sous le dernier pic, on la recale
     // sur la fin de ce pic (enveloppe glissante de 8 ms tenue par la boucle d'enregistrement).
     if(tg>0&&a>0){const b=S.s0+S.L;if(b>=s0&&b<s0+n&&S.ck!==S.s0){S.ck=S.s0;let cand=0,cn=0,mx=0;
       for(let q=0;q<S.filled;q++){const j=(S.fi-q)&255,pos=S.p[j],rr=S.f[j];if(pos<=b){if(pos>S.s0){cand+=rr*rr;cn++;}if(rr>mx)mx=rr;}}
       if(cn&&mx>1e-4&&Math.sqrt(cand/cn)<mx*.5){let found=0;for(let q=0;q<S.filled;q++){const j=(S.fi-q)&255,pos=S.p[j],rr=S.f[j];if(pos<=b&&rr>=mx*.5){found=pos;break;}}
        if(found>0){S.s0=Math.max(s0-H+Ls+n,found-Ls);S.a=0;}}}}
     const F=Math.min(240+Math.round(hum*600),S.L>>2),dk=1-hum*.1,da5=1/(.005*SR);
     for(let i=0;i<n;i++){const s=s0+i,wa=A[i];if(s<S.s0+S.L)continue;if(S.a<1){S.a+=da5;if(S.a>1)S.a=1;}const w=wa*S.a;const d=s-S.s0,rep=Math.floor(d/S.L),off=d-rep*S.L,src=S.s0+off;let g=1;if(off<F)g=off/F;else if(off>S.L-F)g=(S.L-off)/F;
      g*=Math.max(.45,Math.pow(dk,rep));const y0=T[0][src&M]*g,y1=T[1][src&M]*g;L[i]+=(y0*tr3-L[i])*w;R[i]+=(y1*tr3-R[i])*w;}break;}
    case 4:{// FILTER : milieu = neutre, haut = passe-haut, bas = passe-bas (4 pôles, résonance sur le 2e étage)
     const d=(xs-.5)*2,m=Math.abs(d)<.04?0:(Math.abs(d)-.04)/.96,hp=d>0,f=hp?Math.min(18000,30*Math.pow(600,m)):20000*Math.pow(400/20000,m),q=Math.min(3,.9+m*2.6),mm=Math.min(1,m*25);
     for(let ch=0;ch<2;ch++){this.fl[ch].set(f,.6);this.fl2[ch].set(f,q);}
     for(let i=0;i<n;i++){const w=A[i]*mm;for(let ch=0;ch<2;ch++){const X=ch?R:L,F1=this.fl[ch],F2=this.fl2[ch];F1.run(X[i]);F2.run(hp?F1.hp:F1.lp);const y=sc(hp?F2.hp:F2.lp);X[i]+=(y*tr3-X[i])*w;}}break;}
    case 5:{// REVERSE : tranche inversée calée sur la grille, de 1 mesure (x=0) à 1/16 (x=1)
     const T=this.rh;for(let i=0;i<n;i++){T[0][(s0+i)&M]=L[i];T[1][(s0+i)&M]=R[i];}
     if(a===0&&tg===0)break;
     const idx=Math.min(4,Math.floor(x*5)),len=PX_REV[idx],Ls=Math.max(64,Math.min(H>>1,Math.round(len*15/this.bpm*SR))),S=this.rs;
     if(S.s0<0||S.L!==Ls){const g=this.g16(s0),al=Math.floor(g/len)*len,ss=s0-Math.round((g-al)*15/this.bpm*SR);S.s0=Math.max(s0-H+Ls+n,ss);S.L=Ls;}
     for(let i=0;i<n;i++){const s=s0+i;if(s>=S.s0+S.L){S.s0=s;S.L=Ls;}const off=s-S.s0,src=S.s0-1-off,F=Math.min(240+Math.round(hum*900),S.L>>2);let g=1;if(off<F)g=off/F;else if(off>S.L-F)g=(S.L-off)/F;
      const w=A[i];L[i]+=(T[0][src&M]*g*tr3-L[i])*w;R[i]+=(T[1][src&M]*g*tr3-R[i])*w;}break;}
    case 6:{// DIRTY : saturation tanh sans repliement (ADAA), passe-bas puis cloche post-saturation
     const g=1+xs*39,k2=.2+.4/Math.sqrt(g),tc=1-Math.exp(-2*Math.PI*(14000-xs*8000)/SR),D=this.dir,pe=bqc(1,3500,.7,-3*xs);
     for(let i=0;i<n;i++){const w=A[i];for(let ch=0;ch<2;ch++){const X=ch?R:L,u=X[i]*g,u1=D.u[ch],du=u-u1,y=(du<1e-4&&du>-1e-4)?Math.tanh((u+u1)*.5):(lch(u)-lch(u1))/du;
       D.u[ch]=u;D.t[ch]+=(y*k2-D.t[ch])*tc;const Q=this.dq[ch],xin=D.t[ch],yo=pe[0]*xin+pe[1]*Q.x1+pe[2]*Q.x2-pe[3]*Q.y1-pe[4]*Q.y2;
       Q.x2=Q.x1;Q.x1=xin;Q.y2=Q.y1;Q.y1=yo;X[i]+=(yo*tr3-X[i])*w;}}break;}
    case 7:{// COMPRESSOR : écrasé, effet de pompe
     const th=-12-xs*28,ratio=3+xs*9,mk=Math.pow(10,-th*.25/20),at=Math.exp(-1/(.001*SR)),rl=Math.exp(-1/(.12*SR)),trim=this.dy.t,tr=1-Math.exp(-n/(.3*SR));let e=this.dy.e,si=0,so=0;
     for(let i=0;i<n;i++){const v=Math.max(Math.abs(L[i]),Math.abs(R[i])),xd=sdb(v),over=xd-th;let red=0;if(over>=3)red=over;else if(over>-3)red=(over+3)*(over+3)/12;
      const t=red*(1-1/ratio);e=t>e?at*e+(1-at)*t:rl*e+(1-rl)*t;const g=Math.pow(10,-e/20)*mk*trim,w=A[i],a=sc(v*g);si+=v*v;so+=a*a;L[i]+=(sc(L[i]*g)*tr3-L[i])*w;R[i]+=(sc(R[i]*g)*tr3-R[i])*w;}this.dy.e=e;
     const cible=Math.max(.794,Math.min(1.259,Math.sqrt(si/(so+1e-18))));this.dy.t=trim+(cible-trim)*tr;break;}
    case 8:{// COMB : filtre en peigne (glisser vers le haut = retard plus long)
     const D=(.001+xs*.019)*SR,fb=.55+.30*Math.max(0,Math.min(1,(D/SR-.002)/.018)),norm=1/(1+fb*.8);
     for(let i=0;i<n;i++){const w=A[i];for(let ch=0;ch<2;ch++){const X=ch?R:L,B=this.cb[ch],y=X[i]+B.get(D-1)*fb;B.put(y);X[i]+=(y*norm*.7*tr3-X[i])*w;}}break;}
    case 9:{// RING : modulation en anneau (glisser vers le haut = plus rapide)
     const f=30*Math.pow(2000/30,xs),dp=2*Math.PI*f/SR;for(let i=0;i<n;i++){this.rg+=dp;if(this.rg>6.283185307)this.rg-=6.283185307;const m=.65+.35*Math.sin(this.rg),m2=.65+.35*Math.cos(this.rg),w=A[i];L[i]+=(L[i]*m*tr3-L[i])*w;R[i]+=(R[i]*m2*tr3-R[i])*w;}break;}
    case 10:{// CUTTER : coupe en rythme (1 mesure → 1/64)
     const LEN=PX_CUT,k0=Math.min(6,Math.floor(x*7));let cu=this.cu.k;if(cu<0){cu=k0;this.cu.k=cu;this.cu.t=0;}else if(k0!==cu&&this.cu.t>=.03*SR){cu=k0;this.cu.k=cu;this.cu.t=0;}this.cu.t+=n;
     const len=LEN[cu],c=1-Math.exp(-1/((.0015+hum*.012)*SR)),fl=.06+hum*.14;
     for(let i=0;i<n;i++){const g=this.g16(s0+i)/len,cy=Math.floor(g),du=.5+hum*.12*this.hz(cy),o=(g-cy)<du?1:fl*(.5+.5*this.hz(cy+.5));this.cg+=(o-this.cg)*c;const m=1-A[i]+A[i]*this.cg*tr3;L[i]*=m;R[i]*=m;}break;}
    case 11:{// TALKBOX : voyelles a → e → i → o → u, niveaux égalisés, souffle
     const v=xs*4,i0=Math.min(3,Math.floor(v)),fr=v-i0,F=this.tkF||(this.tkF=new Float64Array(3)),G=PX_TKG;for(let j=0;j<3;j++)F[j]=VOW[i0][j]+(VOW[i0+1][j]-VOW[i0][j])*fr;
     const norm=TKNORM[i0]+(TKNORM[i0+1]-TKNORM[i0])*fr,nb=this.tkb;nb.set(1800,.7);let seed=this.tkn;
     for(let ch=0;ch<2;ch++){const T=this.tk[ch];for(let j=0;j<T.length;j++)T[j].set(F[j],7+j*3);}
     for(let i=0;i<n;i++){seed=(Math.imul(seed,1664525)+1013904223)>>>0;const nz=seed/2147483648-1;nb.run(nz);const air=nb.bp*(.06+.08*xs),w=A[i];for(let ch=0;ch<2;ch++){const X=ch?R:L,u=X[i]*1.6;let y=0;for(let j=0;j<3;j++){const f=this.tk[ch][j];f.run(u);y+=f.bp*f.k*G[j];}X[i]+=(((y*5*norm+air)*tr3)-X[i])*w;}}this.tkn=seed;break;}
    case 12:{// VIBROFLANGE : haut = flanger, bas = wobble (vibrato)
     const d=(xs-.5)*2,m=Math.abs(d),fl=d>=0,rate=fl?.12+m*2.2:2+m*7,dp=2*Math.PI*rate/SR,wobD=(.003+m*.012)/(2*Math.PI*rate)*SR,wob0=.003*SR;
     for(let i=0;i<n;i++){this.vph+=dp;if(this.vph>6.283185307)this.vph-=6.283185307;const s=Math.sin(this.vph),w=A[i];
      for(let ch=0;ch<2;ch++){const X=ch?R:L,B=this.vf[ch],sc=ch?Math.cos(this.vph):s;
       if(fl){const dl=(.003+.0025*sc*(.4+m*.6))*SR,y=B.get(dl);B.put(X[i]+y*(.35+m*.4));X[i]+=(((X[i]+y)*.6*tr3)-X[i])*w;}
       else{B.put(X[i]);const dl=wob0+wobD*sc,y=B.get(dl);X[i]+=(y*tr3-X[i])*w;}}}break;}
    case 13:{// DUB : écho à bande calé sur le tempo (glisser vers le haut = plus lent, plus long) ; la queue continue
     const CAP=1<<17,TT=PX_DUB,tgt=Math.min(CAP/1.02-1,TT[Math.min(4,Math.floor(x*5))]*60/this.bpm*SR),fb=.40+.42*Math.pow(xs,1.6),cl=1-Math.exp(-1/(.08*SR)),lpc=1-Math.exp(-2*Math.PI*2600/SR),hpc=1-Math.exp(-2*Math.PI*140/SR);
     if(!this.dt)this.dt=tgt;let e=0;
     const t0=this.wt,t1=t0+n/SR,m0=1+.004*Math.sin(2*Math.PI*.6*t0)+.002*this.hz(Math.floor(t0*20)),m1=1+.004*Math.sin(2*Math.PI*.6*t1)+.002*this.hz(Math.floor(t1*20));
     for(let i=0;i<n;i++){this.dt+=(tgt-this.dt)*cl;const w=A[i],mod=m0+(m1-m0)*(i/n);
      for(let ch=0;ch<2;ch++){const X=ch?R:L,B=this.db[ch],y=B.get(this.dt*mod*(ch?1.013:1));this.dlp[ch]+=(y-this.dlp[ch])*lpc;this.dhp[ch]+=(this.dlp[ch]-this.dhp[ch])*hpc;const z=this.dlp[ch]-this.dhp[ch];
       B.put(Math.tanh((X[i]*w+z*fb)*1.1)/1.1);X[i]+=z*.8*tr3;e+=z<0?-z:z;}}
     this.wt=t1;if(this.wt>1000)this.wt-=1000;
     this.quiet(k,tg,a,e<1e-5*n,n,this.dt*1.05+.1*SR);break;}
    case 14:{// TEMPO DELAY : écho stéréo en ping-pong (glisser vers le haut = écart plus long) ; la queue continue
     const TT=PX_TD,tgt=Math.min(130000,TT[Math.min(5,Math.floor(x*6))]*60/this.bpm*SR),cl=1-Math.exp(-1/(.03*SR)),hpc=1-Math.exp(-2*Math.PI*120/SR),lpc=1-Math.exp(-2*Math.PI*8000/SR);if(!this.tdt)this.tdt=tgt;let e=0;
     for(let i=0;i<n;i++){this.tdt+=(tgt-this.tdt)*cl;const w=A[i],yl=this.tdl[0].get(this.tdt),yr=this.tdl[1].get(this.tdt*1.008);
      this.tlp[0]+=(yl-this.tlp[0])*lpc;this.thp[0]+=(this.tlp[0]-this.thp[0])*hpc;this.tlp[1]+=(yr-this.tlp[1])*lpc;this.thp[1]+=(this.tlp[1]-this.thp[1])*hpc;
      this.tdl[0].put((L[i]+R[i])*.5*w+(this.tlp[1]-this.thp[1])*.35);this.tdl[1].put((this.tlp[0]-this.thp[0])*.35);L[i]+=yl*.75*tr3;R[i]+=yr*.75*tr3;e+=Math.abs(yl)+Math.abs(yr);}
     this.quiet(k,tg,a,e<1e-5*n,n,this.tdt*1.05+.1*SR);break;}
    case 15:{// GATE : seuil de −54 à −6 dB ; ce qui passe dessous est coupé net (queues de réverb, souffle, notes faibles).
     // [GATE] fermeture franche : maintien 12 ms, relâche 18 ms (avant 60 ms, le son traînait et l'effet ne s'entendait pas)
     const thO=Math.pow(10,(-54+xs*48)/20),thC=thO*.5,hold=Math.round(.012*SR),ca=1-Math.exp(-1/(.0003*SR)),cr=1-Math.exp(-1/(.018*SR)),ce=Math.exp(-1/(.003*SR)),Gt=this.gt;
     for(let i=0;i<n;i++){const v=this.gdry[i];Gt.env=v>Gt.env?v:Gt.env*ce;
      if(Gt.env>=thO){Gt.o=1;Gt.h=hold;}else if(Gt.o&&Gt.env<thC){if(--Gt.h<=0)Gt.o=0;}
      const t=Gt.o?1:0;Gt.g+=(t-Gt.g)*(t>Gt.g?ca:cr);
      const m=1-A[i]+A[i]*Gt.g*tr3;L[i]*=m;R[i]*=m;}break;}
    case 16:{// ROLL : répète la dernière tranche (1/4 → 1/64), chaque répétition s'estompe ; relâcher rend le son
     const T=this.sh2;for(let i=0;i<n;i++){T[0][(s0+i)&M]=L[i];T[1][(s0+i)&M]=R[i];}
     if(a===0&&tg===0)break;
     const idx=Math.min(4,Math.floor(x*5)),Ls=Math.max(32,Math.min(H>>1,Math.round(PX_RL[idx]*15/this.bpm*SR))),S=this.rl;
     const fresh=S.k<0||!(tg>0&&a>0);
     if(fresh||S.L!==Ls){S.s0=s0;S.L=Ls;S.k=idx;S.a=0;}
     const F=Math.min(240,S.L>>3),dk=.86,da5=1/(.005*SR);
     for(let i=0;i<n;i++){const s=s0+i,wa=A[i];if(s<S.s0+S.L)continue;if(S.a<1){S.a+=da5;if(S.a>1)S.a=1;}const w=wa*S.a;const d=s-S.s0,rep=Math.floor(d/S.L),off=d-rep*S.L,src=S.s0+off;let g=Math.max(.2,Math.pow(dk,rep));if(off<F)g*=off/F;else if(off>S.L-F)g*=(S.L-off)/F;
       const y0=T[0][src&M]*g,y1=T[1][src&M]*g;L[i]+=(y0*tr3-L[i])*w;R[i]+=(y1*tr3-R[i])*w;}break;}
    case 17:{// SLICE : Beat Slicer — boucle fixe de 8 tranches calées sur la grille (1/4 → 1/64 de temps)
     const T=this.sh;for(let i=0;i<n;i++){T[0][(s0+i)&M]=L[i];T[1][(s0+i)&M]=R[i];}
     if(a===0&&tg===0)break;
     const idx=Math.min(4,Math.floor(x*5)),maxL=Math.floor((H-256)/8),Ls=Math.max(64,Math.min(maxL,Math.round(PX_SL[idx]*60/this.bpm*SR))),cyc=Ls*8,S=this.sl;
     const fresh=tg>0&&!S.on&&aAvant===0;S.on=tg;
     if(fresh||S.L!==Ls){const u=PX_SL[idx]*4,g=this.g16(s0),al=Math.round(g/u)*u,delta=(al-g)*15/this.bpm*SR;
      S.s0=Math.round(s0+delta);S.L=Ls;S.k=idx;S.a=0;}
     const F=Math.min(240,Ls>>4),da5=1/(.005*SR);
     for(let i=0;i<n;i++){const s=s0+i,el=s-S.s0;if(el<0)continue;if(S.a<1){S.a+=da5;if(S.a>1)S.a=1;}const off=((el%cyc)+cyc)%cyc,src=S.s0-cyc+off,inS=off%Ls;let g=1;if(inS<F)g=inS/F;else if(inS>Ls-F)g=(Ls-inS)/F;
      const y0=T[0][src&M]*g,y1=T[1][src&M]*g,w=A[i]*S.a;L[i]+=(y0*tr3-L[i])*w;R[i]+=(y1*tr3-R[i])*w;}break;}
   }
  }
  this.n+=n;
  if(any)for(let i=0;i<n;i++){if(L[i]!==L[i]||R[i]!==R[i]){L.fill(0);R.fill(0);this.fdn.clear();this.pre.clear();this.dlp[0]=this.dlp[1]=0;this.dhp[0]=this.dhp[1]=0;this.gt.env=0;this.cg=1;this.rg=0;break;}
   L[i]=sc(L[i]);R[i]=sc(R[i]);}
  return true;}}
registerProcessor('tb-pfx',TBPfx);
/* ================ MASTERING INTELLIGENT (fin de chaîne, avant le volume général) ================
 * Analyse le mix (4 bandes, sonie pondérée K ≈ LUFS court terme) et le rapproche du préréglage choisi :
 *  1. EQ adaptative 4 bandes (plateau 100 Hz, cloches 300 Hz et 2,5 kHz, plateau 8 kHz), lente (≈2 s), figée dans le silence ;
 *  2. compresseur de colle (détection RMS filtrée par un passe-haut, genou doux, mélange parallèle) ;
 *  3. saturation douce (tanh sans repliement) ; 4. image stéréo (graves en mono sous une fréquence, largeur au-dessus) ;
 *  5. gain automatique vers la sonie visée (≈2,5 s, ±12 dB) ; 6. limiteur à anticipation de 1,5 ms (plafond en dBFS, sans clic).
 * Le moteur calcule les réglages à partir du préréglage et de ses 4 macros ; les mesures repartent 10 fois par seconde.
 * Économe : la colle est calculée tous les 8 échantillons (gain interpolé), la saturation est polynomiale (pas d'exp/log).
 * Latence fixe de 1,5 ms, que le mastering soit en marche ou non (aucun saut quand on l'allume). */
class Bq{constructor(){this.b0=1;this.b1=0;this.b2=0;this.a1=0;this.a2=0;this.z1=0;this.z2=0;}
 set(c){this.b0=c[0];this.b1=c[1];this.b2=c[2];this.a1=c[3];this.a2=c[4];}
 run(x){const y=this.b0*x+this.z1;this.z1=this.b1*x-this.a1*y+this.z2;this.z2=this.b2*x-this.a2*y;return y;}}
// passe-haut / passe-bas RBJ → [b0, b1, b2, a1, a2]
function bqhl(hp,f,q){const w=2*Math.PI*f/SR,cs=Math.cos(w),al=Math.sin(w)/(2*q),a0=1+al;
 return hp?[(1+cs)/2/a0,-(1+cs)/a0,(1+cs)/2/a0,-2*cs/a0,(1-al)/a0]:[(1-cs)/2/a0,(1-cs)/a0,(1-cs)/2/a0,-2*cs/a0,(1-al)/a0];}
const MBAND=[[60,.7],[280,.8],[1500,.6],[7500,.7]],MEQ=[[0,100,.7],[1,300,.9],[1,2500,.8],[2,8000,.7]];
class TBMst extends AudioWorkletProcessor{
 constructor(o){super();
  this.p={on:0,tB:[1,-1,0,-5],auto:.5,rng:4,st:[0,0,0,0],thr:-18,ra:2,at:.02,rl:.2,kn:6,cmix:.7,schp:90,drv:.1,smix:.5,wid:1,mono:120,monoA:.8,lu:-13,ag:1,ceil:-1,lrl:.08};
  this.w=0;this.an=MBAND.map(([f,q])=>{const s=new SVF();s.set(f,q);return s;});this.ms=new Float64Array(4).fill(1e-7);this.acc=new Float64Array(4);
  this.eqL=MEQ.map(()=>new Bq());this.eqR=MEQ.map(()=>new Bq());this.G=new Float32Array(4);this.Gs=new Float32Array(4).fill(99);
  const k1=bqc(2,1681,.707,4),k2=bqhl(1,38,.5);this.kf=[0,1].map(()=>{const a=new Bq(),b=new Bq();a.set(k1);b.set(k2);return[a,b];});
  this.kms=1e-9;this.kacc=0;this.inacc=0;this.lufs=-70;this.e=0;this.rms=0;this.hpz=0;this.su=[0,0];this.slp=new SVF();this.slpf=0;this.ag=0;this.agl=1;
  const LA=Math.max(8,Math.round(.0015*SR));this.LA=LA;this.dl=[new Float32Array(LA),new Float32Array(LA)];this.dd=[new Float32Array(LA),new Float32Array(LA)];this.di=0;
  const Q=LA+2;this.Q=Q;this.qv=new Float32Array(Q);this.qx=new Float64Array(Q);this.qh=0;this.qt=0;this.cnt=0;
  this.env=1;this.box=new Float32Array(LA).fill(1);this.bi=0;this.bs=LA;this.rep=0;this.grm=0;this.lrm=0;
  const op=(o&&o.processorOptions)||{};if(op.p){Object.assign(this.p,op.p);this.w=this.p.on?1:0;}
  this.port.onmessage=(e)=>{const m=e.data;if(m.y=='P')Object.assign(this.p,m.p);else if(m.y=='reset'){this.ag=0;this.agl=1;this.G.fill(0);this.ms.fill(1e-7);}};}
 // minimum glissant (file monotone) des gains demandés par le limiteur, sur LA échantillons
 qpush(v){if(v!==v)v=1;const Q=this.Q;let t=this.qt;while(t!==this.qh){const b=(t-1+Q)%Q;if(this.qv[b]>=v)t=b;else break;}this.qv[t]=v;this.qx[t]=this.cnt;this.qt=(t+1)%Q;
  while(this.qx[this.qh]<=this.cnt-this.LA)this.qh=(this.qh+1)%Q;return this.qv[this.qh];}
 process(ins,outs){const I=ins[0],O=outs[0],oL=O[0],oR=O[1]||O[0],n=oL.length,p=this.p,LA=this.LA;
  const iL=I&&I[0]?I[0]:null,iR=I&&I[1]?I[1]:iL;
  const tw=p.on?1:0,dw=1/(.02*SR);
  // ---- réglages du bloc ----
  if(this.w>0||tw>0){
   const gc=1-Math.exp(-n/(1.6*SR)),silent=this.lufs<-55;
   const ref=this.ms[2];
   for(let b=0;b<4;b++){let t=p.st[b]||0;if(b!==2&&!silent){const rel=10*Math.log10(this.ms[b]/ref);t+=Math.max(-p.rng,Math.min(p.rng,(p.tB[b]-rel)*p.auto));}else if(b!==2)t=this.G[b]-(this.G[b]-t)*0;
    if(!silent||b===2)this.G[b]+=(t-this.G[b])*gc;
    if(Math.abs(this.G[b]-this.Gs[b])>.04){this.Gs[b]=this.G[b];const[ty,f,q]=MEQ[b],c=bqc(ty,f,q,this.G[b]);this.eqL[b].set(c);this.eqR[b].set(c);}}
   if(this.slpf!==p.mono){this.slpf=p.mono;this.slp.set(Math.max(20,p.mono),.6);}
  }
  const hpc=1-Math.exp(-2*Math.PI*Math.max(20,p.schp)/SR),rc=1-Math.exp(-1/(.006*SR)),th=p.thr,kn=p.kn,ra=Math.max(1,p.ra);
  const at=Math.exp(-1/(Math.max(1e-4,p.at)*SR)),rl=Math.exp(-1/(Math.max(.01,p.rl)*SR)),at8=Math.pow(at,8),rl8=Math.pow(rl,8),dg=1+p.drv*6;let cg0=this.cg1==null?1:this.cg1,cg1=cg0;
  const ceil=Math.pow(10,p.ceil/20),lrc=1-Math.exp(-1/(Math.max(.01,p.lrl)*SR)),mA=p.monoA,wd=p.wid;
  const ag0=this.agl,ag1=Math.pow(10,this.ag/20);this.agl=ag1;
  let w=this.w,e=this.e,rms=this.rms,env=this.env,bs=this.bs,bi=this.bi,di=this.di,grm=this.grm,lrm=this.lrm;
  const acc=this.acc,an=this.an,eqL=this.eqL,eqR=this.eqR,kf=this.kf,box=this.box,dL=this.dl[0],dR=this.dl[1],xL=this.dd[0],xR=this.dd[1];
  let kacc=0,inacc=0;
  for(let i=0;i<n;i++){
   let il=iL?iL[i]:0,ir=iR?iR[i]:0;if(il!==il)il=0;if(ir!==ir)ir=0;w+=w<tw?Math.min(dw,tw-w):-Math.min(dw,w-tw);
   const xl=xL[di],xr=xR[di];xL[di]=il;xR[di]=ir;   // signal d'origine retardé (pour le contournement)
   if(w<=0&&tw===0){dL[di]=il;dR[di]=ir;oL[i]=xl;if(O[1])oR[i]=xr;di=di+1>=LA?0:di+1;continue;}
   let l=il,r=ir;const m=(l+r)*.5;inacc+=m*m;
   for(let b=0;b<4;b++){const s=an[b];s.run(m);const y=s.bp*s.k;acc[b]+=y*y;}
   for(let b=0;b<4;b++){l=eqL[b].run(l);r=eqR[b].run(r);}
   // colle : détection RMS (5 ms) sur le mono filtré, genou doux, attaque/relâche en dB, mélange parallèle
   const sm=(l+r)*.5;this.hpz+=(sm-this.hpz)*hpc;const sh=sm-this.hpz;rms+=(sh*sh-rms)*rc;
   if((i&7)===0){const xd=rms>1e-12?10*Math.log10(rms)+3:-120,t=TBDyn.gr(xd,th,kn,ra);e=t>e?at8*e+(1-at8)*t:rl8*e+(1-rl8)*t;if(e>grm)grm=e;cg0=cg1;cg1=1-p.cmix+p.cmix*Math.pow(10,-e/20);}
   const cg=cg0+(cg1-cg0)*((i&7)+1)/8;l*=cg;r*=cg;
   // saturation douce (courbe cubique, gain unité pour les petits signaux)
   if(p.smix>0&&p.drv>0){const ul=l*dg,ur=r*dg,yl=ul>1.5?1:ul<-1.5?-1:ul-.1481481*ul*ul*ul,yr=ur>1.5?1:ur<-1.5?-1:ur-.1481481*ur*ur*ur;l+=(yl/dg-l)*p.smix;r+=(yr/dg-r)*p.smix;}
   // image : graves en mono, largeur au-dessus
   const M=(l+r)*.5,S=(l-r)*.5;this.slp.run(S);const Sl=this.slp.lp,S2=Sl*(1-mA)+(S-Sl)*wd;l=M+S2;r=M-S2;
   // sonie (pondération K) mesurée avant le gain automatique
   const kl=kf[0][1].run(kf[0][0].run(l)),kr=kf[1][1].run(kf[1][0].run(r));kacc+=kl*kl+kr*kr;
   const g=ag0+(ag1-ag0)*i/n;l*=g;r*=g;
   // limiteur à anticipation : minimum glissant des gains demandés, relâche, moyenne glissante (rampe linéaire, sans clic)
   const pk=Math.max(l<0?-l:l,r<0?-r:r),req=pk>ceil?ceil/pk:1;this.cnt++;const mn=this.qpush(req);
   env=mn<env?mn:env+(mn-env)*lrc;bs+=env-box[bi];box[bi]=env;bi=bi+1>=LA?0:bi+1;const lg=bs/LA;if(1-lg>lrm)lrm=1-lg;
   const yl=dL[di],yr=dR[di];dL[di]=l;dR[di]=r;di=di+1>=LA?0:di+1;
   let ol=yl*lg,or=yr*lg;if(ol!==ol||or!==or){ol=0;or=0;this.env=1;this.bs=this.LA;this.box.fill(1);}const cc=ceil*1.012;if(ol>cc)ol=cc;else if(ol<-cc)ol=-cc;if(or>cc)or=cc;else if(or<-cc)or=-cc;
   oL[i]=xl+(ol-xl)*w;if(O[1])oR[i]=xr+(or-xr)*w;
  }
  if((bi===0)){let s=0;for(let k=0;k<LA;k++)s+=box[k];bs=s;}
  this.w=w;this.e=e;this.cg1=cg1;this.rms=rms;this.env=env;this.bs=bs;this.bi=bi;this.di=di;this.grm=grm;this.lrm=lrm;
  if(w>0||tw>0){
   // énergies lentes des bandes, sonie (≈1,5 s), gain automatique (≈2,5 s, ±12 dB, figé dans le silence)
   const bc=1-Math.exp(-n/(2*SR)),inms=inacc/n;
   if(inms>1e-8)for(let b=0;b<4;b++){this.ms[b]+=(acc[b]/n-this.ms[b])*bc;}
   acc.fill(0);
   const kc=1-Math.exp(-n/(1.5*SR));this.kms+=(kacc/n-this.kms)*kc;this.lufs=-.691+10*Math.log10(this.kms+1e-12);
   if(p.ag&&this.lufs>-50){const tgt=Math.max(-12,Math.min(12,p.lu-this.lufs));this.ag+=(tgt-this.ag)*(1-Math.exp(-n/(2.5*SR)));}
   else if(!p.ag)this.ag+=(0-this.ag)*(1-Math.exp(-n/(.3*SR)));
  }
  this.rep+=n;
  if(this.rep>=SR*.1){this.rep=0;const ref=this.ms[2];
   // [stabilité] objet de message réutilisé : postMessage sérialise à l'envoi, le fil principal reçoit une copie
   const stm=this.stm||(this.stm={b:[0,0,0,0],g:[0,0,0,0],lu:0,ag:0,out:0,gr:0,lr:0,on:0});
   for(let b=0;b<4;b++)stm.b[b]=10*Math.log10(this.ms[b]/ref);
   for(let b=0;b<4;b++)stm.g[b]=this.G[b];
   stm.lu=this.lufs;stm.ag=this.ag;stm.out=this.lufs+this.ag;stm.gr=this.grm;stm.lr=-20*Math.log10(Math.max(1e-4,1-this.lrm));stm.on=w;
   this.port.postMessage(stm);
   this.grm=0;this.lrm=0;}
  return true;}}
registerProcessor('tb-mst',TBMst);

// ============ [DJ] PLATINE : un morceau lu à vitesse variable (avant, arrière, scratch), boucles, moteur interne ou vinyle timecode ============
// src 0 = moteur interne (PLAY : démarrage et freinage progressifs comme une platine, vitesse = rate) ;
// src 1 = vinyle timecode sur l'entrée (mode relatif : seules la vitesse et le sens comptent, quel que soit le format du timecode).
//   Décodage : les deux canaux du timecode sont deux sinus en quadrature ; la phase atan2(G, D) tourne à f0 × vitesse.
//   f0 (fréquence de la porteuse à 33 tours, pitch à 0) et dir (sens) viennent du calibrage (1000 Hz Serato, 2000 Hz Traktor).
//   iOS (WebKit) ne garantit pas la stéréo : canal gauche seul, ou le même signal sur les deux. Les deux canaux sont comparés
//   (corrélation, équilibre) ; sans vraie quadrature, la vitesse vient de la période de la porteuse (passages par zéro) : mode MONO,
//   vitesse et arrêt seulement, pas de marche arrière. Le bruit (micro, aiguille levée) ne fait pas bouger le morceau : niveau minimal
//   et périodes régulières exigés. q : 0 pas de timecode, 1 mono, 2 stéréo.
// corr multiplie la vitesse (SYNC : la platine suit le tempo de TAMBOUR, même au vinyle) ; shift recale la position (phase).
// [PLL] le calage de phase du SYNC se fait DANS le fil audio, sans sauter la tête de lecture : la vitesse est assouplie (this.phC,
// ±8 % au plus) tant que la source est stable (platine qui tourne, vinyle à main levée) et que la boucle est un nombre entier de temps.
// Messages : grid {bpm, b0, mult} (grille du morceau), clk {run, bpm, t0} (horloge du transport TAMBOUR), sync {on} ; seek, shift et
// tcreset remettent la correction à zéro. st renvoie dq (écart de phase, en temps) et phc (correction courante) pour l'affichage.
/* [DISQUE MAGIQUE] Disque virtuel d'une mesure pour TAMBOUR VINYLE.
 *
 * L'ancien mode TAMBOUR VINYLE relisait l'anneau du direct avec une avance de
 * tlag (120 ms) : dès que la main retenait le disque, la cible « direct »
 * continuait d'avancer et la tête sautait au présent. Ici, le mix TAMBOUR est
 * recopié dans une boucle d'une mesure (2 s à 120 BPM, 96 000 éch. à 48 kHz).
 * La tête de lecture n'est plus une position relative au direct : elle avance
 * à la vitesse LISSÉE du décodeur (tc), intégrée dans la boucle. Le pas brut
 * de phase (v) est trop bruité sur un vrai PCM2900 pour être intégré tel quel
 * (σ≈0,32 éch./éch. : la lecture sautait). Reculer, tenir, pousser plusieurs
 * fois est possible sans jamais « rattraper » le direct.
 *
 *   r      position de lecture dans le disque (échantillons, non modulo)
 *   cur    curseur de capture (écriture) dans la boucle
 *   ancre  r - position du timecode (pw), pour le diagnostic
 *   avance r - position du direct (tw) : 0 = collé au direct, < 0 = en retard
 *
 * La capture s'arrête pendant qu'une main tient le disque (main = 1) et
 * lorsqu'il n'y a plus de signal TAMBOUR à copier : le disque conserve alors
 * sa dernière mesure, ce qui permet de continuer à scratcher séquenceur
 * arrêté. Après un scratch SANS SLIP, la capture reste aussi arrêtée (gele = 1) :
 * le sillon virtuel est alors une boucle figée, la tête peut la parcourir
 * indéfiniment sans rencontrer une frontière écrite avant/après le scratch.
 * SLIP OUI (ou un retour naturel de la tête au direct à ±2 échantillons) rend
 * la capture au direct. En lecture normale, on écrit le bloc courant avant de le relire :
 * le disque colle au direct sans les 120 ms de l'ancien tampon.
 */
class TBDisqueMagique{
 constructor(sr){
  this.sr=sr;
  this.L=Math.max(2048,Math.round(sr*2));           // une mesure de 4 temps à 120 BPM
  this.dL=new Float32Array(this.L);
  this.dR=new Float32Array(this.L);
  this.cur=0;                                       // curseur de capture (mod L)
  this.r=null;                                      // tête de lecture, en échantillons
  this.rVieux=0;                                    // tête sortante pendant un retour au temps
  this.ancre=0;                                     // r - pw
  this.avance=0;                                    // r - tw (négatif = en retard sur le direct)
  this.main=0;                                      // main détectée sur le disque
  this.vlent=1;                                     // vitesse lissée lentement (référence de main)
  this.repos=0;                                     // échantillons consécutifs à vitesse normale (anti-rebond de main)
  this.pret=0;                                      // on a déjà vu le disque tourner normalement
  this.verrou=1;                                    // 1 = aiguille relâchée, calée sur le timecode
  this.gw=1;                                        // gain de sortie (fondu quand la vitesse tombe à 0)
  this.fondu=0;                                     // échantillons restants du retour au temps
  this.fondu0=0;
   this.actif=0;                                     // une source TAMBOUR audible est présente
   this.ecrit=0;                                     // on recopie le bloc courant dans le disque
   this.gele=0;                                      // 1 = boucle figée après un scratch SANS SLIP (la tête lit sans réécriture)
 }
}

/* ===================== [TAMBOUR VINYLE · DEUX DISQUES A/B] =====================
 * Le disque que la tête lit (A) n'est JAMAIS réécrit pendant qu'il tourne. Le
 * séquenceur s'enregistre dans l'autre disque (B), en arrière-plan, indexé sur
 * la phase du motif : l'index 0 d'un disque est le début du cycle du pattern.
 *
 *   A.r       tête de lecture (échantillons, non modulo)
 *   A.rempli  échantillons écrits dans le tour courant (diagnostic)
 *   A.vus     nombre de colonnes de crêtes reçues (A est « plein » quand vus === cols)
 *   phase     p (secondes dans le cycle du motif) et at (heure audio de la mesure)
 *
 * Échange : quand A est plein, que B a reçu un tour complet, que la main est
 * levée et que la tête de A repasse au début en avançant, A et B changent de
 * rôle sans copie. Un fondu de 12 ms mélange l'ancienne et la nouvelle tête ;
 * l'ancien disque n'est vidé qu'à la fin du fondu. Aucun SLIP, aucune avance
 * tlag : le décalage de la tête est conservé.
 *
 * Les crêtes (graves / médiums / aigus) sont calculées pendant l'écriture, à
 * 150 colonnes par seconde, dans des Float32Array préalloués. Aucune allocation
 * n'a lieu pendant le fonctionnement audio : les deux disques et leurs crêtes
 * sont réservés à la création (16 s au maximum, soit 4 mesures à 60 BPM).
 */
const TV_BPS=150, TV_SECONDES=16;
class TBVinyleDeuxDisques{
 constructor(sr,len){
  this.sr=sr;
  this.max=Math.max(2048,Math.round(sr*TV_SECONDES));
  this.maxCols=Math.ceil(this.max*TV_BPS/sr)+1;
  this.bps=TV_BPS;
  this.a1=1-Math.exp(-2*Math.PI*200/sr);
  this.a2=1-Math.exp(-2*Math.PI*2500/sr);
  this.z1=0;this.z2=0;
  this.acCol=-1;this.acN=0;this.acLo=0;this.acMi=0;this.acHi=0;
  this.a=this._disque();
  this.b=this._disque();
  this.lenDemande=0;
  this.fade=null;
  this.ver=0;
  this.snap=0;
  this.dirty=[];
  this.phSec=0;this.phAt=0;this.phOk=0;
  this.reinitialiser(len==null?Math.round(sr*2):len);
 }
 _disque(){return {dL:new Float32Array(this.max),dR:new Float32Array(this.max),
  cLo:new Float32Array(this.maxCols),cMi:new Float32Array(this.maxCols),cHi:new Float32Array(this.maxCols),
  vu:new Uint8Array(this.maxCols),cols:0,vus:0,len:0,rempli:0,r:null,main:0,pret:0,vlent:1,repos:0,gw:1,ancre:0,avance:0,cur:-1};}
 _flux(){this.z1=0;this.z2=0;this.acCol=-1;this.acN=0;this.acLo=0;this.acMi=0;this.acHi=0;}
 _vider(d){d.cLo.fill(0,0,this.maxCols);d.cMi.fill(0,0,this.maxCols);d.cHi.fill(0,0,this.maxCols);d.vu.fill(0,0,this.maxCols);d.cols=0;d.vus=0;}
 _reset(d,len,garderTete){
  const r=d.r,m=d.main,p=d.pret,v=d.vlent,re=d.repos,g=d.gw;
  len=Math.max(128,Math.min(this.max,Math.round(len)));
  d.len=len;d.rempli=0;d.r=null;d.ancre=0;d.avance=0;d.cur=-1;
  d.main=0;d.pret=0;d.vlent=1;d.repos=0;d.gw=1;
  this._vider(d);d.cols=Math.max(1,Math.ceil(len*this.bps/this.sr));
  if(garderTete&&r!=null){d.r=r;d.main=m;d.pret=p;d.vlent=v;d.repos=re;d.gw=g;}
 }
 reinitialiser(len){
  len=Math.max(128,Math.min(this.max,Math.round(len)));
  this.lenDemande=len;
  this._reset(this.a,len,false);this._reset(this.b,len,false);
  this.fade=null;this._flux();this.dirty.length=0;this.phOk=0;
  this.ver++;this.snap=1;
 }
 plein(d){return !!d&&d.vus>=d.cols&&d.cols>0;}
 loopSec(){return this.lenDemande/this.sr;}
 setPhase(p,at){p=+p;at=+at;if(!isFinite(p)||!isFinite(at))return;this.phSec=p;this.phAt=at;this.phOk=1;}
 phaseAt(t){const L=this.loopSec();if(!(L>0))return 0;let p=(this.phSec+(t-this.phAt))%L;if(p<0)p+=L;return p;}
 // Changement de tempo / de longueur de motif : A termine son ancienne boucle ;
 // seul le disque cible (B) est remis à la nouvelle longueur. S'il n'est pas
 // encore plein, A est encore en train de se remplir : on le réinitialise à la
 // nouvelle longueur en reportant sa position en proportion.
 setLen(len){
  len=Math.max(128,Math.min(this.max,Math.round(len)));
  if(len===this.lenDemande)return;
  this.lenDemande=len;this.phOk=0;
  if(this.fade)return;                      // l'échange en cours finira avec la nouvelle longueur
  const A=this.a;
  if(!this.plein(A)){
   const fr=A.r==null?null:(((A.r%A.len)+A.len)%A.len)/A.len;
   this._reset(A,len,true);
   if(fr!=null)A.r=fr*len;
   this.ver++;this.snap=1;
  }else this._reset(this.b,len,false);
  this._flux();this.dirty.length=0;
 }
 _finCol(d){if(this.acCol<0||this.acCol>=d.cols||this.acN<1)return;
  const n=this.acN;d.cLo[this.acCol]=Math.sqrt(this.acLo/n);d.cMi[this.acCol]=Math.sqrt(this.acMi/n);d.cHi[this.acCol]=Math.sqrt(this.acHi/n);
  if(!d.vu[this.acCol]){d.vu[this.acCol]=1;d.vus++;}
  if(d===this.a)this.dirty.push(this.acCol);
  this.acN=0;this.acLo=0;this.acMi=0;this.acHi=0;
 }
 // Écrit un bloc dans d et met à jour les crêtes de la colonne courante.
 // Le curseur d'écriture est SÉQUENTIEL : la phase ne sert qu'à l'ancrer au
 // début d'une prise, puis il avance échantillon par échantillon. Les mises à
 // jour de phase du fil principal (toutes les 25 ms) ont une gigue de quelques
 // échantillons sur un vrai PC : les suivre à chaque bloc sautait des colonnes
 // et le disque A ne devenait jamais « plein ». On ne recale le curseur que si
 // la phase a réellement changé (nouveau pattern, saut > 100 ms).
 ecrire(d,at,bt,N,start){
  const len=d.len,st=((start%len)+len)%len;
  if(d.cur<0)d.cur=st;
  else{let dd=(st-d.cur+len)%len;if(dd>len/2)dd=len-dd;if(dd>this.sr*.1)d.cur=st;}
  let pos=d.cur,reste=d.rempli<len;
  for(let j=0;j<N;j++){
   const a=at?at[j]:0,b=bt?bt[j]:0;d.dL[pos]=a;d.dR[pos]=b;
   const col=(pos*this.bps/this.sr)|0;
   if(col!==this.acCol){this._finCol(d);this.acCol=col;}
   const v=.5*(a+b);this.z1+=this.a1*(v-this.z1);this.z2+=this.a2*(v-this.z2);
   const lo=this.z1,mi=this.z2-this.z1,hi=v-this.z2;
   this.acLo+=lo*lo;this.acMi+=mi*mi;this.acHi+=hi*hi;this.acN++;
   d.rempli++;reste=1;
   if(++pos>=len)pos=0;
  }
  // Le dernier tour est complet : la dernière colonne n'a pas encore vu de
  // changement de colonne, on la ferme ici pour qu'elle apparaisse au graphe.
  d.cur=pos;
  if(reste&&d.rempli>=len)this._finCol(d);
 }
 // Capture d'un bloc. `start` est l'index du motif au début du bloc (horloge
 // de phase venue du fil principal) ; sans phase valide, on n'écrit rien.
 capture(at,bt,N,start,run,main){
  if(this.fade)return;
  const A=this.a,B=this.b;
  if(!run){
   if(!this.plein(A)&&(A.rempli||A.vus)){this._reset(A,A.len,true);this._flux();this.dirty.length=0;this.ver++;this.snap=1;}
   else if(B.rempli||B.vus)this._reset(B,B.len,false);
   return;
  }
  if(!this.plein(A)){
   // Sous la main, on ne réécrit pas ce que la tête lit : on repartira d'un
   // tour propre au relâchement.
   if(main){if(A.rempli||A.vus){this._reset(A,A.len,true);this._flux();this.dirty.length=0;this.ver++;this.snap=1;}return;}
   this.ecrire(A,at,bt,N,start);
  }else{
   // B s'enregistre en arrière-plan, y compris pendant qu'une main retient A.
   this.ecrire(B,at,bt,N,start);
  }
 }
 // Début de l'échange : B devient A immédiatement (la tête de B est posée à
 // la même fraction de boucle), A reste lu pendant le fondu de 12 ms.
 echange(frac){
  const A=this.a,B=this.b;
  B.r=frac*B.len;B.ancre=B.r;B.avance=0;
  B.main=A.main;B.pret=A.pret;B.vlent=A.vlent;B.repos=A.repos;B.gw=A.gw;
  this.fade={vieux:A,r:A.r,t:0,n:Math.max(1,Math.round(this.sr*.012))};
  this.a=B;this.b=A;this.ver++;this.snap=1;this.dirty.length=0;this._flux();
 }
 // Fin du fondu : l'ancien disque devient le disque d'enregistrement.
 finEchange(){
  if(!this.fade)return;
  const V=this.fade.vieux;this.fade=null;
  this._reset(V,this.lenDemande,false);this._flux();this.dirty.length=0;
 }
}
/* [RESTAURATION VINYLE] Chaîne de restitution pour la source VINYLE (morceau chargé), dans le AudioWorklet.
 *
 * Traitement temps réel, sans allocation dans process(), en float32, à latence nulle (filtres causaux) :
 *   1. filtre infrasonique 12 Hz (passe-haut Butterworth 2e ordre, -0,5 dB à 20 Hz) : retire DC et rumble sans toucher au grave audible ;
 *   2. RIAA inverse optionnelle (norme IEC 60098 : 3180 / 318 / 75 µs) pour une numérisation PRISE AVANT le préampli
 *      phono (signal « phono brut »). Elle n'est JAMAIS appliquée automatiquement à un vinyle déjà égalisé : le coffret
 *      à bascule « RIAA INVERSE (PHONO BRUT) » est à ON seulement dans ce cas. Elle coupe le grave sous 500 Hz et
 *      remonte les aigus (≈ +19,3 dB à 20 kHz) : headroom de -6 dB avant, normalisation à 0 dB à 1 kHz ;
 *   3. déclicheur à médiane 3 points (à confirmation par les voisins) : n'agit que sur les impulsions isolées,
 *      ne touche pas les attaques musicales ; dose 0..1, mélange progressif vers l'échantillon médian ;
 *   4. restaurateur de dynamique : expandeur doux sous -26 dBFS + accent de transitoire par écart enveloppe
 *      rapide/lente (stéréo lié pour garder l'image) ; les passages forts restent intacts, le souffle et les
 *      micro-détails sonores sont atténués, les attaques gagnent du punch ;
 *   5. sécurité : écrêtage doux asymptotique au-dessus de 0,97, plafond 0,995 (jamais de hard clip), pas de dither en temps réel.
 *
 * Presets (DJ.vinylRestore) : 0 NON · 1 DOUX · 2 STANDARD · 3 FORT. Le DSP ne tourne que pour src === 1 et tam === 0.
 * À régler d'abord sur un extrait musical avant de l'appliquer à tout un disque.
 */
class TBVBiq{constructor(){this.b0=1;this.b1=0;this.b2=0;this.a1=0;this.a2=0;this.z1=0;this.z2=0;}
 set(c){this.b0=c[0];this.b1=c[1];this.b2=c[2];this.a1=c[3];this.a2=c[4];}
 run(x){const y=this.b0*x+this.z1;this.z1=this.b1*x-this.a1*y+this.z2;this.z2=this.b2*x-this.a2*y;return y;}
 reset(){this.z1=0;this.z2=0;}}

class TBVinyleFx{
 constructor(sr){
  this.sr=sr;
  this.preset=0;this.on=0;this.rumble=0;this.clicks=0;this.dyn=0;this.riaa=0;
  this.hp=[new TBVBiq(),new TBVBiq()];
  this.ri=[new TBVBiq(),new TBVBiq()];
  this.dcEnv=[0,0];
  this.dys={ef:0,es:0};
  this.debug={clics:0,gainMin:1,gainMax:1,crete:0};
  // Filtres infrasoniques du même modèle que les biquads ci-dessus (formule RBJ, Q = 1/√2).
  const w=2*Math.PI*12/sr,cs=Math.cos(w),al=Math.sin(w)/(2*0.70710678),a0=1+al;
  this.hpc=[(1+cs)/2/a0,-(1+cs)/a0,(1+cs)/2/a0,-2*cs/a0,(1-al)/a0];
  this.ric=this._riaaInvCoef();
  this.hp.forEach(q=>q.set(this.hpc));this.ri.forEach(q=>q.set(this.ric));
  this.hpcSet=0;this.ricSet=0;
  this.set({preset:0});
 }
 // Coefficients de RIAA PLAYBACK (pôles/zéros de SoX/torchaudio) puis inversion : H_inv = D_playback / N_playback,
 // normalisée à 0 dB à 1 kHz. 44,1 / 48 / 88,2 / 96 kHz ; autre taux : on retombe sur les coeffs 48 kHz.
 _riaaInvCoef(){
  const T={44100:[[-0.2014898,0.9233820],[0.7083149,0.9924091]],48000:[[-0.1766069,0.9321590],[0.7396325,0.9931330]],
    88200:[[-0.1168735,0.9648312],[0.8590646,0.9964002]],96000:[[-0.1141486,0.9676817],[0.8699137,0.9966946]]};
  const sr=T[this.sr]?this.sr:48000,z=T[sr][0],p=T[sr][1];
  const b1=-(z[0]+z[1]),b2=z[0]*z[1],a1=-(p[0]+p[1]),a2=p[0]*p[1];
  const w=2*Math.PI*1000/sr,zr=Math.cos(w),zi=Math.sin(w),z2r=Math.cos(2*w),z2i=Math.sin(2*w);
  // |1 + a1 z^-1 + a2 z^-2| et |1 + b1 z^-1 + b2 z^-2| à 1 kHz
  const nr=1+a1*zr+a2*z2r,ni=-(a1*zi+a2*z2i),dr=1+b1*zr+b2*z2r,di=-(b1*zi+b2*z2i);
  const g=Math.sqrt((nr*nr+ni*ni)/(dr*dr+di*di));
  return [1/g,a1/g,a2/g,b1,b2];
 }
 set(o){
  if(!o)return;
  if(o.preset!=null){
   const p=Math.max(0,Math.min(3,o.preset|0));this.preset=p;this.on=p?1:0;
   const CL=[0,.35,.55,.80],DY=[0,.30,.45,.65];this.clicks=CL[p];this.dyn=DY[p];this.rumble=p?1:0;
  }
  if(o.on!=null)this.on=o.on?1:0;
  if(o.rumble!=null)this.rumble=o.rumble?1:0;
  if(o.clicks!=null)this.clicks=Math.max(0,Math.min(1,+o.clicks||0));
  if(o.dyn!=null)this.dyn=Math.max(0,Math.min(1,+o.dyn||0));
  if(o.riaa!=null)this.riaa=o.riaa?1:0;
  if(this.hp&&!this.hpcSet){this.hp.forEach(q=>q.set(this.hpc));this.hpcSet=1;}
  if(this.ri&&!this.ricSet){this.ri.forEach(q=>q.set(this.ric));this.ricSet=1;}
 }
 reset(){
  this.hp.forEach(q=>q.reset());this.ri.forEach(q=>q.reset());
  this.dcEnv[0]=this.dcEnv[1]=0;this.dys.ef=this.dys.es=0;this.debug.clics=0;this.debug.gainMin=1;this.debug.gainMax=1;this.debug.crete=0;
 }
 // Appelée une fois par bloc, après le calcul des échantillons de cette platine. Modifie oL/oR sur place.
 process(oL,oR,n){
  if(!this.on)return;
  const sr=this.sr;
  // 1. infrason / DC
  if(this.rumble){for(let i=0;i<n;i++){oL[i]=this.hp[0].run(oL[i]);oR[i]=this.hp[1].run(oR[i]);}}
  // 2. RIAA inverse (option phono brut), avec 6 dB de marge
  if(this.riaa){const h=Math.pow(10,-6/20);for(let i=0;i<n;i++){oL[i]=this.ri[0].run(oL[i])*h;oR[i]=this.ri[1].run(oR[i])*h;}}
  // 3. déclicheur : médiane de 3 avec confirmation par les deux voisins, échantillons de bord non modifiés
  if(this.clicks>0){
   const amt=this.clicks,ek=1-Math.exp(-1/(sr*.02));
   for(let c=0;c<2;c++){
    const A=c?oR:oL;let e=this.dcEnv[c];
    for(let i=1;i<n-1;i++){
     const pr=A[i-1],cu=A[i],ne=A[i+1];
     const md=Math.max(Math.min(pr,cu),Math.min(Math.max(pr,cu),ne));   // médiane de pr, cu, ne
     const dev=cu-md,span=ne-pr;
     const thr=Math.max(.02,5*e);
     if(Math.abs(dev)>thr&&Math.abs(span)<Math.abs(dev)*.8){A[i]=cu+amt*(md-cu);e+=(Math.abs(A[i]-(pr+ne)*.5)-e)*ek;if(c===0||c===1)this.debug.clics++;}
     else e+=(Math.abs(cu-(pr+ne)*.5)-e)*ek;
    }
    this.dcEnv[c]=e;
   }
  }
  // 4. dynamique : expandeur doux (sous -26 dBFS) + accent de transitoire (enveloppes rapide/lente liées)
  if(this.dyn>0){
   const amt=this.dyn,af=Math.exp(-1/(sr*.0008)),rf=Math.exp(-1/(sr*.03)),as=Math.exp(-1/(sr*.02)),rs=Math.exp(-1/(sr*.25));
   const T=.05, gmin=Math.min(1.6,1+.45*amt);let ef=this.dys.ef,es=this.dys.es;
   for(let i=0;i<n;i++){
    const l=oL[i],r=oR[i],pk=Math.max(Math.abs(l),Math.abs(r));
    ef=pk>ef?af*ef+(1-af)*pk:rf*ef+(1-rf)*pk;
    es=pk>es?as*es+(1-as)*pk:rs*es+(1-rs)*pk;
    let g=1;
    if(es<T){g=Math.pow(Math.max(0,es)/T,amt*.8);if(g<.2)g=.2;}
    if(amt>0&&es>1e-7){const ratio=ef/(es+1e-9);if(ratio>1.02)g*=Math.min(gmin,Math.pow(Math.min(4,ratio),amt*.35));}
    oL[i]=l*g;oR[i]=r*g;
    if(g<this.debug.gainMin)this.debug.gainMin=g;if(g>this.debug.gainMax)this.debug.gainMax=g;
   }
   this.dys.ef=ef;this.dys.es=es;
  }
  // 5. sécurité anti-crément : écrêtage doux asymptotique au-delà de 0,98 (jamais de hard clip)
  const c=.97,w=.025;
  for(let i=0;i<n;i++){let a=oL[i],b=oR[i];if(a!==a)a=0;if(b!==b)b=0;if(a>c)a=c+w*Math.tanh((a-c)/w);else if(a<-c)a=-c-w*Math.tanh((-a-c)/w);if(b>c)b=c+w*Math.tanh((b-c)/w);else if(b<-c)b=-c-w*Math.tanh((-b-c)/w);oL[i]=a;oR[i]=b;if(Math.abs(a)>this.debug.crete)this.debug.crete=Math.abs(a);if(Math.abs(b)>this.debug.crete)this.debug.crete=Math.abs(b);}
 }
}
class TBDeck extends AudioWorkletProcessor{
 constructor(){super();this.L=null;this.R=null;this.n=0;this.sr=SR;this.pos=0;this.mot=0;this.rate=1;this.play=0;this.src=0;this.corr=1;this.lp=null;this.vol=1;
  this.f0=1000;this.dir=1;this.k=0;this.end=0;this.ist=1;this.istp=1;this.lr=1;this.tcReset();
  // [SYNC] grille du morceau (bpm, temps du premier temps de la grille en secondes du morceau, interprétation demi/double temps) et
  // horloge du transport TAMBOUR : temps de grille = (currentTime − refT0) × refBpm/60. phC : correction de phase courante (fraction de
  // vitesse). tcs : vitesse vinyle lissée (test de stabilité, une main sur le disque ne doit pas être combattue).
  this.bpm=0;this.b0=0;this.mult=1;this.syncOn=0;this.refBpm=0;this.refT0=0;this.refRun=0;this.phC=0;this.tcs=0;this.dq=0;
  // [TIME STRETCH] grains lus à vitesse 1 (hauteur conservée) pendant que le transport avance à la vitesse demandée
  this.stretch=0;this.gN=1024;this.g0={c:0,r:0};this.g1={c:0,r:0};
  // [TAMBOUR VINYLE] anneau stéréo du mix TAMBOUR (entrée 1) relu à la vitesse du vinyle
  this.tam=0;this.tL=null;this.tR=null;this.tN=0;this.tw=0;this.trp=0;this.tlag=512;this.tlock=0;this.tfade=0;this.tfade0=0;this.tstill=0;this.twait=0;this.tclip=0;
  // [DVS·POSITION] tlagMs = avance du direct sur la tête de lecture (ms, réglable : 120 par défaut).
  // pw = position cumulée du sillon (échantillons du contexte), tpa = ancre (point de lecture − position) posée à chaque raccrochage
  // au direct ; xpos/xv/hostTime viennent du décodeur natif (vitesse ET position, horodatées).
  this.tlagMs=120;this.pw=0;this.tpa=null;this.xpos=0;this.xoff=null;this.xhs=0;this.xarr=0;this.xsr=48000;this.xepoch=0;this.xlock=0;this.xhead=0;this.tcorr=0;
  // [DISQUE MAGIQUE] disque virtuel d'une mesure, slip (retour au temps), recalage demandé par le décodeur natif.
  this.disque=null;this.slip=0;this.dRecal=0;
  // [VINYLE · PRISE EN MAIN A/B] une seule platine suit le timecode ; l'autre tourne seule à
  // la dernière vitesse de jeu stable (this.lr), avec un fondu de vitesse de 10 ms.
  this.vinyleActif=1;this.vlibre=1;this.vlibreCur=1;this.vbase=1;
  // [TAMBOUR VINYLE · GRAPHE] paire A/B indexée sur le temps du motif (tam2=1) ; tamLen2 est la longueur demandée par le fil principal.
  this.tam2=0;this.v2=null;this.tamLen2=0;this.tamRun2=0;
  // [TAMBOUR VINYLE · CHANGEMENT DE SONG] instant (heure audio) du prochain lancement et longueur du motif.
  this.tamGoT=null;this.tamGoN=0;
  // [RESTAURATION VINYLE] chaîne qualité pour la source VINYLE (morceau chargé), sans effet sur TAMBOUR VINYLE.
  this.vf=new TBVinyleFx(SR);this._vsrc=-1;
  // [LATENCE DVS] horodatage de la chaîne timecode → audio (mesure seule, aucun effet sur le son).
  // Pour chaque message 'ext' horodaté : rx = âge à la réception dans le worklet, blk = âge au début du premier
  // bloc de rendu qui le consomme, att = attente réception → bloc (ms). L'âge est ramené au meilleur trajet
  // observé (xoff) : c'est un excédent ; la latence absolue se mesure en boucle physique (entrée + sortie).
  this.lat={cap:2048,n:0,i:0,rx:new Float32Array(2048),blk:new Float32Array(2048),att:new Float32Array(2048),tot:0,hs:0,rxT:0,pend:0,pi:-1};
  this.port.onmessage=(e)=>{const m=e.data;
   if(m.y==='load'){this.L=m.L;this.R=m.R||m.L;this.n=this.L.length;this.sr=m.sr;this.pos=0;this.lp=null;this.end=0;this.gReset(0);this.vf.reset();}
   // o.jump : départ à la vitesse de jeu tout de suite (départ calé du SYNC) au lieu de la montée en régime de 120 ms
   else if(m.y==='set'){const st=this.stretch,wt=this.tam,ot=this.tlagMs;Object.assign(this,m.o);if(m.o&&m.o.tlagMs!=null&&this.tlagMs!==ot){this.tlagMs=clamp(+this.tlagMs||120,40,1000);this.tlag=Math.max(64,Math.round(SR*this.tlagMs/1000));}if(st!==this.stretch)this.gReset(this.pos);
    if(this.tam&&!wt){this.tamGoT=null;this.tamGoN=0;if(this.tam2){if(!this.v2)this.tInit2();else this.v2.reinitialiser(this.tamLen2||Math.round(SR*2));}else this.tInit();}
    if(this.jump&&this.play)this.mot=this.rate;this.jump=0;}
   // [SYNC] grille du morceau et horloge du transport TAMBOUR (mult : 2 = deux temps de platine par temps de TAMBOUR, 0.5 = l'inverse)
   else if(m.y==='grid'){this.bpm=+m.bpm||0;this.b0=Math.max(0,+m.b0||0);const mu=+m.mult;this.mult=mu===.5||mu===2?mu:1;}
   else if(m.y==='clk'){this.refRun=m.run?1:0;this.refBpm=+m.bpm||0;this.refT0=+m.t0||0;}
   // [TAMBOUR VINYLE · GRAPHE] longueur du motif en échantillons et phase du motif (horodatée à l'heure audio).
   else if(m.y==='tlen'){this.tamLen2=Math.max(128,Math.min(Math.round(SR*16),Math.round(+m.n||0)));if(this.v2)this.v2.setLen(this.tamLen2);}
   else if(m.y==='tamph'){this.tamRun2=m.run?1:0;if(this.v2)this.v2.setPhase(m.p,m.at);}
   // [TAMBOUR VINYLE · CHANGEMENT DE SONG] le fil principal annonce l'instant (heure audio) du nouveau motif.
   else if(m.y==='tamgo'){this.tamGoT=+m.t||0;this.tamGoN=Math.max(128,Math.min(Math.round(SR*16),Math.round(+m.n||0)));}
   // [VINYLE · PRISE EN MAIN A/B] active = suit le timecode ; libre = tourne seule, décodeur toujours allumé.
   else if(m.y==='vactif'){const av=this.vinyleActif;this.vinyleActif=m.on?1:0;
    if(av&&!this.vinyleActif){this.vlibre=clamp(this.lr||1,.1,4);this.vlibreCur=this.vbase;}
    if(!av&&this.vinyleActif&&this.v2){const A=this.v2.a;A.main=0;A.pret=0;A.vlent=this.lr||1;}
   }
   else if(m.y==='sync')this.syncOn=m.on?1:0;                                  // pas de remise à zéro brutale : la correction glisse vers 0
   else if(m.y==='slip'){                                                      // retour au temps après un scratch (SLIP)
    const av=this.slip;this.slip=m.on?1:0;
    // [DISQUE FIGÉ] passé à SLIP OUI après un scratch SANS SLIP, on revient immédiatement au direct avec le fondu de 12 ms.
    if(this.slip&&!av&&this.disque&&this.disque.gele&&!this.disque.main&&this.tam){const D=this.disque;D.rVieux=D.r;D.r=this.tw;D.fondu0=Math.max(1,Math.round(SR*.012));D.fondu=D.fondu0;D.verrou=0;D.gele=0;}
   }
   else if(m.y==='vinyl'){if(this.vf)this.vf.set(m.o||m);}                    // [RESTAURATION VINYLE] preset + RIAA inverse
   else if(m.y==='seek'){this.pos=clamp(m.p,0,Math.max(0,this.n-2));this.end=0;this.phC=0;this.gReset(this.pos);}
   else if(m.y==='shift'){this.pos=clamp(this.pos+m.d,0,Math.max(0,this.n-2));this.phC=0;this.gReset(this.pos);}
   else if(m.y==='loop'){this.lp=m.a==null?null:{a:m.a,b:m.b};this.gReset(this.pos);}
   else if(m.y==='tcreset'){this.tcReset();this.phC=0;}                        // tête de lecture réinitialisée : la PLL repart de zéro
   // [LATENCE DVS] lecture / remise à zéro des anneaux d'horodatage (réponse à la demande du fil principal).
   else if(m.y==='lat'){if(m.reset)this.latVide();if(m.get!=null){const L=this.lat;this.port.postMessage({y:'lat',id:m.get,n:L.n,tot:L.tot,rx:L.rx.slice(0,L.cap),blk:L.blk.slice(0,L.cap),att:L.att.slice(0,L.cap)});}}
   // [DVS] timecode lu ailleurs (module natif de l'iPad) : ~100 fois par seconde arrivent la VITESSE et la POSITION cumulée
   // du sillon (m.position en secondes, m.hostTime en ms, m.sr, m.epoch). On ne se contente plus de la vitesse : chaque
   // message retardé ou perdu ferait dériver la lecture par rapport au disque.
   else if(m.y==='ext'){this.ext=m.on?1:0;
    if(m.on){this.xv=+m.v||0;this.xhz=+m.hz||0;this.xlev=+m.lev||0;this.xq=m.q|0;this.xt=currentTime;
     if(m.position!=null){const p=+m.position||0,ep=m.epoch==null?this.xepoch:(m.epoch|0);
      if(ep!==this.xepoch){this.xepoch=ep;this.tpa=null;this.dRecal=1;}     // moteur natif relancé : nouvelle époque, on réancre
      if(this.xhead&&Math.abs(p-(this.xpos+this.xv*Math.max(0,currentTime-this.xarr)))>.08){this.tpa=null;this.dRecal=1;}   // saut de position (décrochage), en secondes
      this.xpos=p;this.xsr=+m.sr||SR;this.xlock=this.xq>0?1:0;this.xhead=1;
      // horloge : hostTime (ms, mach_absolute_time) → temps du contexte audio. Le décalage suit le minimum observé
      // (message le moins retardé) et dérive lentement ; il sert à extrapoler la position entre deux messages.
      const hs=(+m.hostTime||0)*.001,dt=Math.max(0,currentTime-this.xarr);
      if(hs>0){const o=currentTime-hs;if(this.xoff==null||o<this.xoff)this.xoff=o;else this.xoff=Math.min(o,this.xoff+dt*1e-4);this.xhs=hs;}else{this.xoff=null;this.xhs=0;}
      if(hs>0)this.latRecoit(hs);
     }else{this.xlock=0;this.xhead=0;}
     this.xarr=currentTime;
    }else{this.tc=0;this.xlock=0;this.xhead=0;this.xoff=null;this.tpa=null;if(this.disque){this.disque.r=null;this.disque.rVieux=null;this.disque.fondu=0;}}
   }};}
 // [LATENCE DVS] anneau des âges (fil audio : aucune allocation, quelques écritures par message).
 latVide(){const L=this.lat;L.n=0;L.i=0;L.tot=0;L.pend=0;L.pi=-1;}
 latRecoit(hs){const L=this.lat;if(!(hs>0)||this.xoff==null)return;let a=(currentTime-hs-this.xoff)*1000;if(a<0)a=0;const i=L.i;L.rx[i]=a;L.blk[i]=-1;L.att[i]=-1;L.pi=i;L.i=i+1>=L.cap?0:i+1;if(L.n<L.cap)L.n++;L.tot++;L.hs=hs;L.rxT=currentTime;L.pend=1;}
 latBloc(){const L=this.lat;if(!L.pend)return;L.pend=0;let a=(currentTime-L.hs-this.xoff)*1000;if(a<0)a=0;let w=(currentTime-L.rxT)*1000;if(w<0)w=0;const i=L.pi;if(i>=0&&i<L.cap){L.blk[i]=a;L.att[i]=w;}}
 // décodeur remis à zéro (entrée branchée, débranchée ou changée) ; ~40 ms sans décoder, le temps que le signal se pose
 tcReset(){this.ph=0;this.tc=0;this.hz=0;this.hl=0;this.hr=0;this.el=1e-6;this.er=1e-6;this.xc=0;this.qs=.5;this.ref=1e-6;this.lev=0;this.q=0;
  this.ix=0;this.zs=0;this.zt=0;this.zp=0;this.arm=0;this.mv=0;this.hold=Math.round(SR*.04);this.ext=0;this.xv=0;this.xt=0;
  this.xpos=0;this.xoff=null;this.xhs=0;this.xarr=0;this.xsr=SR;this.xepoch=0;this.xlock=0;this.xhead=0;this.pw=0;this.tpa=null;this.tcorr=0;
   if(this.disque){this.disque.r=null;this.disque.rVieux=null;this.disque.fondu=0;this.disque.verrou=1;this.disque.main=0;this.disque.pret=0;this.disque.gele=0;}
  this.bo=0;this.obs=0;this.bm=0;this.bc=0;this.still=SR;this.sbo=0;this.sf=0;this.sf0=1;this.pm=0;}
  // [TIME STRETCH] remet les grains sur la position de lecture (saut, boucle, changement de mode)
  gReset(p){const G=this.gN;this.g0.c=0;this.g0.r=p||0;this.g1.c=G>>1;this.g1.r=p||0;}
  // lecture interpolée d'un échantillon à une position flottante, en respectant la boucle
  gRead(X,q,lp,n){if(lp){const lb=Math.min(lp.b,n-2),len=lb-lp.a;if(len>2){if(q>=lb)q-=len*Math.ceil((q-lb+1e-9)/len);else if(q<lp.a)q+=len*Math.ceil((lp.a-q)/len);}}
   if(q<0||q>n-2)return 0;const i0=q|0,f=q-i0;return X[i0]+(X[i0+1<n?i0+1:i0]-X[i0])*f;}
  // aligne le départ d'un grain sur la phase du grain sortant (WSOLA simplifié, ±128 échantillons)
  gAlign(X,q,ref,lp,n){let best=q,bv=-1e30;for(let d=-128;d<=128;d++){const c=q+d;let s=0;for(let k=0;k<64;k++)s+=this.gRead(X,c+k,lp,n)*this.gRead(X,ref+k,lp,n);if(s>bv){bv=s;best=c;}}return best;}
  // [DISQUE MAGIQUE] (13a-disque-magique.js) le disque virtuel d'une mesure remplace l'ancien anneau du direct.
  // tlag/trp/tN restent des diagnostics de compatibilité ; l'anneau de 2^19 échantillons n'est plus alloué.
  tInit(){this.tN=1<<19;this.tw=0;this.trp=0;this.tlock=0;this.tfade=0;this.tfade0=0;this.tstill=0;this.twait=0;this.tclip=0;this.tlag=Math.max(64,Math.round(SR*(this.tlagMs||120)/1000));this.tpa=null;this.pw=0;
   this.disque=new TBDisqueMagique(SR);this.dRecal=0;}
  // [TAMBOUR VINYLE · GRAPHE] deux disques A/B préalloués (16 s max), crêtes et phase du motif.
  tInit2(){this.v2=new TBVinyleDeuxDisques(SR,this.tamLen2||Math.round(SR*2));this.tw=0;this.tpa=null;this.pw=0;this.tamRun2=0;this.tamGoT=null;this.tamGoN=0;}
  // vitesse libre : fondu de 10 ms vers la dernière vitesse de jeu stable (sans suivre une main sur le vinyle)
  vLibreTick(){this.vlibreCur+=(this.vlibre-this.vlibreCur)*(1-Math.exp(-1/(SR*.010)));return this.vlibreCur;}
 // [VINYLE] démarrage instantané (ist) : un plateau à courroie met jusqu'à une seconde à prendre sa vitesse. Le disque part de l'arrêt
 // (arrêté depuis 150 ms) : on observe 15 ms ; s'il accélère comme un moteur (moins de 6 fois sa vitesse par seconde), le morceau part
 // tout de suite à la vitesse de jeu habituelle (lr), puis suit le disque dès qu'il l'a rattrapée. Une main va bien plus vite qu'un moteur,
 // recule ou relâche : elle garde le disque, le scratch n'est pas touché.
 // [VINYLE] arrêt instantané (istp) : quand le moteur est coupé, un plateau à courroie met une seconde à s'arrêter et le morceau
 // ralentirait avec lui. Dès que la vitesse retombe sous 82 % de la vitesse de jeu (lr) — au-delà d'un réglage de pitch ±16 % —
 // c'est un arrêt : le son se coupe en 4 ms (fondu, aucun clic) et reste muet jusqu'à l'arrêt complet du plateau. Une main qui
 // reprend le disque (marche arrière) ou le remet à sa vitesse relâche l'arrêt tout de suite.
  istep(m){
  if(!this.vinyleActif)return m;
  if(this.sbo){// arrêt tenu : muet jusqu'à l'arrêt complet du plateau (ou une main qui le reprend)
   if(Math.abs(m)<1e-4||m<0||m>.82*this.lr)this.sbo=0;
   else{this.still=0;this.pm=m;if(this.sf>0){this.sf--;return m*(this.sf/this.sf0);}return 0;}}
  const r=this.istep0(m);
  // vitesse tombée sous 82 % de la vitesse de jeu : arrêt du moteur (pas un pitch), fondu de 4 ms puis silence
  if(this.istp&&m>0&&r>0&&this.pm>=.82*this.lr&&m<.82*this.lr){this.sbo=1;this.sf0=this.sf=Math.max(1,Math.round(SR*.004));this.still=0;this.pm=m;return m*(this.sf--/this.sf0);}
  this.pm=m;return r;}
 istep0(m){
  if(this.bo){this.bc++;if(m<.02||m>=.97*this.lr||m>1.12*this.lr||m<this.bm-.04||m>.15+6*this.lr*this.bc/SR||this.bc>SR*2)this.bo=0;else{if(m>this.bm)this.bm=m;return this.lr;}}
  if(this.obs){if(m<=0){this.obs=0;return m;}if(--this.obs===0&&m>.02&&m<.15*this.lr){this.bo=1;this.bm=m;this.bc=Math.round(SR*.015);return this.lr;}return m;}
  const a=Math.abs(m);if(a<.03){this.still++;return m;}
  if(this.ist&&this.still>SR*.15&&m>0)this.obs=Math.round(SR*.015);
  this.still=0;if(a>.85&&a<1.2)this.lr+=2e-5*(a-this.lr);return m;}
 // ================= [TAMBOUR VINYLE · GRAPHE] nouveau moteur A/B =================
 // Uniquement quand le fil principal a posé tam2=1. L'ancien moteur (tam2=0) reste
 // intact pour la compatibilité des essais ; l'application utilise toujours tam2.
 // Le disque A est lu et dessiné, B enregistre le séquenceur en arrière-plan.
 // La position d'écriture est indexée sur la phase du motif : l'index 0 d'un
 // disque est le début du cycle, ce qui permet au fantôme du graphe de s'y
 // superposer exactement. Aucun SLIP, aucun tlag : la tête garde son décalage.
 processTam2(ins,outs,N){
  this.latBloc();
  const O=outs[0],oL=O[0],oR=O[1]||O[0],I=ins[0],IT=ins[1],at=IT&&IT[0],bt=IT&&(IT[1]||IT[0]),P=this.v2;
  if(!P)return;
  const iL=I&&I[0],iR=I&&(I[1]||I[0]),vext=this.src===1&&!!this.ext,vin=this.src===1&&!vext&&!!iL;
  const kx=1-Math.exp(-1/(SR*.002)),kt=1-Math.exp(-1/(SR*.003)),kh=1-Math.exp(-2*Math.PI*40/SR),ke=1-Math.exp(-1/(SR*.01)),kr=1-Math.exp(-1/(SR*4)),kv=1-Math.exp(-1/(SR*.25)),w=2*Math.PI*this.f0/SR;
  const xg=(currentTime-this.xt)<(this.xoff!=null?.5:.2)?this.xv:0;
  // [TAMBOUR VINYLE · CHANGEMENT DE SONG] Au lancement annoncé (tamgo), le séquenceur écrit déjà le nouveau
  // motif. On vide le disque cible à la nouvelle longueur, ancré sur la phase courante, puis on échange avec
  // fondu : le nouveau motif est lu immédiatement au lieu d'attendre que B soit plein et que A reboucle.
  if(this.tamGoT!=null&&P.phOk&&this.tamRun2&&currentTime+N/SR>this.tamGoT){
   this.tamGoT=null;
   const NL=clamp(Math.round(this.tamGoN||P.lenDemande),128,P.max);this.tamGoN=0;
   if(P.fade)P.finEchange();
   P.lenDemande=NL;
   P._reset(P.b,NL,false);
   const ls=P.loopSec();
   P.echange(ls>0?P.phaseAt(currentTime)/ls:0);
  }
  // Phase du motif au début de ce bloc → index d'écriture dans le disque cible.
  let ph=P.phOk?P.phaseAt(currentTime):null,A=P.a,tg=P.plein(A)?P.b:A;
  let idx=ph==null?0:Math.round(ph*SR)%tg.len;if(idx<0)idx+=tg.len;
  if(A.r==null&&ph!=null)A.r=idx;
  P.capture(at,bt,N,idx,!!this.tamRun2&&ph!=null,!!A.main);
  this.tw+=N;
  // [DVS·POSITION] position cumulée du décodeur (pour le diagnostic d'ancrage).
  let xpStep=0,xpOk=false;
  if(vext){const xx=this.xoff==null?1:currentTime-(this.xhs+this.xoff);if(this.xoff!=null&&xx>=-1e-4&&xx<.5){this.pw=(this.xpos+this.xv*xx)*SR;xpStep=this.xv*SR/this.xsr;xpOk=this.xlock===1;}else{this.pw=this.xpos*SR;xpOk=false;}}
  else if(vin)xpOk=true;
  // Échange A/B : B est plein, la main est levée, la tête de A vient de repasser
  // au début de sa boucle en avançant. Le fondu de 12 ms est géré plus bas.
  {const A0=P.a,B0=P.b;if(!P.fade&&A0.r!=null&&A0.r>=A0.len&&P.plein(A0)&&P.plein(B0)&&!A0.main){const over=((A0.r%A0.len)+A0.len)%A0.len;if(over<N*2)P.echange(over/A0.len);}}
  let vspOut=0;
  for(let j=0;j<N;j++){
   let pws=0;
   if(vext){this.tc+=kx*(xg-this.tc);this.hz=this.xhz;this.lev=this.xlev;this.q=this.xq;pws=xpStep;}
   else if(vin){let l=iL[j],r=iR[j];this.hl+=kh*(l-this.hl);this.hr+=kh*(r-this.hr);l-=this.hl;r-=this.hr;
    this.el+=ke*(l*l-this.el);this.er+=ke*(r*r-this.er);this.xc+=ke*(l*r-this.xc);const e=this.el+this.er;this.ref=Math.max(e,this.ref+(e-this.ref)*kr);
    const phv=Math.atan2(l/Math.sqrt(this.el+1e-12),r/Math.sqrt(this.er+1e-12));let dd=phv-this.ph;if(dd>Math.PI)dd-=2*Math.PI;else if(dd<-Math.PI)dd+=2*Math.PI;this.ph=phv;
    const cr=Math.abs(this.xc)/Math.sqrt(this.el*this.er+1e-24),bl=Math.min(this.el,this.er)/(Math.max(this.el,this.er)+1e-24);
    this.qs+=ke*((cr<.5&&bl>.1?1:0)-this.qs);const stereo=this.qs>.5;
    const x=this.el>=this.er?l:r,a=.25*Math.sqrt(Math.max(this.el,this.er));this.ix++;if(x<-a)this.arm=1;
    if(this.arm&&this.zs<=0&&x>0){const t=this.ix-1+this.zs/(this.zs-x),per=t-this.zt;this.zt=t;this.arm=0;
     if(per>1.5){const ok=this.zp>0&&Math.abs(per-this.zp)<.2*this.zp,f=SR/per;this.zp=per;if(ok)this.mv=f<3*this.f0&&f>.05*this.f0?f/this.f0:0;}}
    if(this.ix-this.zt>SR/(.05*this.f0)){this.mv=0;this.zp=0;}this.zs=x;
    if(this.hold>0)this.hold--;
    const on=!this.hold&&e>this.ref*3e-4&&e>2e-6,v=stereo?dd/w*this.dir:this.mv,f=stereo?dd*SR/(2*Math.PI):this.mv*this.f0;
    if(on)pws=v;
    this.tc+=kt*((on?v:0)-this.tc);this.hz+=ke*((on?f:0)-this.hz);this.lev=e;this.q=on?(stereo?2:this.mv?1:0):0;
   }else{this.mot=0;this.tc=0;this.q=0;this.hz=0;this.lev=0;}
   const okVit=this.vinyleActif?(vext?xpOk:(vin&&this.q>0)):true;
   A=P.a;
   if(A.r==null||(this.vinyleActif&&!okVit)){A.gw=0;if(A.r!=null)A.avance=A.r-this.tw;this.sp=0;this.pw+=pws;oL[j]=0;oR[j]=0;continue;}
   // [VINYLE · PRISE EN MAIN A/B] la platine libre avance à sa vitesse stable, pas au timecode
   // de la platine active ; son décodeur continue de recevoir ext pour reprendre la main sans délai.
   let vits;
   if(this.vinyleActif){
    vits=this.tc;if(Math.abs(vits)>.85&&Math.abs(vits)<1.2)this.lr+=2e-5*(Math.abs(vits)-this.lr);this.vbase=vits;
    // Main sur le disque : même détection que l'ancien moteur (lent ou repos) ;
    // sans SLIP, le relâchement ne fait que rendre la main à la tête, au point exact.
    A.vlent+=(this.tc-A.vlent)*kv;if(!A.pret&&Math.abs(this.tc-1)<.06)A.pret=1;
    let mnt=A.main;
    if(!mnt){if(A.pret&&(Math.abs(this.tc-1)>.16||(Math.abs(this.tc-1)>.045&&Math.abs(this.tc-A.vlent)>.08))){mnt=1;A.repos=0;}}
    else if(Math.abs(this.tc-1)<.06){if(++A.repos>=Math.round(SR*.010)){mnt=0;A.repos=0;}}else A.repos=0;
    if(mnt!==A.main)A.main=mnt;
   }else{vits=this.vLibreTick();A.main=0;A.repos=0;}
   vspOut=vits;
   A.gw=Math.min(1,Math.abs(vits)*40);
   const L=A.len;let x=A.r,i=Math.floor(x),f=x-i,a=((i%L)+L)%L,b=a+1;if(b>=L)b=0;
   let y0=A.dL[a]+(A.dL[b]-A.dL[a])*f,y1=A.dR[a]+(A.dR[b]-A.dR[a])*f;
   if(P.fade){const F=P.fade,V=F.vieux,VL=V.len,xo=F.r,io=Math.floor(xo),fo=xo-io,ao=((io%VL)+VL)%VL;let bo=ao+1;if(bo>=VL)bo=0;
    const z0=V.dL[ao]+(V.dL[bo]-V.dL[ao])*fo,z1=V.dR[ao]+(V.dR[bo]-V.dR[ao])*fo;
    const u=F.t/F.n,wo=u*u*(3-2*u);y0=z0+(y0-z0)*wo;y1=z1+(y1-z1)*wo;
    F.r+=vits;if(++F.t>=F.n)P.finEchange();
   }
   const gw=A.gw;oL[j]=y0*gw*this.vol;oR[j]=y1*gw*this.vol;
   A.r+=vits;A.avance=A.r-this.pw;A.ancre=A.r-this.pw;this.pw+=pws;this.sp=vits*this.corr;
  }
  // Message de position à l'écran, toutes les 8 tranches (≈21 ms à 48 kHz), avec
  // les crêtes modifiées depuis le message précédent ou un instantané après échange.
  if(++this.k>=8){this.k=0;A=P.a;
   const vr=A.r==null?0:(((A.r%A.len)+A.len)%A.len)/A.len;
   this.port.postMessage({y:'st',pos:this.pos,sp:this.sp,tc:this.tc,hz:this.hz,lev:this.lev,ref:this.ref,q:this.q,t:currentTime,dq:this.dq,phc:this.phC,tam:1,tclip:0,v2:1,vl:A.len,vr,vsp:vspOut,vv:P.ver,vmain:A.main?1:0});
   if(P.snap){P.snap=0;this.port.postMessage({y:'vcr',v:P.ver,len:A.len,bps:P.bps,cols:A.cols,plein:P.plein(A)?1:0,lo:A.cLo.slice(0,A.cols),mi:A.cMi.slice(0,A.cols),hi:A.cHi.slice(0,A.cols)});P.dirty.length=0;}
   else if(P.dirty.length){const d=P.dirty.slice(),n=d.length,lo=new Float32Array(n),mi=new Float32Array(n),hi=new Float32Array(n),ix=new Int32Array(n);
    for(let q=0;q<n;q++){const c=d[q];ix[q]=c;lo[q]=A.cLo[c];mi[q]=A.cMi[c];hi[q]=A.cHi[c];}
    P.dirty.length=0;this.port.postMessage({y:'vcu',v:P.ver,idx:ix,lo,mi,hi});}
  }
 }
 process(ins,outs){if(this.tam&&this.tam2){this.processTam2(ins,outs,outs[0][0].length);return true;}this.latBloc();const O=outs[0],oL=O[0],oR=O[1]||O[0],I=ins[0],N=oL.length,L=this.L,R=this.R,n=this.n;
  // [TAMBOUR VINYLE] entrée 1 = mix TAMBOUR en direct. [DISQUE MAGIQUE] il est recopié dans une boucle d'une mesure ;
  // on n'écrit que si le mix TAMBOUR est audible et qu'aucune main ne retient le disque (la dernière mesure est gardée).
  const IT=ins[1],at=IT&&IT[0],bt=IT&&(IT[1]||IT[0]);let TW=0;
  if(this.tam){if(!this.disque)this.tInit();const D=this.disque,Lg=D.L;TW=this.tw;
   let pk=0;for(let j=0;j<N;j++){const a=at?at[j]:0,b=bt?bt[j]:0,aa=a<0?-a:a,bb=b<0?-b:b;if(aa>pk)pk=aa;if(bb>pk)pk=bb;}
   if(pk>1e-4)D.actif=1;else if(pk<2.5e-5)D.actif=0;        // hystérésis : le silence ne remplace pas la mesure
   // [DISQUE FIGÉ] après un scratch SANS SLIP, on ne réécrit plus le sillon : la tête peut boucler indéfiniment sans
   // traverser une frontière entre échantillons capturés avant et après le scratch (c'était le saut ~1 s après la reprise).
   D.ecrit=D.actif&&!D.main&&!D.gele;
   if(D.ecrit){let c=TW%Lg;if(c<0)c+=Lg;for(let j=0;j<N;j++){D.dL[c]=at?at[j]:0;D.dR[c]=bt?bt[j]:0;if(++c===Lg)c=0;}}
   D.cur=(TW+N)%Lg;this.tw=TW+N;}
  const iL=I&&I[0],iR=I&&(I[1]||I[0]),vext=this.src===1&&!!this.ext,vin=this.src===1&&!vext&&!!iL,kx=1-Math.exp(-1/(SR*(this.tam?.002:.012)));
  // [DVS] avec la position horodatée, on sait extrapoler le disque bien plus longtemps qu'avant (0,5 s au lieu de 0,2 s) :
  // un fil principal occupé (analyse, interface) ne fait plus « arrêter » le vinyle au bout de 200 ms.
  const xg=(currentTime-this.xt)<(this.xoff!=null?.5:.2)?this.xv:0;
  const ka=1-Math.exp(-1/(SR*(this.play?.12:.22))),kt=1-Math.exp(-1/(SR*.003)),kh=1-Math.exp(-2*Math.PI*40/SR),ke=1-Math.exp(-1/(SR*.01)),kr=1-Math.exp(-1/(SR*4)),kv=1-Math.exp(-1/(SR*.25)),rs=this.sr/SR,w=2*Math.PI*this.f0/SR;
  // [PLL] recalage de phase sans sauter la position : la vitesse est assouplie (±8 %). Tout est calculé UNE fois par bloc (aucun exp
  // par échantillon) ; this.phC > 0 accélère, < 0 ralentit. dq = écart de phase du bloc (en temps), 0 quand la correction est gelée.
  const dtb=N/SR,kp=1-Math.exp(-dtb/.08);let gel=1;                                  // lissage 80 ms de la correction
  if(!(this.phC>=-.1&&this.phC<=.1))this.phC=this.phC===this.phC?clamp(this.phC,-.1,.1):0;   // garde-fou : |phC| ≤ 10 %, NaN → 0
  if(this.syncOn&&this.bpm>0&&this.refBpm>0&&this.refRun&&this.n>0){
   const beat=60/this.bpm;gel=0;                                                    // durée d'un temps de la grille, en secondes du morceau
   if(this.src===1){// vinyle : corriger seulement une vitesse stable (une main sur le disque, un freinage, une aiguille levée : gel)
    this.tcs+=(this.tc-this.tcs)*(1-Math.exp(-dtb/.25));                            // vitesse vinyle lissée sur ~250 ms
    if(!(Math.abs(this.tc-this.tcs)<.03+.02*Math.abs(this.tc)&&Math.abs(this.tc)>.4))gel=1;}
   else if(!this.play)gel=1;                                                        // source interne : seulement quand la platine tourne
   const lp=this.lp;
   // boucle : sa longueur doit être un nombre entier de temps, sinon la phase saute à chaque tour (boucles courtes : gel)
   if(!gel&&lp){const lb=lp.b>lp.a?(lp.b-lp.a)/(this.sr*beat):0;if(Math.abs(lb-Math.round(lb))>.01*Math.max(1,lb))gel=1;}
   if(gel)this.phC-=this.phC*kp;
   else{const phT=(currentTime-this.refT0)*(this.refBpm/60)/this.mult;let err=(this.pos/this.sr-this.b0)/beat-phT;err-=Math.round(err);
    this.phC+=(clamp(-err*1.2,-.08,.08)-this.phC)*kp;this.dq=err;}                  // écart ramené dans [−½, +½ temps], cible ±8 %
  }
  else this.phC-=this.phC*kp;                                                       // arrêt, SYNC coupé, grille inconnue : retombée douce
  if(gel)this.dq=0;
  const pMul=1+this.phC;
  // [DVS·POSITION] position du sillon à l'instant courant (échantillons du contexte audio) et son pas par échantillon.
  // Ext : position cumulée du décodeur natif (secondes) extrapolée à l'heure du contexte avec hostTime ; sinon pws = v (décodeur interne).
  let xpStep=0,xpOk=false;
  if(vext){const xx=this.xoff==null?1:currentTime-(this.xhs+this.xoff);if(this.xoff!=null&&xx>=-1e-4&&xx<.5){this.pw=(this.xpos+this.xv*xx)*SR;xpStep=this.xv*SR/this.xsr;xpOk=this.xlock===1;}else{this.pw=this.xpos*SR;xpOk=false;}}
  else if(vin)xpOk=true;
  for(let j=0;j<N;j++){let sp,pws=0;
   // vitesse externe lissée sur ~12 ms (les valeurs arrivent toutes les 10 ms) ; plus rien depuis 200 ms : arrêt
   // (le fil principal peut être occupé 80-150 ms par une analyse de morceau : on ne coupe plus le disque pour autant)
   if(vext){this.tc+=kx*(xg-this.tc);this.hz=this.xhz;this.lev=this.xlev;this.q=this.xq;sp=this.istep(this.tc)*this.corr;pws=xpStep;}
   else if(vin){// timecode : passe-haut, niveau de chaque canal, phase, vitesse instantanée lissée ; en dessous du seuil (aiguille levée, platine arrêtée) : vitesse 0
    let l=iL[j],r=iR[j];this.hl+=kh*(l-this.hl);this.hr+=kh*(r-this.hr);l-=this.hl;r-=this.hr;
    this.el+=ke*(l*l-this.el);this.er+=ke*(r*r-this.er);this.xc+=ke*(l*r-this.xc);const e=this.el+this.er;this.ref=Math.max(e,this.ref+(e-this.ref)*kr);
    const ph=Math.atan2(l/Math.sqrt(this.el+1e-12),r/Math.sqrt(this.er+1e-12));let d=ph-this.ph;if(d>Math.PI)d-=2*Math.PI;else if(d<-Math.PI)d+=2*Math.PI;this.ph=ph;
    // vraie stéréo : canaux décorrélés (quadrature) et de niveaux voisins
    const cr=Math.abs(this.xc)/Math.sqrt(this.el*this.er+1e-24),bl=Math.min(this.el,this.er)/(Math.max(this.el,this.er)+1e-24);
    this.qs+=ke*((cr<.5&&bl>.1?1:0)-this.qs);const st=this.qs>.5;
    // mono : passages par zéro montants (hystérésis à 25 % du niveau) sur le canal le plus fort ; deux périodes voisines exigées
    const x=this.el>=this.er?l:r,a=.25*Math.sqrt(Math.max(this.el,this.er));this.ix++;if(x<-a)this.arm=1;
    if(this.arm&&this.zs<=0&&x>0){const t=this.ix-1+this.zs/(this.zs-x),per=t-this.zt;this.zt=t;this.arm=0;
     if(per>1.5){const ok=this.zp>0&&Math.abs(per-this.zp)<.2*this.zp,f=SR/per;this.zp=per;if(ok)this.mv=f<3*this.f0&&f>.05*this.f0?f/this.f0:0;}}
    if(this.ix-this.zt>SR/(.05*this.f0)){this.mv=0;this.zp=0;}this.zs=x;
    if(this.hold>0)this.hold--;
    const on=!this.hold&&e>this.ref*3e-4&&e>2e-6,v=st?d/w*this.dir:this.mv,f=st?d*SR/(2*Math.PI):this.mv*this.f0;
    if(on)pws=v;
    this.tc+=kt*((on?v:0)-this.tc);this.hz+=ke*((on?f:0)-this.hz);this.lev=e;this.q=on?(st?2:this.mv?1:0):0;sp=this.istep(this.tc)*this.corr;}
   // VINYLE sans entrée (débranchée) : la platine est à l'arrêt, sans glisser
   else if(this.src===1){this.mot=0;this.tc=0;sp=0;}
   else{this.mot+=ka*((this.play?this.rate:0)-this.mot);sp=this.mot*this.corr;}
   // [TAMBOUR VINYLE] vitesse brute du sillon (sans lissage « démarrage/arrêt instantané » des morceaux) : un ralenti à 50 %
   // reste audible, et le plateau qui s'arrête ralentit naturellement jusqu'au silence.
   if(this.tam)sp=this.tc*this.corr;
   // [VINYLE · PRISE EN MAIN A/B] source VINYLE (morceau chargé) libre : elle continue seule à sa vitesse stable.
   if(this.src===1&&!this.tam){if(this.vinyleActif)this.vbase=sp/(this.corr||1);else sp=this.vLibreTick()*this.corr;}
   // [PLL] la correction de phase multiplie la vitesse (valeur du bloc, constante sur les 128 échantillons) : la tête ne saute pas
   sp*=pMul;
    // [DISQUE MAGIQUE] la tête avance à la vitesse LISSÉE du décodeur (tc), pas au pas brut du timecode : la position
    // cumulée pw du décodeur interne est le produit d'une différence de phase échantillon par échantillon, très bruitée
    // (σ≈0,32 sur le PCM2900 réel : ±0,88 à +4×). L'intégrer telle quelle faisait sauter la lecture. tc est la même
    // information de vitesse, filtrée sur 3 ms ; on l'intègre pour déplacer la tête sans à-coups.
    if(this.tam&&this.disque){
     const D=this.disque,DL=D.L;
     if(this.dRecal){this.dRecal=0;D.r=null;D.rVieux=null;D.fondu=0;D.verrou=1;D.main=0;D.gele=0;}
     const okVit=vext?xpOk:(vin&&this.q>0);
     if(D.r==null&&okVit){D.r=TW+j;D.ancre=D.r-this.pw;D.rVieux=null;D.fondu=0;D.verrou=1;this.tc=pws;}   // amorce le lissage à la vitesse réelle
     if(D.r==null||!okVit){D.gw=0;if(D.r!=null)D.avance=D.r-this.tw;this.sp=0;this.pw+=pws;oL[j]=0;oR[j]=0;continue;}
     // main sur le disque : écart de vitesse à la référence (lent) ou au repos ; le seuil bas évite de réagir au bruit du décodeur.
     D.vlent+=(this.tc-D.vlent)*kv;
     if(!D.pret&&Math.abs(this.tc-1)<.06)D.pret=1;
     let mnt=D.main;
     if(!mnt){if(D.pret&&(Math.abs(this.tc-1)>.16||(Math.abs(this.tc-1)>.045&&Math.abs(this.tc-D.vlent)>.08))){mnt=1;D.repos=0;}}
     else if(Math.abs(this.tc-1)<.06){if(++D.repos>=Math.round(SR*.010)){mnt=0;D.repos=0;}}   // 10 ms à vitesse normale avant de relâcher la main
     else D.repos=0;
     if(mnt!==D.main){const avant=D.main;D.main=mnt;
      if(mnt){D.verrou=0;D.fondu=0;D.rVieux=null;D.gele=1;}   // la main gèle la capture : le disque garde le sillon d'avant le scratch
      else if(avant){
       // [SLIP] la main libère : on revient au temps du séquenceur (direct), avec un fondu de 12 ms entre l'ancienne et la nouvelle tête.
        if(this.slip){D.rVieux=D.r;D.r=TW+j;D.fondu0=Math.max(1,Math.round(SR*.012));D.fondu=D.fondu0;D.verrou=0;D.gele=0;}
       else D.verrou=1;
      }
     }
     let x=D.r,i=Math.floor(x),f=x-i,a=i%DL;if(a<0)a+=DL;let b=a+1;if(b>=DL)b=0;
     let y0=D.dL[a]+(D.dL[b]-D.dL[a])*f,y1=D.dR[a]+(D.dR[b]-D.dR[a])*f;
     if(D.fondu>0){
      let u=D.fondu/D.fondu0;const wo=u*u*(3-2*u),x2=D.rVieux,iv=Math.floor(x2),fv=x2-iv,av=iv%DL;let bv=av+1;if(bv>=DL)bv=0;
      const z0=D.dL[av]+(D.dL[bv]-D.dL[av])*fv,z1=D.dR[av]+(D.dR[bv]-D.dR[av])*fv;
      y0=y0*(1-wo)+z0*wo;y1=y1*(1-wo)+z1*wo;
      D.rVieux+=this.tc;if(--D.fondu<=0){D.fondu=0;D.rVieux=null;D.verrou=1;}
     }
     const gw=Math.min(1,Math.abs(this.tc)*40);D.gw=gw;y0*=gw;y1*=gw;
     this.pw+=pws;D.r+=this.tc;D.avance=D.r-this.tw;D.ancre=D.r-this.pw;
     // champs de compatibilité (statut/anciens tests) : trp est la tête relative au même repère que l'ancien anneau.
     this.trp=D.r-this.tlag;this.tclip=0;this.sp=sp;
     oL[j]=y0*this.vol;oR[j]=y1*this.vol;
     continue;
    }
    let y0=0,y1=0;
    if(L&&n>3){let p=this.pos;
     // boucle : la tête revient au début (en avant) ou à la fin (en arrière)
     const lp=this.lp;if(lp){const lb=Math.min(lp.b,n-2),len=lb-lp.a;if(len>2){if(sp>0&&p>=lb)p-=len*Math.ceil((p-lb+1e-9)/len);else if(sp<0&&p<lp.a&&p>lp.a-len)p+=len;}}
     if(p<0)p=0;if(p>n-2){p=n-2;if(!vin&&this.play&&!this.end){this.end=1;this.play=0;this.port.postMessage({y:'end'});}}
     // [TIME STRETCH] deux grains Hann entrelacés, lus à vitesse 1 : la vitesse du transport change, pas la hauteur
     if(this.stretch&&!vin&&this.play&&sp>.02){const G=this.gN,g0=this.g0,g1=this.g1,tp=6.283185307179586;
      let c0=g0.c,r0=g0.r,c1=g1.c,r1=g1.r;
      if(c0>=G){c0=0;r0=this.gAlign(L,p,r1,lp,n);}
      if(c1>=G){c1=0;r1=this.gAlign(L,p,r0,lp,n);}
      const w0=.5-.5*Math.cos(tp*c0/G),w1=.5-.5*Math.cos(tp*c1/G);
      y0=(this.gRead(L,r0,lp,n)*w0+this.gRead(L,r1,lp,n)*w1)*this.vol;
      y1=(this.gRead(R,r0,lp,n)*w0+this.gRead(R,r1,lp,n)*w1)*this.vol;
      g0.c=c0+1;g0.r=r0+1;g1.c=c1+1;g1.r=r1+1;
      this.pos=p+sp*rs;oL[j]=y0;oR[j]=y1;this.sp=sp;continue;}
     const i=p|0,f=p-i,g=Math.min(1,Math.abs(sp)*40);
     if(g>0){const a0=i>0?i-1:0,a2=i+1<n?i+1:i,a3=i+2<n?i+2:a2;
      let xm=L[a0],x0=L[i],x1=L[a2],x2=L[a3],c=(x1-xm)*.5,v=x0-x1,ww=c+v,a=ww+v+(x2-x0)*.5,b=ww+a;y0=(((a*f-b)*f+c)*f+x0)*g;
      xm=R[a0];x0=R[i];x1=R[a2];x2=R[a3];c=(x1-xm)*.5;v=x0-x1;ww=c+v;a=ww+v+(x2-x0)*.5;b=ww+a;y1=(((a*f-b)*f+c)*f+x0)*g;}
     this.pos=p+sp*rs;}
    oL[j]=y0*this.vol;oR[j]=y1*this.vol;this.sp=sp;}
   // [RESTAURATION VINYLE] post-traitement du bloc lu par la source VINYLE (jamais TAMBOUR VINYLE ni les fichiers internes).
   // Les seuils de dynamique sont exprimés au niveau du morceau : on les rend indépendants du volume de la platine.
   if(this.vf){
    if(this._vsrc!==this.src){this._vsrc=this.src;this.vf.reset();}
    if(this.src===1&&!this.tam){
     const vg=this.vol,iv=vg>1e-3?1/vg:1;
     if(iv!==1)for(let i=0;i<N;i++){oL[i]*=iv;oR[i]*=iv;}
     this.vf.process(oL,oR,N);
     if(iv!==1)for(let i=0;i<N;i++){oL[i]*=vg;oR[i]*=vg;}
    }
   }
   if(this.tam&&this.disque&&this.disque.r!=null){const D=this.disque;D.ancre=D.r-this.pw;D.avance=D.r-this.tw;this.trp=D.r-this.tlag;
    if(D.gele&&!D.main&&Math.abs(D.avance)<=2)D.gele=0;}   // revenu pile au direct : on regrave le direct
   if(++this.k>=8){this.k=0;this.port.postMessage({y:'st',pos:this.pos,sp:this.sp,tc:this.tc,hz:this.hz,lev:this.lev,ref:this.ref,q:this.q,t:currentTime,dq:this.dq,phc:this.phC,tam:this.tam,tclip:this.tclip?1:0,gele:this.tam&&this.disque?this.disque.gele:0,toff:this.tam?this.trp-(this.tw-1-this.tlag):0});}
  return true;}}
registerProcessor('tb-deck',TBDeck);

// ============ [BOUCLES] ENREGISTREUR : copie la sortie de TAMBOUR à partir d'un instant précis (t0, horloge audio), sur n échantillons ============
class TBRec extends AudioWorkletProcessor{
 constructor(){super();this.on=0;this.f0=0;this.n=0;this.i=0;this.L=null;this.R=null;
  this.port.onmessage=(e)=>{const m=e.data;if(m.y==='go'){this.f0=Math.round(m.t0*SR);this.n=m.n|0;this.L=new Float32Array(this.n);this.R=new Float32Array(this.n);this.i=0;this.on=1;}
   else if(m.y==='end'&&this.on){this.on=0;const L=this.L.slice(0,this.i),R=this.R.slice(0,this.i);this.port.postMessage({y:'done',L,R},[L.buffer,R.buffer]);this.L=this.R=null;}
   else if(m.y==='stop'){this.on=0;this.L=this.R=null;}};}
 process(ins){if(this.on){const I=ins[0],a=I&&I[0],b=I&&(I[1]||I[0]),N=a?a.length:128;
   for(let j=0;j<N&&this.i<this.n;j++){if(currentFrame+j<this.f0)continue;this.L[this.i]=a?a[j]:0;this.R[this.i]=b?b[j]:0;this.i++;}
   if(this.i>=this.n){this.on=0;this.port.postMessage({y:'done',L:this.L,R:this.R},[this.L.buffer,this.R.buffer]);this.L=this.R=null;}}
  return true;}}
registerProcessor('tb-rec',TBRec);

// ============ [DÉVELOPPEUR] SONDE : charge du fil audio et paquets en retard (outil de mesure, ne touche pas au son) ============
// Le fil audio calcule les blocs de 128 échantillons par paquets (un paquet = un tampon de la sortie). La sonde note l'heure de
// chaque bloc : écart court = même paquet, écart long = paquet suivant. Charge d'un paquet = temps passé à le calculer / durée
// qu'il représente (au-delà de 100 %, le son arrive en retard : craquement probable). Écart entre deux paquets plus de deux fois
// leur durée : le fil audio a été réveillé en retard. Bilan envoyé à la page une fois par seconde.
class TBSonde extends AudioWorkletProcessor{
 constructor(){super();const P=typeof performance!=='undefined'&&performance&&typeof performance.now==='function';this.hr=P?1:0;
  this.clk=P?()=>performance.now():()=>Date.now();this.prev=-1;this.b0=0;this.q=0;this.t1=0;this.z();}
 z(){this.n=0;this.nl=0;this.qs=0;this.ls=0;this.lm=0;this.l90=0;this.l100=0;this.gp=0;this.gm=0;}
 process(){const t=this.clk(),Q=128000/sampleRate;
  if(this.prev<0){this.prev=t;this.b0=t;this.q=1;this.t1=t;return true;}
  if(t-this.prev>Q*.5){const q=this.q,bud=q*Q,g=(t-this.b0)/bud;this.n++;this.qs+=q;
   if(q>1){const l=(this.prev-this.b0)*q/(q-1)/bud;this.nl++;this.ls+=l;if(l>this.lm)this.lm=l;if(l>.9)this.l90++;if(l>1)this.l100++;}
   if(g>this.gm)this.gm=g;if(g>2)this.gp++;this.b0=t;this.q=1;}
  else this.q++;
  this.prev=t;
  if(t-this.t1>=1000){this.port.postMessage({y:'st',hr:this.hr,n:this.n,q:this.n?this.qs/this.n:0,l:this.nl?this.ls/this.nl:-1,lm:this.lm,l90:this.l90,l100:this.l100,gp:this.gp,gm:this.gm,dt:t-this.t1});this.t1=t;this.z();}
  return true;}}
registerProcessor('tb-sonde',TBSonde);
}
TB_AUDIO_WORKLET(MODS);
if (typeof self !== 'undefined') self.TB_AUDIO_WORKLET = TB_AUDIO_WORKLET;
})();
