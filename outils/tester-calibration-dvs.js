#!/usr/bin/env node
'use strict';
/**
 * TAMBOUR BATTERIE — tests du graphe de calibration DVS (interface/dvs-calibration.js).
 * Sans DOM ni iPad : statistiques de la fenêtre, verdict de dérive et tracé Canvas avec un contexte factice.
 */
const path = require('path');
const DVSCAL = require(path.join(__dirname, '..', 'interface', 'dvs-calibration.js'));
let echecs = 0, total = 0;
function verif(nom, ok, valeur) { total++; if (!ok) echecs++; console.log((ok ? 'OK    ' : 'ÉCHEC ') + nom + (valeur != null ? ' = ' + valeur : '')); }
function points(n, tc, hz, extra) {
  const out = [];
  for (let i = 0; i < n; i++) out.push(Object.assign({ t: i * 120, hz, tc, q: 2 }, extra || {}));
  return out;
}
function fauxContexte() {
  const ctx = { textes: [], trace: 0 };
  for (const f of ['save', 'restore', 'setTransform', 'clearRect', 'fillRect', 'strokeRect', 'beginPath', 'moveTo', 'lineTo', 'stroke', 'setLineDash', 'arc', 'fill']) ctx[f] = () => { if (f === 'stroke' || f === 'fill') ctx.trace++; };
  ctx.fillText = (t) => { ctx.textes.push(String(t)); };
  return ctx;
}
function dessine(pts, opt) { const ctx = fauxContexte(); const cv = { width: 1024, height: 460, getContext: () => ctx }; DVSCAL.draw(cv, pts, Object.assign({ f0: 1000, q: 2, ch: 2 }, opt || {})); return ctx; }

// 1. porteuse nominale
verif('nomHz(1000) = 1000', DVSCAL.nomHz(1000) === 1000);
verif('nomHz(1021,23) = 1000', DVSCAL.nomHz(1021.23) === 1000);
verif('nomHz(2000) = 2000', DVSCAL.nomHz(2000) === 2000);

// 2. avant calage : porteuse réelle 1021,23 Hz lue avec f0 = 1000 → tc = 1,02123
{
  const st = DVSCAL.stats(points(120, 1.02123, 1021.23));
  const vd = DVSCAL.verdict(st);
  verif('avant calage : vitesse moyenne = 1,02123×', Math.abs(st.mean - 1.02123) < 1e-9, st.mean);
  verif('avant calage : dérive = +21,23 ms/s', Math.abs(st.driftMsS - 21.23) < 1e-6, st.driftMsS.toFixed(3));
  verif('avant calage : verdict NON CALÉ / RATTRAPE', vd.code === 'derive' && /RATTRAPE LA SÉQUENCE/.test(vd.label), vd.label);
  const ctx = dessine(points(120, 1.02123, 1021.23));
  verif('graphe avant calage : titre et verdict tracés', ctx.textes.some((t) => /COURBE DE CALIBRATION/.test(t)) && ctx.textes.some((t) => /NON CALÉ/.test(t)) && ctx.textes.some((t) => /RATTRAPE LA SÉQUENCE/.test(t)));
  verif('graphe : la courbe est bien tracée', ctx.trace >= 12, ctx.trace);
}

// 3. après calage f0 = 1021,23 : le décodeur renvoie tc = 1,000 et la courbe corrigée rejoint la cible
{
  const st = DVSCAL.stats(points(120, 1.0, 1021.23));
  const vd = DVSCAL.verdict(st);
  verif('après calage : vitesse moyenne = 1,000×', Math.abs(st.mean - 1) < 1e-12, st.mean);
  verif('après calage : verdict CALÉ', vd.code === 'cale' && /CALÉ/.test(vd.label), vd.label);
  const ctx = dessine(points(120, 1.0, 1021.23), { f0: 1021.23 });
  verif('graphe après calage : cible / mesurée / corrigée + f0 calé', ctx.textes.some((t) => /CIBLE 1,000/.test(t)) && ctx.textes.some((t) => /MESURÉE Hz\/1000/.test(t)) && ctx.textes.some((t) => /CORRIGÉE Hz\/f0/.test(t)) && ctx.textes.some((t) => /f0 1021,23 Hz/.test(t)) && ctx.textes.some((t) => /CALAGE APPLIQUÉ/.test(t)));
}

// 4. la fenêtre de statistiques est glissante : 20 vieux points à 1,20× ne contaminent pas les 80 derniers points à 1,000×
{
  const pts = points(20, 1.2, 1020).concat(points(80, 1.0, 1021.23).map((p, i) => Object.assign(p, { t: (i + 20) * 120 })));
  const st = DVSCAL.stats(pts);
  verif('fenêtre glissante : les 20 vieux points sont exclus', st.n === 80 && Math.abs(st.mean - 1) < 1e-12, st.n + ' pts · ' + st.mean);
  const ctx = dessine(pts);
  verif('graphe : le verdict reste CALÉ malgré les anciens points', ctx.textes.some((t) => /^CALÉ/.test(t)));
  verif('graphe : la courbe mesurée garde la porteuse (Hz/1000)', Math.abs(st.meanHz - 1021.23) < 1e-9, st.meanHz);
}

// 5. mono, silence, valeurs aberrantes : rien n’est compté comme une mesure stéréo valide
{
  verif('q = 1 (mono) rejeté', DVSCAL.valide({ q: 1, hz: 1020, tc: 1.02 }) === false);
  verif('q = 0 (silence) rejeté', DVSCAL.valide({ q: 0, hz: 0, tc: 0 }) === false);
  verif('vitesse hors plage rejetée', DVSCAL.valide({ q: 2, hz: 1020, tc: 2.5 }) === false);
  verif('stats sans point valide = null', DVSCAL.stats(points(10, 1.0, 1020, { q: 1 })) === null && DVSCAL.stats([]) === null);
  const c = fauxContexte(); const cv = { width: 1024, height: 460, getContext: () => c };
  DVSCAL.draw(cv, [], { f0: 1000, q: 0, ch: 2 });
  verif('graphe vide : message d’attente', c.textes.some((t) => /EN ATTENTE D’UN TIMECODE STÉRÉO/.test(t)));
  const c1 = fauxContexte(); DVSCAL.draw({ width: 1024, height: 460, getContext: () => c1 }, points(20, 1.0, 1020, { q: 1 }), { f0: 1000, q: 1, ch: 1 });
  verif('graphe mono : signale q=1 et l’impossibilité du sens', c1.textes.some((t) => /q = 1/.test(t)) && c1.textes.some((t) => /SENS IMPOSSIBLE/.test(t)));
}

// 6. dérive moyenne : signe et seuils
{
  const a = DVSCAL.stats(points(80, 0.996, 996)), b = DVSCAL.stats(points(80, 1.0003, 1021.5));
  verif('dérive négative : −4 ms/s est signalée NON CALÉ (signe −)', Math.abs(a.driftMsS + 4) < 1e-9 && DVSCAL.verdict(a).code === 'derive' && /DÉRIVE −4,00 ms\/s/.test(DVSCAL.verdict(a).label), DVSCAL.verdict(a).label);
  verif('dérive +0,3 ms/s : verdict CALÉ', b !== null && DVSCAL.verdict(b).code === 'cale', DVSCAL.verdict(b).label);
}

console.log((echecs ? '✗ ' : '✓ ') + total + ' vérifications, ' + echecs + ' échec(s)');
process.exitCode = echecs ? 1 : 0;
