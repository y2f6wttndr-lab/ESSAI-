/* FICHIER FABRIQUÉ — NE PAS MODIFIER À LA MAIN.
 * Le moteur est écrit en morceaux dans sources/moteur/ (un fichier par partie) ; après une modification, lancer :
 *   node outils/assembler.js
 * La compilation iPad (GitHub Actions) refuse un moteur.js qui ne correspond plus à ses morceaux.
 * Licence : GPL-3.0 (voir CREDITS.md).
 */
const TB=(()=>{
'use strict';
/* TAMBOUR·5 — moteur sans interface
 * Pistes 1–4 : batterie (rendu hors ligne, cache, Web Worker) — repris de TAMBOUR·4.
 * Pistes 5–8 : VOIX, FM, ANIMAUX, NAPPES en temps réel (AudioWorklet), polyphoniques, jouables au clavier MIDI.
 * Modules sonores (moteur/modules.js) : TB-303 (pistes 5–8), ÉCHANTILLONS (toutes les pistes) ; chaque piste choisit son moteur (TB.setType).
 * Effets de TAMBOUR·4 : BBD stéréo, réverb à convolution, compresseur/drive/limiteur master, + compresseur de bus batterie.
 * Effets de jeu (STRAWBERRY / VANILLA) sur un bus à part : chaque piste (et les retours delay/réverb) y est envoyée ou non (S.kit.pfxs).
 * Mastering intelligent (S.kit.mstr) : préréglage + 4 macros → EQ adaptative, colle, saturation, image, sonie visée, limiteur.
 * Séquenceur de TAMBOUR·4 (Div, Mult, longueurs, modes, proba, odds, ratchets, locks, groove, shuffle) + durée de gate par pas.
 * [MOTIFS] chaque piste garde jusqu'à 64 motifs et peut les enchaîner (chaîne de 16 cases) : TB.motif.store / load / clear / chain / chainOn / get.
 * API : TB.init(), TB.noteOn(piste, note, vélocité), TB.noteOff(piste, note), TB.setParam(piste, nom, valeur), TB.play(), TB.stop(),
 *       TB.random.style(piste, style), TB.random.full(piste), TB.midi.enable(), TB.render(secondes) → AudioBuffer, TB.wav(buffer) → Blob.
 * Licence : GPL-3.0 (voir CREDITS.md).
