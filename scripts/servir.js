#!/usr/bin/env node
/* TAMBOUR BATTERIE — serveur statique minimal pour tester l'app en local.
 * L'AudioWorklet exige http://localhost ou https:// : ouvrir index.html en
 * file:// ne suffit pas.
 *
 *   node scripts/servir.js 8080     → http://127.0.0.1:8080/
 * Licence : GPL-3.0.
 */
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { execFile } = require('child_process');

const racine = path.join(__dirname, '..');
const port = +(process.argv[2] || 8080);
// [TTS NATUREL] sur PC Windows, les voix naturelles installées (Microsoft David, Zira, Mark…) peuvent être
// rendues en WAV par le service vocal Windows (outils/tts-windows.ps1), puis figées dans un pad par l'interface.
// L'iPad utilise le module natif TambourNatif (AVSpeechSynthesizer) : ce relais ne sert qu'au serveur local PC.
const PS = process.platform === 'win32' ? 'powershell.exe' : null;
const TTS_PS = path.join(__dirname, '..', 'outils', 'tts-windows.ps1');
function ttsWindows(mode, env, out) {
  return new Promise((res, rej) => {
    if (!PS) { rej(new Error('RENDU NATUREL DISPONIBLE SUR WINDOWS SEULEMENT')); return; }
    const args = ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', TTS_PS, '-Mode', mode];
    if (out) args.push('-OutFile', out);
    execFile(PS, args, { env: Object.assign({}, process.env, env || {}), timeout: 30000, windowsHide: true, maxBuffer: 1 << 20 }, (err, stdout, stderr) => {
      let j = null;
      try { j = JSON.parse(String(stdout || '').trim().split(/\r?\n/).filter(Boolean).pop()); } catch (e) { /* réponse illisible */ }
      if (err || !j || !j.ok) { rej(new Error((j && j.erreur) || String(stderr || (err && err.message) || 'RENDU IMPOSSIBLE').trim())); return; }
      res(j);
    });
  });
}
let ttsVoixCache = { t: 0, j: null };
async function ttsVoix() {
  if (ttsVoixCache.j && Date.now() - ttsVoixCache.t < 30000) return ttsVoixCache.j;
  try { const j = await ttsWindows('list', {}); ttsVoixCache = { t: Date.now(), j }; return j; }
  catch (e) { const j = { ok: false, erreur: String(e.message || e), voix: [] }; ttsVoixCache = { t: Date.now(), j }; return j; }
}
// [DIRECT] version des fichiers de l'app : l'aperçu /__live recharge l'iframe dès qu'elle change.
let vCache = { t: 0, v: 0 };
function version() {
  const t = Date.now();
  if (t - vCache.t < 500) return vCache.v;
  let v = 0;
  const walk = (p) => {
    let s; try { s = fs.statSync(p); } catch (e) { return; }
    if (s.isDirectory()) {
      let L = []; try { L = fs.readdirSync(p); } catch (e) { return; }
      for (const n of L) walk(path.join(p, n));
    } else v = Math.max(v, s.mtimeMs);
  };
  walk(path.join(racine, 'index.html'));
  walk(path.join(racine, 'interface'));
  walk(path.join(racine, 'moteur'));
  vCache = { t, v };
  return v;
}
const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.wav': 'audio/wav',
  '.mid': 'audio/midi',
  '.wasm': 'application/wasm'
};

http.createServer((req, res) => {
  let p = decodeURIComponent((req.url || '/').split('?')[0]);
  if (p === '/__tts/voix') {
    ttsVoix().then((j) => {
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify(j));
    });
    return;
  }
  if (p === '/__tts') {
    if (req.method !== 'POST') { res.writeHead(405, { 'Content-Type': 'application/json; charset=utf-8' }); res.end(JSON.stringify({ ok: false, erreur: 'POST ATTENDU' })); return; }
    let corps = '', trop = false;
    req.on('data', (d) => { if (trop) return; corps += d; if (corps.length > 8192) trop = true; });
    req.on('end', () => {
      if (trop) { res.writeHead(413, { 'Content-Type': 'application/json; charset=utf-8' }); res.end(JSON.stringify({ ok: false, erreur: 'TEXTE TROP LONG' })); return; }
      let o = {}; try { o = JSON.parse(corps || '{}'); } catch (e) { /* vide */ }
      const texte = String(o.texte || '').trim().slice(0, 200);
      if (!texte) { res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' }); res.end(JSON.stringify({ ok: false, erreur: 'TEXTE VIDE' })); return; }
      const tmp = path.join(os.tmpdir(), 'tambour-tts-' + process.pid + '-' + Date.now() + '-' + Math.floor(Math.random() * 1e6) + '.wav');
      ttsWindows('render', { TTS_TEXTE: texte, TTS_VOIX: String(o.voix || ''), TTS_LANGUE: String(o.langue || ''), TTS_DEBIT: String(o.debit || 1) }, tmp)
        .then((j) => {
          const buf = fs.readFileSync(tmp);
          res.writeHead(200, { 'Content-Type': 'audio/wav', 'Content-Length': buf.length, 'Cache-Control': 'no-store', 'X-TTS-Voix': encodeURIComponent(j.voix || '') });
          res.end(buf);
        })
        .catch((e) => {
          res.writeHead(422, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
          res.end(JSON.stringify({ ok: false, erreur: String(e.message || e) }));
        })
        .finally(() => { try { fs.unlinkSync(tmp); } catch (e) { /* déjà effacé */ } });
    });
    return;
  }
  if (p === '/__version') {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify({ v: version() }));
    return;
  }
  if (p === '/__live') p = '/scripts/live.html';
  if (p === '/') p = '/index.html';
  const f = path.join(racine, p);
  if (!f.startsWith(racine)) { res.writeHead(403); res.end('interdit'); return; }
  fs.readFile(f, (e, d) => {
    if (e) { res.writeHead(404); res.end('introuvable'); return; }
    res.writeHead(200, {
      'Content-Type': types[path.extname(f).toLowerCase()] || 'application/octet-stream',
      'Cache-Control': 'no-store'
    });
    res.end(d);
  });
}).listen(port, '127.0.0.1', () => {
  console.log('');
  console.log('TAMBOUR BATTERIE — serveur local prêt');
  console.log('   ouvrez  http://127.0.0.1:' + port + '/');
  console.log('   (le fichier unique : http://127.0.0.1:' + port + '/tambour-batterie.html)');
  console.log('');
  console.log('Laissez cette fenêtre ouverte. Ctrl+C pour arrêter.');
}).on('error', (e) => {
  if (e.code === 'EADDRINUSE') {
    console.log('Le port ' + port + ' est déjà utilisé : le serveur tourne peut-être déjà.');
    console.log('Ouvrez directement http://127.0.0.1:' + port + '/');
  } else {
    console.error('Serveur impossible :', e.message);
  }
  process.exitCode = 1;
});
