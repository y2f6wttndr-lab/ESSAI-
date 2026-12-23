/* TAMBOUR BATTERIE — [DVS · GRAPHE DE CALIBRATION DE LA PORTEUSE]
 *
 * Outil de mesure et de visualisation pour le timecode vinyle (et non une correction RIAA de numérisation).
 * Il trace, sur les derniers points valides reçus du décodeur tb-deck :
 *   - la courbe MESURÉE : fréquence de la porteuse / porteuse nominale (Hz/1000 ou Hz/2000) ;
 *   - la courbe CORRIGÉE : vitesse tc effectivement appliquée après calage f0 ;
 *   - la CIBLE : vitesse 1,000×.
 * Le verdict chiffre la dérive moyenne résiduelle en ms/s : c'est elle qui fait que le vinyle « rattrape »
 * la séquence après un scratch sans SLIP. Le calage f0 (bouton CALIBRER) mesure la porteuse moyenne et
 * ramène tc sur 1,000× ; le graphe montre la courbe corrigée qui rejoint la cible.
 *
 * Aucun traitement temps réel ici : calculs et affichage seulement. Le DSP reste dans l'AudioWorklet.
 */
const DVSCAL = (() => {
  'use strict';
  const MAXPTS = 300, WINDOW = 80, W = 512, H = 230;
  const fmt = (x, d) => Number(x).toFixed(d).replace('.', ',');
  const nomHz = (f0) => (Math.abs(f0 - 2000) < Math.abs(f0 - 1000) ? 2000 : 1000);

  function valide(p) {
    return !!(p && p.q === 2 && Number.isFinite(p.hz) && Number.isFinite(p.tc) && p.tc > 0.5 && p.tc < 1.5);
  }

  /** Statistiques de la fenêtre = derniers 80 points valides (~9,6 s à 120 ms), ou moins. */
  function stats(points, opt) {
    opt = opt || {};
    const L = (points || []).filter(valide);
    const win = L.slice(-(opt.window || WINDOW));
    if (!win.length) return null;
    let s = 0, s2 = 0, hz = 0, lo = Infinity, hi = -Infinity;
    for (const p of win) {
      const v = Math.abs(p.tc);
      s += v; s2 += v * v; hz += Math.abs(p.hz);
      if (v < lo) lo = v; if (v > hi) hi = v;
    }
    const mean = s / win.length, variance = Math.max(0, s2 / win.length - mean * mean);
    const sd = Math.sqrt(variance);
    return { n: win.length, mean, meanHz: hz / win.length, sd,
      driftMsS: (mean - 1) * 1000, ppm: (mean - 1) * 1e6, sdPct: sd * 100, min: lo, max: hi };
  }

  function verdict(st) {
    if (!st) return { code: 'attente', color: '#FFB347', label: 'EN ATTENTE DU TIMECODE STÉRÉO (q = 2)' };
    if (st.n < 8) return { code: 'mesure', color: '#FFD34D', label: 'MESURE EN COURS…' };
    const a = Math.abs(st.ppm), sg = st.ppm >= 0 ? '+' : '−', txt = sg + fmt(a / 1000, 2) + ' ms/s';
    if (a <= 1000) return { code: 'cale', color: '#56E08F', label: 'CALÉ · DÉRIVE ' + txt };
    if (a <= 3000) return { code: 'faible', color: '#FFD34D', label: 'FAIBLE DÉRIVE ' + txt + ' · AFFINER LA CALIBRATION' };
    return { code: 'derive', color: '#FF8A65', label: 'NON CALÉ · DÉRIVE ' + txt + ' → LE VINYLE RATTRAPE LA SÉQUENCE' };
  }

  /** Dessine le graphe sur un canvas (logique 512 × 230, mise à l’échelle du canvas réel). */
  function draw(cv, points, opt) {
    opt = opt || {};
    if (!cv || !cv.getContext) return;
    const ctx = cv.getContext('2d'); if (!ctx) return;
    ctx.save();
    ctx.setTransform(cv.width / W, 0, 0, cv.height / H, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#06141C'; ctx.fillRect(0, 0, W, H);
    ctx.textBaseline = 'alphabetic';
    ctx.textAlign = 'left';
    ctx.font = '800 11px "Segoe UI",Arial,sans-serif'; ctx.fillStyle = '#8CEBFF';
    ctx.fillText('DVS · COURBE DE CALIBRATION DE LA PORTEUSE', 12, 17);

    const all = (points || []).filter(valide).slice(-MAXPTS);
    const f0 = +opt.f0 || 1000, nom = nomHz(f0), q = opt.q;

    // état du décodeur en haut à droite
    ctx.textAlign = 'right'; ctx.font = '700 9px "Segoe UI",Arial,sans-serif';
    if (q === 2) { ctx.fillStyle = '#56E08F'; ctx.fillText('q = 2 · STÉRÉO' + (opt.ch ? ' · ' + opt.ch + ' CANAUX' : ''), W - 12, 17); }
    else if (q === 1) { ctx.fillStyle = '#FFD34D'; ctx.fillText('q = 1 · MONO · SENS IMPOSSIBLE', W - 12, 17); }
    else { ctx.fillStyle = '#FFB347'; ctx.fillText('PAS DE VERROU TIMECODE', W - 12, 17); }
    ctx.textAlign = 'left';

    // légende : cible / mesurée / corrigée
    const legend = (x, color, dash, txt) => {
      ctx.strokeStyle = color; ctx.lineWidth = 2; ctx.setLineDash(dash);
      ctx.beginPath(); ctx.moveTo(x, 29); ctx.lineTo(x + 17, 29); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = '#C6D8E5'; ctx.font = '600 8px "Segoe UI",Arial,sans-serif'; ctx.fillText(txt, x + 21, 32);
    };
    legend(12, '#56E08F', [4, 3], 'CIBLE 1,000×');
    legend(117, '#FFB04A', [3, 2], 'MESURÉE Hz/' + nom);
    legend(250, '#38DFFF', [], 'CORRIGÉE Hz/f0');

    const x0 = 50, x1 = W - 10, y0 = 45, y1 = 170;
    ctx.strokeStyle = 'rgba(150,200,220,.25)'; ctx.lineWidth = 1; ctx.strokeRect(x0, y0, x1 - x0, y1 - y0);

    if (all.length < 2 || q !== 2) {
      ctx.textAlign = 'center'; ctx.fillStyle = '#FFD34D'; ctx.font = '700 11px "Segoe UI",Arial,sans-serif';
      ctx.fillText(q === 1 ? 'SIGNAL MONO : IL FAUT 2 CANAUX POUR DÉCODER LE SENS' : (q === 2 ? 'MESURE EN COURS…' : 'EN ATTENTE D’UN TIMECODE STÉRÉO VALIDE'), (x0 + x1) / 2, 108);
      ctx.fillStyle = '#9BB3C3'; ctx.font = '500 9px "Segoe UI",Arial,sans-serif';
      ctx.fillText('LANCEZ LA PLATINE, PUIS CALIBREZ AVEC f0 SUR LA PORTEUSE MOYENNE', (x0 + x1) / 2, 126);
      ctx.restore(); return;
    }

    const raw = all.map((p) => Math.abs(p.hz) / nom), corr = all.map((p) => Math.abs(p.tc));
    let maxdev = 0.012;
    for (let i = 0; i < all.length; i++) maxdev = Math.max(maxdev, Math.abs(raw[i] - 1) + 0.004, Math.abs(corr[i] - 1) + 0.004);
    const dev = Math.min(0.12, maxdev), yMin = 1 - dev, yMax = 1 + dev;
    const xOf = (p, i) => (p.t != null && all.length > 1 ? x0 + (p.t - all[0].t) / Math.max(1, all[all.length - 1].t - all[0].t) * (x1 - x0) : x0 + (all.length > 1 ? i / (all.length - 1) : 0) * (x1 - x0));
    const yOf = (v) => y1 - (Math.max(yMin, Math.min(yMax, v)) - yMin) / (yMax - yMin) * (y1 - y0);
    const step = dev <= 0.02 ? 0.005 : dev <= 0.04 ? 0.01 : 0.02;
    ctx.textAlign = 'right'; ctx.textBaseline = 'middle'; ctx.font = '500 8px ui-monospace,Consolas,monospace';
    for (let k = Math.ceil(yMin / step); k * step <= yMax + 1e-9; k++) {
      const v = k * step, y = yOf(v);
      ctx.strokeStyle = Math.abs(v - 1) < 1e-9 ? 'rgba(86,224,143,.35)' : 'rgba(150,200,220,.12)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x1, y); ctx.stroke();
      ctx.fillStyle = '#9BB3C3'; ctx.fillText(fmt(v, step < 0.01 ? 3 : 2) + '×', x0 - 5, y);
    }
    ctx.textBaseline = 'alphabetic';
    for (let k = 1; k < 4; k++) { const xx = x0 + (x1 - x0) * k / 4; ctx.strokeStyle = 'rgba(150,200,220,.07)'; ctx.beginPath(); ctx.moveTo(xx, y0); ctx.lineTo(xx, y1); ctx.stroke(); }
    const span = Math.max(0, (all[all.length - 1].t - all[0].t) / 1000);
    ctx.fillStyle = '#9BB3C3'; ctx.font = '500 8px "Segoe UI",Arial,sans-serif';
    ctx.textAlign = 'left'; ctx.fillText('−' + fmt(span, 1) + ' s', x0, y1 + 12);
    ctx.textAlign = 'right'; ctx.fillText('MAINTENANT', x1, y1 + 12);

    // ligne cible 1,000×
    ctx.strokeStyle = '#56E08F'; ctx.lineWidth = 1.5; ctx.setLineDash([5, 3]); ctx.beginPath(); ctx.moveTo(x0, yOf(1)); ctx.lineTo(x1, yOf(1)); ctx.stroke(); ctx.setLineDash([]);
    const trace = (vals, color, dash, width) => {
      ctx.strokeStyle = color; ctx.lineWidth = width; ctx.setLineDash(dash); ctx.beginPath();
      for (let i = 0; i < all.length; i++) { const X = xOf(all[i], i), Y = yOf(vals[i]); if (i) ctx.lineTo(X, Y); else ctx.moveTo(X, Y); }
      ctx.stroke(); ctx.setLineDash([]);
      const X = xOf(all[all.length - 1], all.length - 1), Y = yOf(vals[vals.length - 1]);
      ctx.fillStyle = color; ctx.beginPath(); ctx.arc(X, Y, 2.5, 0, 6.283185307179586); ctx.fill();
    };
    trace(raw, '#FFB04A', [3, 2], 1.5);
    trace(corr, '#38DFFF', [], 2);

    const st = stats(all), vd = verdict(st);
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = vd.color; ctx.font = '800 10px "Segoe UI",Arial,sans-serif'; ctx.fillText(vd.label, 12, 190);
    if (st) {
      ctx.fillStyle = '#C6D8E5'; ctx.font = '600 8.5px ui-monospace,Consolas,monospace';
      ctx.fillText('MOY ' + fmt(st.mean, 5) + '×  ·  ÉCART-TYPE ' + fmt(st.sdPct, 3) + ' %  ·  ' + st.n + ' PTS  ·  PORTEUSE ' + fmt(st.meanHz, 1) + ' Hz', 12, 205);
      ctx.fillText('f0 ' + fmt(f0, 2) + ' Hz  ·  NOMINALE ' + nom + ' Hz  ·  CALAGE ' + (Math.abs(f0 - nom) > 0.005 * nom ? 'APPLIQUÉ' : 'NON APPLIQUÉ'), 12, 219);
    }
    ctx.restore();
  }

  return { MAXPTS, WINDOW, W, H, valide, nomHz, stats, verdict, draw, fmt };
})();

if (typeof window !== 'undefined') window.DVSCAL = DVSCAL;
if (typeof module !== 'undefined' && module.exports) module.exports = DVSCAL;
