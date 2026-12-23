#!/usr/bin/env node
'use strict';
/**
 * TAMBOUR BATTERIE — test du flux « timecode par MIDI » (interface/ui-dj-midi.js).
 * Le pont iPad mini envoie 10 CC sur le canal 15 (CC 20–29) par trame ; ici on fabrique les mêmes octets que le Swift
 * (PontMini/MidiTcSender.swift) et on vérifie que DJMIDI.recv reconstruit bien vitesse, position, qualité, époque et
 * horodatage, puis appelle TB.dj.ext().
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const ROOT = path.resolve(__dirname, '..');
const code = fs.readFileSync(path.join(ROOT, 'interface/ui-dj-midi.js'), 'utf8');

let now = 1000;
let stock = 'non';
const ext = [];
let netExt = false;
const ctx = {
  performance: { now: () => now },
  STORE: { lireTexte: () => stock, ecrireTexte: (k, v) => { stock = v; } },
  TB: { dj: { setNetExt: (on) => { netExt = !!on; }, ext: (e) => ext.push(e) } },
  UI: { h: () => ({}), seg: () => ({}) },
  setInterval: () => 0,
  clearInterval: () => {}
};
vm.createContext(ctx);
vm.runInContext(code + '\n;this.DJMIDI = DJMIDI;', ctx);
const DJMIDI = ctx.DJMIDI;

const CH = 14, CC = { ETAT: 20, VMSB: 21, VLSB: 22, P0: 23, P1: 24, P2: 25, P3: 26, T0: 27, T1: 28, T2: 29 };
const POS_T = 8192, POS_OFF = 16384, TIME_T = 4096, TIME_MOD = 1 << 21;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

function trame(o) {
  const v = clamp(+o.v || 0, -4, 4), q = clamp(o.q | 0, 0, 2);
  const vn = clamp(Math.round((v + 4) / 8 * 16383), 0, 16383);
  const pn = clamp(Math.round(((o.pos || 0) + POS_OFF) * POS_T), 0, 0xFFFFFFF);
  const tt = (((o.ticks == null ? Math.round((o.t || 0) * TIME_T) : o.ticks) % TIME_MOD) + TIME_MOD) % TIME_MOD;
  const st = 1 | (q << 1) | ((o.epoch & 15) << 3);
  const B = 0xB0 | CH;
  return [
    [B, CC.ETAT, st], [B, CC.VMSB, (vn >> 7) & 127], [B, CC.VLSB, vn & 127],
    [B, CC.P0, pn & 127], [B, CC.P1, (pn >> 7) & 127], [B, CC.P2, (pn >> 14) & 127], [B, CC.P3, (pn >> 21) & 127],
    [B, CC.T0, tt & 127], [B, CC.T1, (tt >> 7) & 127], [B, CC.T2, (tt >> 14) & 127]
  ];
}
function envoyer(o, n) {
  const ms = trame(o);
  const k = n == null ? ms.length : n;
  for (let i = 0; i < k; i++) assert.strictEqual(DJMIDI.recv(ms[i]), true, 'CC du flux doit être consommé');
}
const proche = (a, b, eps, msg) => assert.ok(Math.abs(a - b) <= eps, (msg || '') + ' : ' + a + ' au lieu de ' + b);

// 1. La réception n'est active qu'après la case TIMECODE PAR MIDI (stockage + moteur).
assert.strictEqual(DJMIDI.recv(trame({ v: 1, q: 2, pos: 0, epoch: 1, t: 0 })[0]), false, 'désactivé : le CC n’est pas pris');
DJMIDI.setRecu(true);
assert.strictEqual(netExt, true, 'setRecu doit armer le moteur');
assert.strictEqual(stock, 'oui', 'setRecu doit être retenu');

// 2. Une trame complète : vitesse, position, qualité, horodatage du receveur.
envoyer({ v: 1, q: 2, pos: 12.345, epoch: 1, t: 0 });
assert.strictEqual(ext.length, 1);
proche(ext[0].v, 1, 0.001, 'vitesse');
assert.strictEqual(ext[0].q, 2);
proche(ext[0].position, 12.345, 0.001, 'position');
proche(ext[0].hostTime / 1000, now / 1000, 0.002, 'horodatage');
assert.strictEqual(ext[0].epoch, 1);

// 3. Trame incomplète (sans le dernier CC) : rien n'est publié, et la suivante repart proprement.
envoyer({ v: 1, q: 2, pos: 12.355, epoch: 1, t: 0.01 }, 9);
assert.strictEqual(ext.length, 1, 'trame incomplète ne doit pas sortir');
now = 1010;
envoyer({ v: 1, q: 2, pos: 12.365, epoch: 1, t: 0.01 });
assert.strictEqual(ext.length, 2, 'la trame complète suivante sort');
proche(ext[1].position, 12.365, 0.001);
assert.ok(ext[1].hostTime > ext[0].hostTime, 'horodatage qui avance');

// 4. Doublon / ancien paquet : ignoré grâce à l'horodatage croissant.
envoyer({ v: 1, q: 2, pos: 12.365, epoch: 1, t: 0.01 });
assert.strictEqual(ext.length, 2, 'doublon ignoré');

// 5. Vitesse négative (marche arrière) et silence (q = 0).
now = 1020;
envoyer({ v: -1.5, q: 2, pos: 12.35, epoch: 1, t: 0.02 });
proche(ext[2].v, -1.5, 0.001, 'vitesse négative');
now = 1030;
envoyer({ v: 0, q: 0, pos: 12.35, epoch: 1, t: 0.03 });
assert.strictEqual(ext[3].q, 0);

// 6. Nouvelle epoch (capture relancée) : l'horodatage reste cohérent et l'epoch du worklet change.
now = 2000;
envoyer({ v: 1, q: 1, pos: 0.5, epoch: 2, t: 0 });
assert.strictEqual(ext.length, 5);
assert.strictEqual(ext[4].q, 1);
assert.notStrictEqual(ext[4].epoch, ext[3].epoch, 'epoch différente');
proche(ext[4].position, 0.5, 0.001);
proche(ext[4].hostTime / 1000, 2, 0.002, 'nouvelle base après epoch');

// 7. Bouclage de l'horodatage 21 bits (512 s) : on déboucle sans reculer.
now = 3000;
envoyer({ v: 1, q: 2, pos: 1, epoch: 3, ticks: TIME_MOD - 10 });
envoyer({ v: 1, q: 2, pos: 1.01, epoch: 3, ticks: 5 });
assert.strictEqual(ext.length, 7);
assert.ok(ext[6].hostTime > ext[5].hostTime, 'horodatage débouclé');
proche((ext[6].hostTime - ext[5].hostTime) / 1000, 15 / TIME_T, 0.001, 'écart 15 ticks');

// 8. Un CC étranger n'est pas consommé ; le canal 15 (0-based 14) seul compte.
assert.strictEqual(DJMIDI.recv([0xB0 | 15, 20, 7]), false, 'canal 16 : pas le flux timecode');
assert.strictEqual(DJMIDI.recv([0xBE, 60, 1]), false, 'CC 60 : pas le flux timecode');

// 9. Réception coupée : plus rien n'est pris.
DJMIDI.setRecu(false);
assert.strictEqual(netExt, false);
assert.strictEqual(DJMIDI.recv([0xBE, 20, 1]), false);

console.log('✓ DJ timecode MIDI : 9 vérifications OK');
