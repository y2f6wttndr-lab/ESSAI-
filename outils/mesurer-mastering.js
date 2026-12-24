#!/usr/bin/env node
'use strict';
/**
 * TAMBOUR·5 — références mastering (phase 0).
 *
 * Rend la matrice via le vrai moteur AudioWorklet dans Chrome headless, sauvegarde les
 * WAV puis mesure chaque WAV avec des détecteurs indépendants du DSP :
 *   - LUFS intégré : BS.1770, K-weighting, blocs 400 ms / pas 100 ms, double porte ;
 *   - true peak : suréchantillonnage 4× par sinc fenêtré (32 prises), pas le limiteur ;
 *   - PLR, crête d’échantillon, corrélation L/R, rapport S/M.
 *
 * Usage : node outils/mesurer-mastering.js [--sortie dossier] [--limite N]
 * Dépendances : Node >= 22 (WebSocket natif) et un Chrome/Chromium local.
 */
const fs = require('fs');
const path = require('path');
const http = require('http');
const net = require('net');
const crypto = require('crypto');
const { spawn, spawnSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const TAILLE_BLOC = 400, PAS_BLOC = 100;

function cheminChrome() {
  const candidats = [
    process.env.CHROME_PATH,
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser',
  ].filter(Boolean);
  for (const c of candidats) if (fs.existsSync(c)) return c;
  throw new Error('Chrome introuvable ; renseignez CHROME_PATH.');
}

function portLibre() {
  return new Promise((resolve, reject) => {
    const s = net.createServer();
    s.on('error', reject);
    s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => resolve(p)); });
  });
}

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.json': 'application/json', '.wav': 'audio/wav', '.css': 'text/css' };
function servir() {
  const srv = http.createServer((req, res) => {
    try {
      const u = new URL(req.url, 'http://127.0.0.1');
      const rel = decodeURIComponent(u.pathname).replace(/^\/+/, '');
      const fichier = path.resolve(ROOT, rel);
      if (!fichier.startsWith(ROOT + path.sep) || !fs.existsSync(fichier) || !fs.statSync(fichier).isFile()) {
        res.writeHead(404); res.end('introuvable'); return;
      }
      res.writeHead(200, { 'Content-Type': MIME[path.extname(fichier)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
      fs.createReadStream(fichier).pipe(res);
    } catch (e) { res.writeHead(500); res.end(String(e)); }
  });
  return new Promise((resolve) => srv.listen(0, '127.0.0.1', () => resolve(srv)));
}

class CDP {
  constructor(ws) {
    this.ws = ws; this.seq = 0; this.enCours = new Map();
    ws.addEventListener('message', (ev) => {
      let m; try { m = JSON.parse(String(ev.data)); } catch (e) { return; }
      if (m.id && this.enCours.has(m.id)) {
        const { resolve, reject, timer } = this.enCours.get(m.id);
        clearTimeout(timer); this.enCours.delete(m.id);
        if (m.error) reject(new Error(m.error.message || JSON.stringify(m.error))); else resolve(m.result);
      }
    });
    ws.addEventListener('close', () => {
      for (const { reject, timer } of this.enCours.values()) { clearTimeout(timer); reject(new Error('WebSocket CDP fermé')); }
      this.enCours.clear();
    });
  }
  send(method, params, sessionId, delai = 180000) {
    const id = ++this.seq;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => { this.enCours.delete(id); reject(new Error('Délai CDP dépassé : ' + method)); }, delai);
      this.enCours.set(id, { resolve, reject, timer });
      const msg = { id, method, params: params || {} };
      if (sessionId) msg.sessionId = sessionId;
      try { this.ws.send(JSON.stringify(msg)); } catch (e) { clearTimeout(timer); this.enCours.delete(id); reject(e); }
    });
  }
  fermer() { try { this.ws.close(); } catch (e) { /* déjà fermé */ } }
}

async function connecter(url) {
  const ws = new WebSocket(url);
  await new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('Connexion WebSocket CDP impossible')), 10000);
    ws.addEventListener('open', () => { clearTimeout(t); resolve(); }, { once: true });
    ws.addEventListener('error', (e) => { clearTimeout(t); reject(new Error('Erreur WebSocket CDP')); }, { once: true });
  });
  return new CDP(ws);
}

async function evaluer(cdp, sessionId, expression) {
  const r = await cdp.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }, sessionId);
  if (r.exceptionDetails) {
    const d = r.exceptionDetails;
    throw new Error((d.exception && (d.exception.description || d.exception.value)) || d.text || 'exception JavaScript');
  }
  return r.result ? r.result.value : undefined;
}

/* ---------------------------------------------------------------- mesures WAV */
function lireWav(nom) {
  const b = fs.readFileSync(nom);
  if (b.toString('ascii', 0, 4) !== 'RIFF' || b.toString('ascii', 8, 12) !== 'WAVE') throw new Error('WAV invalide : ' + nom);
  let pos = 12, fmt = null, data = null;
  while (pos + 8 <= b.length) {
    const id = b.toString('ascii', pos, pos + 4), taille = b.readUInt32LE(pos + 4);
    if (id === 'fmt ') fmt = { audio: b.readUInt16LE(pos + 8), canaux: b.readUInt16LE(pos + 10), sr: b.readUInt32LE(pos + 12), bits: b.readUInt16LE(pos + 22) };
    if (id === 'data') data = b.subarray(pos + 8, pos + 8 + taille);
    pos += 8 + taille + (taille & 1);
  }
  if (!fmt || !data || fmt.audio !== 1 || fmt.bits !== 16) throw new Error('WAV PCM 16 bits attendu : ' + nom);
  const n = data.length / (2 * fmt.canaux);
  const canaux = Array.from({ length: fmt.canaux }, () => new Float64Array(n));
  let p = 0;
  for (let i = 0; i < n; i++) for (let c = 0; c < fmt.canaux; c++) { canaux[c][i] = data.readInt16LE(p) / 32768; p += 2; }
  return { canaux, sr: fmt.sr, n };
}

function biquad(x, b0, b1, b2, a1, a2) {
  const y = new Float64Array(x.length); let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < x.length; i++) {
    const xi = x[i], yi = b0 * xi + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
    x2 = x1; x1 = xi; y2 = y1; y1 = yi; y[i] = yi;
  }
  return y;
}

// K-weighting (BS.1770). Coefficients normalisés exacts à 48 kHz ; aux autres taux,
// même filtre analogique recalé par transformation bilinéaire (méthode usuelle des
// mesureurs libres). Ce banc vise la comparaison avant/après, pas la certification.
function filtresK(sr) {
  if (sr === 48000) return [
    [1.53512485958697, -2.69169618940638, 1.19839281085285, -1.69065929318241, 0.73248077421585],
    [1, -2, 1, -1.99004745483398, 0.99007225036621],
  ];
  const K = Math.tan(Math.PI * 1681.974450955533 / sr), Q = 0.7071752369554196, Vh = Math.pow(10, 4 / 20), Vb = Math.pow(Vh, 0.4996667741545416), a0 = 1 + K / Q + K * K;
  const shelf = [(Vh + Vb * K / Q + K * K) / a0, 2 * (K * K - Vh) / a0, (Vh - Vb * K / Q + K * K) / a0, 2 * (K * K - 1) / a0, (1 - K / Q + K * K) / a0];
  const Kh = Math.tan(Math.PI * 38.13547087613982 / sr), Qh = 0.5003270373253953, ah = 1 + Kh / Qh + Kh * Kh;
  const hp = [1, -2, 1, 2 * (Kh * Kh - 1) / ah, (1 - Kh / Qh + Kh * Kh) / ah];
  return [shelf, hp];
}

function lufsIntegre(w) {
  const fs_ = filtresK(w.sr);
  const filtres = w.canaux.map((c) => { let y = c; for (const f of fs_) y = biquad(y, ...f); return y; });
  const bloc = Math.round(w.sr * TAILLE_BLOC / 1000), pas = Math.round(w.sr * PAS_BLOC / 1000);
  const energies = [];
  for (let debut = 0; debut + bloc <= w.n; debut += pas) {
    let e = 0;
    for (const y of filtres) { let s = 0; for (let i = debut; i < debut + bloc; i++) s += y[i] * y[i]; e += s / bloc; }
    if (e > 0) energies.push(e);
  }
  if (!energies.length) return -Infinity;
  const absolu = -70, absE = Math.pow(10, (absolu + 0.691) / 10);
  const eAbs = energies.filter((e) => e >= absE);
  if (!eAbs.length) return -Infinity;
  const moyenneAbs = eAbs.reduce((a, b) => a + b, 0) / eAbs.length;
  const seuilRel = moyenneAbs * 0.1; // porte relative : -10 LU sous la moyenne non portée
  const eRel = eAbs.filter((e) => e >= seuilRel);
  if (!eRel.length) return -Infinity;
  return -0.691 + 10 * Math.log10(eRel.reduce((a, b) => a + b, 0) / eRel.length);
}

// Coefficients du détecteur 4× : sinc idéal × fenêtre Blackman-Harris, 32 prises.
// Seules les phases 1/4, 2/4 et 3/4 sont calculées ; la phase entière est déjà la crête
// d’échantillon. Les bornes hors signal comptent comme zéro.
const TAPS = 32, DEMI = 16;
const COEFFS_TP = [1, 2, 3].map((phase) => {
  const f = phase / 4, c = new Float64Array(TAPS);
  let somme = 0;
  for (let j = 0; j < TAPS; j++) {
    const m = j - (DEMI - 1), d = f - m;
    const sinc = Math.abs(d) < 1e-12 ? 1 : Math.sin(Math.PI * d) / (Math.PI * d);
    const x = Math.abs(d) / (DEMI + 1);
    const fen = x >= 1 ? 0 : 0.35875 + 0.48829 * Math.cos(Math.PI * x) + 0.14128 * Math.cos(2 * Math.PI * x) + 0.01168 * Math.cos(3 * Math.PI * x);
    c[j] = sinc * fen; somme += c[j];
  }
  for (let j = 0; j < TAPS; j++) c[j] /= somme;
  return c;
});

function pics(w) {
  let picEchant = 0;
  for (const ch of w.canaux) for (let i = 0; i < ch.length; i++) { const a = Math.abs(ch[i]); if (a > picEchant) picEchant = a; }
  let picTP = picEchant;
  for (const ch of w.canaux) {
    for (const c of COEFFS_TP) {
      // Les prises qui débordent du fichier sont ignorées : sinon un signal coupé net
      // produit un anneau de Gibbs aux bords qui fausserait le sommet. La crête
      // d’échantillon, elle, est mesurée sur tout le fichier.
      for (let n = DEMI; n < w.n - DEMI; n++) {
        let s = 0;
        const debut = n - (DEMI - 1);
        for (let j = 0; j < TAPS; j++) {
          const k = debut + j;
          if (k >= 0 && k < w.n) s += ch[k] * c[j];
        }
        const a = Math.abs(s); if (a > picTP) picTP = a;
      }
    }
  }
  return { picEchant, picTP };
}

function analyser(nom) {
  const w = lireWav(nom);
  const l = w.canaux[0], r = w.canaux[1] || w.canaux[0];
  let sL = 0, sR = 0, sLR = 0, sM = 0, sS = 0;
  for (let i = 0; i < w.n; i++) {
    const a = l[i], b = r[i]; sL += a * a; sR += b * b; sLR += a * b;
    const m = (a + b) * 0.5, s = (a - b) * 0.5; sM += m * m; sS += s * s;
  }
  const corr = sL > 0 && sR > 0 ? sLR / Math.sqrt(sL * sR) : 1;
  const smDb = sM > 0 && sS > 0 ? 10 * Math.log10(sS / sM) : -Infinity;
  const lufs = lufsIntegre(w), p = pics(w);
  const crDb = (x) => x > 0 ? 20 * Math.log10(x) : -Infinity;
  const tp = crDb(p.picTP), sp = crDb(p.picEchant);
  return {
    lufs_i: +lufs.toFixed(3), true_peak_4x_dbtp: +tp.toFixed(3), sample_peak_dbfs: +sp.toFixed(3),
    plr_lu: +(tp - lufs).toFixed(3), correlation_lr: +corr.toFixed(5),
    sm_db: +smDb.toFixed(3), duree_s: +(w.n / w.sr).toFixed(3),
  };
}

/* ------------------------------------------------------------------ programme */
function csvCell(v) {
  if (v == null) return '';
  if (typeof v === 'number') return Number.isFinite(v) ? String(v) : (Number.isNaN(v) ? 'NaN' : (v < 0 ? '-Infinity' : 'Infinity'));
  const s = String(v); return /[";\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}

function sha256(buf) { return crypto.createHash('sha256').update(buf).digest('hex'); }

async function principal() {
  const argv = process.argv.slice(2);
  const option = (nom) => { const i = argv.indexOf(nom); return i >= 0 ? argv[i + 1] : null; };
  const revision = (() => { try { return spawnSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).stdout.trim(); } catch (e) { return 'inconnue'; } })();
  const dossierDefaut = path.join(ROOT, 'docs', 'mastering', 'references', revision || 'inconnue');
  const limite = option('--limite') ? Math.max(1, +option('--limite')) : Infinity;
  // Un essai partiel ne doit jamais écraser les références complètes du dossier docs/.
  const dossierEssai = path.join(ROOT, '.dsh-tmp', 'mastering-essai');
  const dossier = path.resolve(option('--sortie') || (limite < Infinity ? dossierEssai : dossierDefaut));
  fs.mkdirSync(dossier, { recursive: true });
  if (argv.includes('--reanalyser')) {
    const csv = path.join(dossier, 'mesures.csv');
    const brut = fs.readFileSync(csv, 'utf8').trimEnd().split(/\r?\n/);
    const cols = brut.shift().split(',');
    const lignes = brut.map((l) => { const v = l.split(','), o = {}; cols.forEach((c, i) => { o[c] = v[i]; }); return o; });
    for (const l of lignes) Object.assign(l, analyser(path.join(dossier, l.fichier)));
    ecrireCsv(csv, lignes);
    console.log(`Mesures recalculées : ${lignes.length} fichiers dans ${path.relative(ROOT, dossier)}`);
    return;
  }

  const srv = await servir(), portHttp = srv.address().port;
  const portCdp = await portLibre();
  const racineProfils = path.join(ROOT, '.dsh-tmp');
  fs.mkdirSync(racineProfils, { recursive: true });
  const profil = fs.mkdtempSync(path.join(racineProfils, 'chrome-mastering-'));
  const chrome = cheminChrome();
  const journalChrome = path.join(profil, 'chrome-stderr.log');
  const fdJournal = fs.openSync(journalChrome, 'w');
  const proc = spawn(chrome, [
    '--headless=new', '--no-sandbox', '--disable-gpu', '--disable-breakpad', '--disable-crash-reporter', '--no-first-run', '--no-default-browser-check', '--disable-extensions',
    '--disable-background-networking', '--disable-component-update', '--disable-sync', '--mute-audio',
    '--autoplay-policy=no-user-gesture-required', '--remote-debugging-port=' + portCdp, '--user-data-dir=' + profil,
    'about:blank',
  ], { stdio: ['ignore', 'ignore', fdJournal] });
  fs.closeSync(fdJournal);
  let cdp = null;
  try {
    let version = null;
    for (let i = 0; i < 150 && !version; i++) {
      try { const r = await fetch(`http://127.0.0.1:${portCdp}/json/version`); if (r.ok) version = await r.json(); } catch (e) { /* démarrage */ }
      if (!version) await new Promise((r) => setTimeout(r, 100));
    }
    if (!version) {
      let journal = '';
      try { journal = fs.readFileSync(journalChrome, 'utf8').slice(-1500); } catch (e) { /* rien */ }
      throw new Error('Chrome n’a pas ouvert son port CDP. ' + journal);
    }
    cdp = await connecter(version.webSocketDebuggerUrl);
    const pageUrl = `http://127.0.0.1:${portHttp}/outils/banc-mastering.html`;
    const { targetId } = await cdp.send('Target.createTarget', { url: pageUrl });
    const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
    let pret = null;
    for (let i = 0; i < 200; i++) {
      pret = await evaluer(cdp, sessionId, `(() => { const b = globalThis.BANC_MASTERING; return b ? { pret: true, n: b.listeCas().length, duree: b.duree, versions: b.versions } : null; })()`);
      if (pret) break;
      await new Promise((r) => setTimeout(r, 100));
    }
    if (!pret) {
      const diagnostic = await evaluer(cdp, sessionId, `(() => ({ texte: document.body ? document.body.innerText : 'page vide', erreurs: globalThis.__bancErreurs || [], ta: typeof TB_AUDIO, banc: typeof BANC_MASTERING }))()`).catch((e) => ({ erreur: String(e) }));
      throw new Error('Le banc n’est pas prêt : ' + JSON.stringify(diagnostic).slice(0, 3000));
    }
    console.log(`Banc prêt : ${pret.n} cas, ${pret.duree} s, moteur ${pret.versions.moteur}`);
    if (argv.includes('--verifier-v1')) {
      const baseCsv = path.join(ROOT, 'docs', 'mastering', 'references', '7991a19', 'mesures.csv');
      if (!fs.existsSync(baseCsv)) throw new Error('Références de base introuvables : ' + baseCsv);
      const brut = fs.readFileSync(baseCsv, 'utf8').trimEnd().split(/\r?\n/), cols = brut.shift().split(',');
      const base = new Map(brut.map((l) => { const v = l.split(','), o = {}; cols.forEach((c, i) => { o[c] = v[i]; }); return [o.fichier, o]; }));
      const casV1 = await evaluer(cdp, sessionId, 'BANC_MASTERING.listeCas()');
      const dossierV1 = path.join(ROOT, '.dsh-tmp', 'compat-v1');
      fs.mkdirSync(dossierV1, { recursive: true });
      const tolerances = { lufs_i: 0.02, true_peak_4x_dbtp: 0.04, plr_lu: 0.045, correlation_lr: 0.0005, sm_db: 0.05 };
      const deltas = Object.fromEntries(Object.keys(tolerances).map((k) => [k, 0]));
      const ecarts = [];
      for (let i = 0; i < casV1.length; i++) {
        const c = Object.assign({}, casV1[i], { dsp: 1 });
        const nom = await evaluer(cdp, sessionId, `BANC_MASTERING.nomFichier(${JSON.stringify(c)})`);
        const r = await evaluer(cdp, sessionId, `BANC_MASTERING.rendreCas(${JSON.stringify(c)})`);
        const fichier = path.join(dossierV1, nom);
        fs.writeFileSync(fichier, Buffer.from(r.wav, 'base64'));
        const m = analyser(fichier), b = base.get(nom);
        if (!b) { ecarts.push(nom + ' absent de la base'); continue; }
        for (const k of Object.keys(tolerances)) {
          const e = Math.abs(m[k] - Number(b[k])); if (e > deltas[k]) deltas[k] = e;
          if (e > tolerances[k]) ecarts.push(`${nom} ${k}: base ${b[k]}, v1 ${m[k]}`);
        }
        if ((i + 1) % 12 === 0 || i === casV1.length - 1) console.log(`  v1 ${i + 1}/${casV1.length} rendus`);
      }
      if (ecarts.length) throw new Error('Le chemin kit v1 diverge de la base : ' + ecarts.slice(0, 8).join(' | '));
      console.log('✓ compatibilité v1 : 72/72 cas dans les tolérances ; écarts max ' + Object.entries(deltas).map(([k, v]) => `${k}=${v.toFixed(5)}`).join(', '));
      return;
    }
    if (argv.includes('--verifier-gain')) {
      const gains = await evaluer(cdp, sessionId, 'BANC_MASTERING.verifierGainStatique()');
      for (const g of gains) console.log(`  ${g.nom} : mesuré ${g.mesure_db.toFixed(3)} dB, attendu ${g.attendu_db.toFixed(3)} dB, écart ${g.ecart_db.toFixed(3)} dB`);
      const mauvais = gains.filter((g) => Math.abs(g.ecart_db) > 0.05);
      if (mauvais.length) throw new Error('Gain statique hors tolérance : ' + mauvais.map((g) => g.nom).join(', '));
      console.log(`✓ gain statique P0-A : ${gains.length} essais dans ±0,05 dB`);
      return;
    }
    const cas = await evaluer(cdp, sessionId, 'BANC_MASTERING.listeCas()');
    const retenus = cas.slice(0, limite);
    if (process.env.DEBUG_BANC) console.log('Premier cas :', JSON.stringify(retenus[0]));
    const lignes = [];
    for (let i = 0; i < retenus.length; i++) {
      const c = retenus[i];
      const nom = await evaluer(cdp, sessionId, `BANC_MASTERING.nomFichier(${JSON.stringify(c)})`);
      const r = await evaluer(cdp, sessionId, `BANC_MASTERING.rendreCas(${JSON.stringify(c)})`);
      const buf = Buffer.from(r.wav, 'base64');
      fs.writeFileSync(path.join(dossier, nom), buf);
      const m = analyser(path.join(dossier, nom));
      const ligne = Object.assign({}, c, { fichier: nom, render_ms: r.renderMs, octets: buf.length, sha256: sha256(buf) }, m);
      lignes.push(ligne);
      console.log(`[${i + 1}/${retenus.length}] ${nom} — LUFS ${m.lufs_i.toFixed(2)}, TP ${m.true_peak_4x_dbtp.toFixed(2)} dBTP, corr ${m.correlation_lr.toFixed(3)}`);
      // Mesure intermédiaire : un arrêt accidentel ne perd pas le CSV complet.
      ecrireCsv(path.join(dossier, 'mesures.csv'), lignes);
    }
    const meta = {
      format: 'tambour5-mastering-references', version: 1,
      revision, duree_s: pret.duree, chrome: version.Browser,
      moteur_audio: pret.versions.moteur, presets: pret.versions.presets,
      cas_total: retenus.length, cas_attendus: pret.n,
      generateur: 'outils/mesurer-mastering.js',
      methode: {
        lufs: 'BS.1770 K-weighting, blocs 400 ms / pas 100 ms, portes -70 LUFS et -10 LU relatives',
        true_peak: 'suréchantillonnage 4×, sinc idéal × Blackman-Harris, 32 prises, phases 1/4 2/4 3/4',
        correlation: 'Pearson L/R sur tout le fichier',
        sm_db: '10 log10(énergie S / énergie M)',
        plr: 'true peak 4× (dBTP) - LUFS intégré',
      },
      note: 'WAV PCM 16 bits produits par le moteur audio isolé, stimuli synthétiques déterministes (demo/grave), pas un enregistrement de l’interface.',
    };
    fs.writeFileSync(path.join(dossier, 'manifeste.json'), JSON.stringify(meta, null, 2) + '\n');
    ecrireCsv(path.join(dossier, 'mesures.csv'), lignes);
    console.log(`Terminé : ${lignes.length} mesures dans ${path.relative(ROOT, dossier)}`);
  } finally {
    if (cdp) cdp.fermer();
    try { proc.kill(); } catch (e) { /* déjà arrêté */ }
    await new Promise((r) => srv.close(() => r()));
    for (let i = 0; i < 5; i++) { try { fs.rmSync(profil, { recursive: true, force: true }); break; } catch (e) { await new Promise((r) => setTimeout(r, 200)); } }
  }
}

function ecrireCsv(nom, lignes) {
  if (!lignes.length) return;
  const cols = ['kit', 'preset', 'presetNom', 'sr', 'mastering', 'vol', 'reglageVolume', 'fichier', 'duree_s',
    'lufs_i', 'true_peak_4x_dbtp', 'sample_peak_dbfs', 'plr_lu', 'correlation_lr', 'sm_db', 'render_ms', 'octets', 'sha256'];
  const texte = cols.join(',') + '\n' + lignes.map((l) => cols.map((c) => csvCell(l[c])).join(',')).join('\n') + '\n';
  const tmp = nom + '.tmp';
  fs.writeFileSync(tmp, texte); fs.renameSync(tmp, nom);
}

if (require.main === module) principal().catch((e) => { console.error('ERREUR : ' + (e && e.stack ? e.stack : e)); process.exit(1); });
module.exports = { analyser, lireWav, lufsIntegre, pics };
