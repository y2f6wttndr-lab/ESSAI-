#!/usr/bin/env node
'use strict';
/**
 * TAMBOUR·5 — contrôles du banc de mesures mastering (sans navigateur).
 * Vérifie les détecteurs indépendants sur des signaux dont la valeur est connue :
 *   - un sinus 1 kHz à -20 dBFS sur deux canaux vaut -20 LUFS (BS.1770) ;
 *   - une sinusoïde fs/4 décalée de 45° a une crête d’échantillon à -9,03 dBFS mais
 *     une crête continue à -6,02 dBFS : c’est le cas que le true peak doit voir.
 */
const assert = require('assert');
const { lufsIntegre, pics } = require('./mesurer-mastering.js');

const sr = 48000, n = sr;
function x(fn) { const a = new Float64Array(n); for (let i = 0; i < n; i++) a[i] = fn(i); return { sr, n, canaux: [a, a] }; }

const k = lufsIntegre(x((i) => 0.1 * Math.sin(2 * Math.PI * 1000 * i / sr)));
assert.ok(Math.abs(k + 20) < 0.05, 'sinus 1 kHz stéréo à -20 dBFS : LUFS attendu -20, obtenu ' + k);

const sinus = pics(x((i) => 0.5 * Math.sin(2 * Math.PI * 1000 * i / sr)));
assert.ok(Math.abs(20 * Math.log10(sinus.picTP) + 6.0206) < 0.05, 'sinus 1 kHz à 0,5 : true peak attendu -6,02 dBTP');

const fs4 = x((i) => 0.5 * Math.cos(2 * Math.PI * (sr / 4) * i / sr + Math.PI / 4));
const p = pics(fs4);
const echant = 20 * Math.log10(p.picEchant), tp = 20 * Math.log10(p.picTP);
assert.ok(Math.abs(echant + 9.0309) < 0.02, 'fs/4 décalé : crête d’échantillon attendue -9,03 dBFS, obtenue ' + echant);
assert.ok(Math.abs(tp + 6.0206) < 0.05, 'fs/4 décalé : true peak attendu -6,02 dBFS, obtenu ' + tp);
assert.ok(tp > echant + 2.9, 'le true peak doit dépasser la crête d’échantillon de ~3 dB sur ce cas');

console.log('✓ mesures mastering : LUFS et true peak 4× vérifiés sur signaux connus');
