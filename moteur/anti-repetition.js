/* TAMBOUR·5 — anti-répétition des sons tirés au hasard (E1, E2).
 * Empreinte analytique 6D calculée depuis les paramètres (jamais dans le DSP),
 * distance euclidienne pondérée par famille et anneau de 24 empreintes par
 * contexte piste/famille. La sélection des candidats est faite par TB_SOUND.
 */
const TB_REPETITION = (() => {
  'use strict';
  const DIMENSIONS = ['centre', 'brillance', 'attaque', 'duree', 'tonalite', 'grain'];
  const POIDS = {
    defaut: [1, 1, 1, 1, 1, 1],
    drum: [1, 1, 1, 1.1, 1.2, 1.1],
    voix: [1, 1, 1.1, 1, 1.2, 1.1],
    animal: [1, 1, 1, 1, 1.1, 1.2],
    nappe: [1.1, 1, 1, 1, 1, 1.1],
    fm: [1, 1, 1, 1, 1.1, 1.1],
    acid: [1.1, 1, 1, 1, 1.2, 1.1],
    bassline: [1.1, 1, 1, 1, 1.2, 1.1],
    acoustique: [1, 1.2, 1.1, 1, 1.1, 1],
    tts: [1, 1.2, 1, 1, 1.2, 1.1],
    sample: [1, 1, 1, 1, .8, 1]
  };
  const TAILLE = 24, MAX_ESSAIS = 8, MAX_CONTEXTES = 64;
  let seuil = .003;
  const anneaux = new Map();

  const fin = (x) => { x = +x; return Number.isFinite(x) ? x : 0; };
  const c = (x, a, b) => { const t = (fin(x) - a) / (b - a); return t < 0 ? 0 : t > 1 ? 1 : t; };
  const l = (x, a, b) => { x = +x; if (!(x > 0)) return 0; const t = Math.log(x / a) / Math.log(b / a); return t < 0 ? 0 : t > 1 ? 1 : t; };
  const v = (q, k, d) => (q[k] == null ? d : fin(q[k]));
  const cl = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
  const cle = (contexte, famille) => String(contexte) + ':' + famille;
  function hashTexte(s) {
    let h = 2166136261;
    s = String(s || '');
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    h ^= h >>> 16; h = Math.imul(h, 0x7feb352d); h ^= h >>> 15; h = Math.imul(h, 0x846ca68b); h ^= h >>> 16;
    return (h >>> 0) / 4294967295;
  }

  function empreinte(famille, kv) {
    const q = (kv && kv.p) || {};
    const root = (kv && kv.root != null ? kv.root : 60) + v(q, 'tune', 0);
    const tone = c(root, 0, 127);
    const cut = l(v(q, 'cut', 18000), 20, 20000);
    const atk = 1 - l(v(q, 'atk', .005) + .001, .001, 4.001);
    const dur = l(v(q, 'dec', .3) + v(q, 'rel', .3) + .001, .001, 16);
    switch (famille) {
      case 'drum': {
        const tune = c(v(q, 'tune', .5), 0, 1), dec = c(v(q, 'decay', .4), 0, 1);
        const p1 = c(v(q, 'p1', .5), 0, 1), pcurve = c(v(q, 'pcurve', .5), 0, 1);
        const click = c(v(q, 'click', 0), 0, 1), punch = c(v(q, 'punch', 0), 0, 1), sat = c(v(q, 'sat', 0), 0, 1);
        const noise = c(v(q, 'noise', 0), 0, 1), ndec = c(v(q, 'ndec', .3), 0, 1);
        const crush = c(v(q, 'crush', 0), 0, 1), vari = c(v(q, 'var', 0), 0, 1), cutoff = c(v(q, 'cutoff', 1), 0, 1);
        return [
          cl(.7 * tune + .2 * p1 + .1 * pcurve),
          cl(.4 * cutoff + .3 * p1 + .15 * noise + .15 * click),
          cl(.45 * click + .25 * punch + .15 * (1 - pcurve) + .15 * sat),
          cl(.65 * dec + .2 * ndec + .15 * noise),
          cl(1 - .75 * noise - .25 * click - .15 * crush + .15 * p1),
          cl(.3 * vari + .25 * crush + .2 * noise + .15 * cutoff + .1 * sat)
        ];
      }
      case 'voix': {
        const reso = c(v(q, 'reso', .5), 0, 1), breath = c(v(q, 'breath', .1), 0, 1), buzz = c(v(q, 'buzz', .5), 0, 1);
        const rand = c(v(q, 'rand', .2), 0, 1), artic = c(v(q, 'artic', .7), 0, 1), cons = c(v(q, 'cons', .5), 0, 1), talk = c(v(q, 'talk', 0), 0, 1);
        return [
          cl(.45 * cut + .2 * tone + .2 * (1 - breath) + .15 * reso),
          cl(.4 * cut + .25 * reso + .2 * artic + .15 * buzz),
          cl(.55 * atk + .2 * artic + .15 * cons + .1 * (1 - breath)),
          cl(.75 * dur + .25 * talk),
          cl(.35 + .3 * (1 - breath) + .2 * (1 - rand) + .15 * buzz),
          cl(.35 * rand + .25 * breath + .2 * reso + .2 * talk)
        ];
      }
      case 'animal': {
        const mode = c(v(q, 'mode', 0), 0, 4), press = c(v(q, 'press', .7), 0, 1), chaos = c(v(q, 'chaos', .1), 0, 1);
        const size = c(v(q, 'size', 0), -48, 48), rate = l(v(q, 'rate', 4), .01, 80), temp = c(v(q, 'temp', 22), 0, 45);
        const air = c(v(q, 'air', .2), 0, 1), rough = c(v(q, 'rough', .1), 0, 1), click = c(v(q, 'click', 1), 0, 1);
        const drift = c(v(q, 'drift', .3), 0, 1), dopplr = c(v(q, 'dopplr', .3), 0, 1), detune = c(v(q, 'detune', .1), 0, 1), fm = c(v(q, 'fm', 20), 0, 100);
        return [
          cl(.4 * cut + .2 * tone + .2 * size + .1 * mode + .1 * rate),
          cl(.35 * cut + .2 * click + .2 * air + .15 * rough + .1 * fm),
          cl(.45 * atk + .25 * press + .15 * chaos + .15 * click),
          cl(.55 * dur + .2 * rate + .15 * temp + .1 * press),
          cl(.4 + .25 * (1 - air) + .2 * (1 - chaos) + .15 * mode),
          cl(.3 * rough + .2 * drift + .2 * dopplr + .15 * chaos + .15 * detune)
        ];
      }
      case 'nappe': {
        const eng = c(v(q, 'eng', 0), 0, 3), spread = c(v(q, 'spread', 0), 0, 1);
        const det = c(v(q, 'det', 16), 0, 60), width = c(v(q, 'width', .85), 0, 1), sub = c(v(q, 'sub', 0), 0, 1);
        const tex = c(v(q, 'tex', .4), 0, 1), evo = c(v(q, 'evo', .3), 0, 1), fbreath = c(v(q, 'fbreath', .25), 0, 1), chorus = c(v(q, 'chorus', .3), 0, 1);
        return [
          cl(.5 * cut + .2 * tone + .15 * eng + .15 * spread),
          cl(.4 * cut + .2 * tex + .2 * (1 - sub) + .1 * width + .1 * res(q)),
          cl(.65 * atk + .2 * spread + .15 * chorus),
          cl(.65 * dur + .2 * evo + .15 * cl(v(q, 'rel', .5) / 8)),
          cl(.65 - .25 * tex + .2 * eng - .15 * fbreath),
          cl(.25 * det + .2 * evo + .2 * chorus + .2 * tex + .15 * fbreath)
        ];
      }
      case 'fm': {
        const alg = c(v(q, 'alg', 0), 0, 7), bright = c(v(q, 'bright', 1), .4, 1.8), ks = c(v(q, 'ks', .3), 0, 1);
        const ops = Array.isArray(q.ops) ? q.ops : [];
        let lvl = 0, od = 0, ratioMoy = 0, ratioMax = 0, harm = 0, fb = 0, det = 0, wave = 0, opAtk = 0;
        for (const o of ops) {
          const fix = v(o, 'fix', 0), rr = Math.max(.25, v(o, 'ratio', 1));
          const rn = fix ? l(v(o, 'fhz', 440), 20, 8000) : l(rr, .25, 16);
          ratioMoy += rn; ratioMax = Math.max(ratioMax, rn);
          if (fix) harm += .5; else if (Math.abs(rr - Math.round(rr)) < .08) harm += 1;
          lvl += c(v(o, 'lvl', .8), 0, 1); fb += c(v(o, 'fb', 0), 0, 1);
          det += c(Math.abs(v(o, 'det', 0)), 0, 25); wave += c(v(o, 'wave', 0), 0, 4);
          opAtk += l(v(o, 'a', .002) + .001, .001, 8.001);
          od = Math.max(od, l(v(o, 'd', .5) + v(o, 'r', .3) + .001, .001, 16));
        }
        const no = ops.length || 1;
        lvl /= no; ratioMoy /= no; harm /= no; fb /= no; det /= no; wave /= no; opAtk /= no;
        return [
          cl(.3 * cut + .12 * tone + .1 * alg + .2 * ratioMoy + .18 * ratioMax + .1 * lvl),
          cl(.25 * cut + .18 * bright + .12 * ks + .15 * lvl + .15 * ratioMoy + .15 * (1 - fb)),
          cl(.4 * atk + .15 * ks + .15 * bright + .2 * (1 - opAtk) + .1 * lvl),
          cl(.4 * dur + .35 * od + .15 * c(v(q, 'lfoDepth', 0), 0, 1) + .1 * (1 - opAtk)),
          cl(.3 * harm + .2 * (1 - fb) + .2 * bright + .15 * ks + .15 * (1 - ratioMoy)),
          cl(.2 * fb + .2 * det + .2 * ratioMax + .15 * wave + .15 * c(v(q, 'lfoDepth', 0), 0, 1) + .1 * c(v(q, 'res', 0), 0, 1))
        ];
      }
      case 'acid':
      case 'bassline': {
        const acut = c(v(q, 'acut', .4), 0, 1), ares = c(v(q, 'ares', .6), 0, 1), envm = c(v(q, 'envm', .5), 0, 1), adec = c(v(q, 'adec', .38), 0, 1);
        const acc = c(v(q, 'acc', .5), 0, 1), dist = c(v(q, 'dist', .18), 0, 1), glide = c(v(q, 'glide', .06), 0, .3), wave = c(v(q, 'wave', 0), 0, 1);
        return [
          cl(.55 * acut + .2 * ares + .15 * envm + .1 * tone),
          cl(.5 * acut + .2 * ares + .15 * envm + .15 * adec),
          cl(.4 * atk + .25 * acc + .2 * (1 - adec) + .15 * wave),
          cl(.55 * dur + .25 * adec + .2 * envm),
          cl(.75 - .5 * dist + .15 * wave - .1 * ares),
          cl(.35 * dist + .25 * c(v(q, 'lfoDepth', 0), 0, 1) + .15 * glide + .15 * wave + .1 * ares)
        ];
      }
      case 'acoustique': {
        const inst = c(v(q, 'inst', 0), 0, 10), bright = c(v(q, 'bright', .5), 0, 1), weight = c(v(q, 'weight', .5), 0, 1), noise = c(v(q, 'noise', .4), 0, 1);
        const artic = c(v(q, 'artic', .5), 0, 1), det = c(v(q, 'det', .35), 0, 1), dyn = c(v(q, 'dyn', .5), 0, 1);
        return [
          cl(.4 * cut + .2 * tone + .2 * inst + .2 * weight),
          cl(.5 * bright + .25 * cut + .15 * noise + .1 * artic),
          cl(.5 * atk + .25 * artic + .15 * noise + .1 * (1 - dyn)),
          cl(.65 * dur + .2 * dyn + .15 * weight),
          cl(.65 + .2 * inst - .25 * noise),
          cl(.3 * det + .25 * noise + .2 * artic + .15 * dyn + .1 * cut)
        ];
      }
      case 'tts': {
        const buzz = c(v(q, 'buzz', .8), 0, 1), breath = c(v(q, 'breath', .15), 0, 1), fq = c(v(q, 'formant_q', .6), 0, 1);
        const decay = c(v(q, 'decay', .4), 0, 1), cons = c(v(q, 'cons', .6), 0, 1), dist = c(v(q, 'dist', .15), 0, 1), vshift = c(v(q, 'vshift', 0), -1, 1), pros = c(v(q, 'pros', .55), 0, 1);
        return [
          cl(.3 * cut + .25 * vshift + .2 * fq + .15 * tone + .1 * buzz),
          cl(.35 * cut + .25 * cons + .2 * breath + .2 * dist),
          cl(.4 * atk + .25 * pros + .2 * cons + .15 * decay),
          cl(.5 * dur + .25 * decay + .25 * pros),
          cl(.35 + .35 * (1 - breath) + .15 * buzz - .25 * dist),
          cl(.3 * dist + .25 * fq + .2 * cons + .15 * pros + .1 * buzz)
        ];
      }
      case 'sample': {
        const start = c(v(q, 'start', 0), 0, 1), end = c(v(q, 'end', 1), 0, 1), mode = c(v(q, 'mode', 0), 0, 3), rev = c(v(q, 'rev', 0), 0, 1);
        const res = c(v(q, 'res', 0), 0, 1), len = end - start;
        let source = 0;
        try {
          if (typeof SMP !== 'undefined' && SMP && SMP.names) {
            const noms = SMP.names(q.bank);
            if (noms.length) source = hashTexte(String(q.bank || '') + '|' + noms[Math.max(0, Math.min(noms.length - 1, q.smp | 0))]);
          }
        } catch (e) { source = 0; }
        if (!source) source = c(v(q, 'smp', 0), 0, 999);
        return [
          cl(.25 * start + .15 * end + .18 * cut + .12 * res + .3 * source),
          cl(.3 * cut + .15 * res + .15 * mode + .1 * rev + .15 * atk + .15 * source),
          cl(.6 * atk + .2 * (1 - start) + .1 * rev + .1 * mode),
          cl(.45 * dur + .25 * len + .15 * mode + .15 * rev),
          cl(.45 + .15 * cut - .2 * rev - .1 * start + .2 * source),
          cl(.25 * res + .2 * mode + .15 * rev + .15 * c(v(q, 'tune', 0), -48, 48) + .15 * start + .1 * source)
        ];
      }
      default: {
        const bright = c(v(q, 'bright', 0), 0, 2), noise = c(v(q, 'noise', 0), 0, 1), det = c(v(q, 'detune', 0), -25, 25);
        return [
          cl(.5 * cut + .25 * tone + .15 * c(v(q, 'eng', 0), 0, 3) + .1 * bright),
          cl(.4 * cut + .25 * bright + .2 * c(v(q, 'res', 0), 0, 1) + .15 * noise),
          cl(.6 * atk + .2 * c(v(q, 'punch', 0), 0, 1) + .2 * c(v(q, 'artic', 0), 0, 1)),
          cl(.7 * dur + .3 * c(v(q, 'dec', .3), 0, 8)),
          cl(.6),
          cl(.25 * c(v(q, 'uniDet', 0), 0, 60) + .25 * c(v(q, 'dist', 0), 0, 1) + .25 * c(det, -25, 25) + .25 * noise)
        ];
      }
    }
  }
  function res(q) { return c(v(q, 'res', 0), 0, 1); }

  function distanceEntre(famille, a, b) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== 6 || b.length !== 6) return Infinity;
    const poids = POIDS[famille] || POIDS.defaut;
    let s = 0;
    for (let i = 0; i < 6; i++) { const d = fin(a[i]) - fin(b[i]); s += poids[i] * d * d; }
    return Math.sqrt(s);
  }
  function distance(famille, contexte, fp) {
    const a = anneaux.get(cle(contexte, famille));
    if (!a || !a.length) return Infinity;
    let m = Infinity;
    for (const x of a) { const d = distanceEntre(famille, fp, x); if (d < m) m = d; }
    return m;
  }
  function retenir(famille, contexte, fp) {
    if (!Array.isArray(fp) || fp.length !== 6) return false;
    const k = cle(contexte, famille);
    let a = anneaux.get(k);
    if (!a) {
      if (anneaux.size >= MAX_CONTEXTES) anneaux.delete(anneaux.keys().next().value);
      a = []; anneaux.set(k, a);
    }
    a.push(fp.map(cl));
    while (a.length > TAILLE) a.shift();
    return true;
  }
  function anneau(famille, contexte) {
    const a = anneaux.get(cle(contexte, famille));
    return a ? a.map((x) => x.slice()) : [];
  }
  function vider() { anneaux.clear(); }
  function exporter() {
    const contextes = {};
    for (const [k, a] of anneaux) contextes[k] = a.map((x) => x.slice());
    return { v: 1, contextes };
  }
  function importer(x) {
    anneaux.clear();
    if (!x || typeof x !== 'object' || !x.contextes) return false;
    let n = 0;
    for (const k of Object.keys(x.contextes)) {
      if (n++ >= MAX_CONTEXTES) break;
      const a = x.contextes[k];
      if (!Array.isArray(a)) continue;
      const ring = [];
      for (const fp of a.slice(-TAILLE)) {
        if (!Array.isArray(fp) || fp.length !== 6 || !fp.every((v) => Number.isFinite(+v))) continue;
        ring.push(fp.map((v) => cl(+v)));
      }
      if (ring.length) anneaux.set(String(k), ring);
    }
    return true;
  }

  return {
    DIMENSIONS, POIDS, TAILLE, MAX_ESSAIS, get seuil() { return seuil; },
    definirSeuil(x) { const n = +x; if (Number.isFinite(n) && n >= 0 && n <= 2) seuil = n; return seuil; },
    empreinte, distanceEntre, distance, retenir,
    anneau, vider, exporter, importer, nbContextes: () => anneaux.size
  };
})();
if (typeof globalThis !== 'undefined') globalThis.TB_REPETITION = TB_REPETITION;
if (typeof module !== 'undefined' && module.exports) module.exports = TB_REPETITION;
